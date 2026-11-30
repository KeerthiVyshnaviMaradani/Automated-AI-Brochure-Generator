import axios from 'axios';
import * as cheerio from 'cheerio';
import { env } from '../config/env.js';
import { assertSafeUrlTarget } from '../utils/security.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const PRIORITY_PATH_KEYWORDS = [
  { key: 'about', weight: 10 },
  { key: 'company', weight: 9 },
  { key: 'overview', weight: 9 },
  { key: 'services', weight: 10 },
  { key: 'solutions', weight: 10 },
  { key: 'products', weight: 10 },
  { key: 'courses', weight: 10 },
  { key: 'programs', weight: 9 },
  { key: 'departments', weight: 9 },
  { key: 'facilities', weight: 9 },
  { key: 'features', weight: 9 },
  { key: 'menu', weight: 9 },
  { key: 'properties', weight: 9 },
  { key: 'amenities', weight: 8 },
  { key: 'admissions', weight: 8 },
  { key: 'pricing', weight: 7 },
  { key: 'contact', weight: 9 },
  { key: 'who-we-are', weight: 8 },
  { key: 'what-we-do', weight: 8 },
];

const IGNORE_PATH_PATTERN =
  /\.(pdf|zip|rar|exe|dmg|jpg|jpeg|png|gif|webp|svg|ico|css|js|xml|json|mp4|mp3|woff2?|ttf)$/i;
const IGNORE_URL_KEYWORDS = [
  'login',
  'signin',
  'sign-in',
  'signup',
  'register',
  'logout',
  'cart',
  'checkout',
  'wp-admin',
  'wp-json',
  'feed',
  'privacy-policy',
  'terms-of-service',
  'cookie-policy',
];

const BLOCKED_MARKERS = [
  /cf-browser-verification/i,
  /challenge-platform/i,
  /g-recaptcha/i,
  /h-captcha/i,
  /cf-turnstile/i,
  /please verify you are a human/i,
  /verify you are human/i,
  /enable javascript and cookies to continue/i,
  /access denied.*cloudflare/i,
];

function cleanText(str) {
  return String(str || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function uniqueStrings(list, max = 50) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const cleaned = cleanText(item);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= max) break;
  }
  return out;
}

function registrableHost(hostname) {
  return hostname.toLowerCase().replace(/^www\./, '');
}

function isSameSite(baseUrl, candidateUrl) {
  try {
    const a = new URL(baseUrl);
    const b = new URL(candidateUrl);
    return registrableHost(a.hostname) === registrableHost(b.hostname);
  } catch {
    return false;
  }
}

function resolveUrl(baseUrl, maybeRelative) {
  if (!maybeRelative) return null;
  const trimmed = String(maybeRelative).trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:') || trimmed.startsWith('mailto:') || trimmed.startsWith('tel:') || trimmed.startsWith('#')) {
    return null;
  }
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return null;
  }
}

function detectBlockedContent(html, status) {
  const textLower = String(html || '').slice(0, 20000);
  if (status === 401 || status === 403 || status === 429) {
    return `Website returned HTTP ${status} (access restricted or rate limited).`;
  }
  for (const rx of BLOCKED_MARKERS) {
    if (rx.test(textLower)) {
      return 'This website is protected by an anti-bot or CAPTCHA gate and cannot be automatically analyzed.';
    }
  }
  return null;
}

function looksLikeEmptySpa($, visibleText) {
  if (visibleText.length >= 220) return false;
  const html = $.html() || '';
  if (
    /<div\s+id=["'](?:root|app|__next|__nuxt)["'][^>]*>\s*<\/div>/i.test(html) ||
    /you need to enable javascript/i.test(html) ||
    visibleText.length < 150
  ) {
    return true;
  }
  return false;
}

async function fetchHtmlAxios(targetUrl) {
  await assertSafeUrlTarget(targetUrl);

  const response = await axios.get(targetUrl, {
    timeout: env.CRAWL_TIMEOUT_MS,
    maxRedirects: 5,
    maxContentLength: 5 * 1024 * 1024,
    maxBodyLength: 5 * 1024 * 1024,
    validateStatus: (status) => status >= 200 && status < 500,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    responseType: 'text',
  });

  const finalUrl = response.request?.res?.responseUrl || targetUrl;
  await assertSafeUrlTarget(finalUrl);

  const contentType = String(response.headers['content-type'] || '').toLowerCase();
  if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml') && !contentType.includes('text/plain')) {
    throw new Error(`Unsupported content type "${contentType}". Expected an HTML web page.`);
  }

  const blockReason = detectBlockedContent(response.data, response.status);
  if (blockReason) {
    throw new Error(blockReason);
  }
  if (response.status >= 400) {
    throw new Error(`Website responded with HTTP ${response.status}.`);
  }

  return { html: String(response.data || ''), finalUrl };
}

let playwrightBrowserPromise = null;
async function getPlaywrightBrowser() {
  if (!playwrightBrowserPromise) {
    playwrightBrowserPromise = (async () => {
      const { chromium } = await import('playwright');
      try {
        return await chromium.launch({ headless: env.PLAYWRIGHT_HEADLESS });
      } catch {
        // Fallback to installed Edge/Chrome channels on Windows if bundled browser isn't downloaded
        for (const channel of ['chrome', 'msedge']) {
          try {
            return await chromium.launch({ headless: env.PLAYWRIGHT_HEADLESS, channel });
          } catch {
            // continue trying
          }
        }
        throw new Error('Playwright browser runtime unavailable for SPA rendering.');
      }
    })();
  }
  return playwrightBrowserPromise;
}

async function fetchHtmlPlaywright(targetUrl) {
  await assertSafeUrlTarget(targetUrl);
  const browser = await getPlaywrightBrowser();
  const context = await browser.newContext({
    userAgent: USER_AGENT,
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  try {
    await page.route('**/*', async (route) => {
      const reqUrl = route.request().url();
      if (/^(https?:)/i.test(reqUrl)) {
        try {
          await assertSafeUrlTarget(reqUrl);
          return route.continue();
        } catch {
          return route.abort();
        }
      }
      return route.continue();
    });
    const res = await page.goto(targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: env.CRAWL_TIMEOUT_MS,
    });
    await page.waitForLoadState('networkidle', { timeout: 4500 }).catch(() => {});
    const finalUrl = page.url();
    await assertSafeUrlTarget(finalUrl);
    const html = await page.content();
    const blockReason = detectBlockedContent(html, res?.status() || 200);
    if (blockReason) {
      throw new Error(blockReason);
    }
    return { html, finalUrl };
  } finally {
    await context.close().catch(() => {});
  }
}

function extractJsonLd($) {
  const results = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const raw = $(el).contents().text();
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const items = Array.isArray(parsed) ? parsed : parsed['@graph'] ? parsed['@graph'] : [parsed];
      for (const item of items) {
        if (item && typeof item === 'object') results.push(item);
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });
  return results;
}

function extractPageSignals(html, pageUrl) {
  const $ = cheerio.load(html);

  // Extract JSON-LD before stripping scripts
  const jsonLd = extractJsonLd($);

  // Preserve title & meta before cleanup
  const pageTitle = cleanText($('title').first().text());
  const ogTitle = cleanText($('meta[property="og:title"]').attr('content'));
  const ogSiteName = cleanText($('meta[property="og:site_name"]').attr('content'));
  const metaDescription =
    cleanText($('meta[name="description"]').attr('content')) ||
    cleanText($('meta[property="og:description"]').attr('content')) ||
    cleanText($('meta[name="twitter:description"]').attr('content'));
  const ogImage = resolveUrl(
    pageUrl,
    $('meta[property="og:image"]').attr('content') || $('meta[name="twitter:image"]').attr('content')
  );
  const favicon = resolveUrl(
    pageUrl,
    $('link[rel="icon"]').attr('href') || $('link[rel="shortcut icon"]').attr('href')
  );

  // Contact links before stripping footer
  const emails = [];
  const phones = [];
  const socialLinks = [];
  const addressCandidates = [];

  $('a[href^="mailto:"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const addr = cleanText(href.replace(/^mailto:/i, '').split('?')[0]);
    if (addr && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) emails.push(addr);
  });

  $('a[href^="tel:"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const phone = cleanText(href.replace(/^tel:/i, ''));
    if (phone.replace(/\D/g, '').length >= 7) phones.push(phone);
  });

  $('a[href]').each((_, el) => {
    const abs = resolveUrl(pageUrl, $(el).attr('href'));
    if (!abs) return;
    if (/(linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com|github\.com)\//i.test(abs)) {
      socialLinks.push(abs);
    }
  });

  $('address').each((_, el) => {
    const txt = cleanText($(el).text());
    if (txt.length >= 10 && txt.length <= 240) addressCandidates.push(txt);
  });

  // Extract schema.org contact/name details
  let schemaName = '';
  const schemaTypes = [];
  for (const item of jsonLd) {
    if (item['@type']) {
      const types = Array.isArray(item['@type']) ? item['@type'] : [item['@type']];
      schemaTypes.push(...types.map(String));
    }
    if (!schemaName && typeof item.name === 'string') {
      schemaName = cleanText(item.name);
    }
    if (typeof item.email === 'string') emails.push(cleanText(item.email));
    if (typeof item.telephone === 'string') phones.push(cleanText(item.telephone));
    if (item.address) {
      if (typeof item.address === 'string') {
        addressCandidates.push(cleanText(item.address));
      } else if (typeof item.address === 'object') {
        const parts = [
          item.address.streetAddress,
          item.address.addressLocality,
          item.address.addressRegion,
          item.address.postalCode,
          item.address.addressCountry,
        ]
          .filter(Boolean)
          .map(cleanText);
        if (parts.length > 0) addressCandidates.push(parts.join(', '));
      }
    }
  }

  // Collect internal links before stripping nav
  const internalLinks = [];
  $('a[href]').each((_, el) => {
    const rawHref = $(el).attr('href');
    const resolved = resolveUrl(pageUrl, rawHref);
    if (!resolved) return;
    if (!isSameSite(pageUrl, resolved)) return;
    const parsed = new URL(resolved);
    parsed.hash = '';
    const normalizedLink = parsed.toString();
    if (IGNORE_PATH_PATTERN.test(parsed.pathname)) return;
    const lowerPath = (parsed.pathname + parsed.search).toLowerCase();
    if (IGNORE_URL_KEYWORDS.some((kw) => lowerPath.includes(kw))) return;
    const anchorText = cleanText($(el).text()).toLowerCase();
    let score = 0;
    for (const { key, weight } of PRIORITY_PATH_KEYWORDS) {
      if (lowerPath.includes(key) || anchorText.includes(key)) {
        score += weight;
      }
    }
    if (parsed.pathname !== '/' && parsed.pathname.split('/').filter(Boolean).length <= 3) {
      score += 1;
    }
    if (score > 0) {
      internalLinks.push({ url: normalizedLink, score, label: anchorText });
    }
  });

  // Extract images with alt text & context
  const images = [];
  if (ogImage) {
    images.push({ url: ogImage, alt: ogTitle || pageTitle || 'Featured image', role: 'hero', width: 1200, height: 630, score: 25 });
  }
  $('picture source[srcset]').each((_, el) => {
    const first = ($(el).attr('srcset') || '').split(',')[0]?.trim().split(' ')[0];
    const resolved = resolveUrl(pageUrl, first);
    if (resolved && !/spacer|pixel|tracking|1x1|blank\.gif|favicon/i.test(resolved)) {
      images.push({ url: resolved, alt: pageTitle || 'Featured visual', role: 'gallery', width: null, height: null, score: 10 });
    }
  });
  $('[style*="background-image"]').each((_, el) => {
    const style = $(el).attr('style') || '';
    const match = style.match(/background-image\s*:\s*url\(['"]?([^'")]+)['"]?\)/i);
    const resolved = resolveUrl(pageUrl, match?.[1]);
    if (resolved && !/spacer|pixel|tracking|1x1|blank\.gif|favicon/i.test(resolved)) {
      images.push({ url: resolved, alt: pageTitle || 'Background showcase', role: 'gallery', width: null, height: null, score: 8 });
    }
  });
  $('img').each((_, el) => {
    const src =
      $(el).attr('src') ||
      $(el).attr('data-src') ||
      $(el).attr('data-lazy-src') ||
      $(el).attr('data-original') ||
      ($(el).attr('srcset') || '').split(',')[0]?.trim().split(' ')[0];
    const resolved = resolveUrl(pageUrl, src);
    if (!resolved) return;
    if (/spacer|pixel|tracking|1x1|blank\.gif|favicon|gravatar/i.test(resolved)) return;
    const widthAttr = Number($(el).attr('width') || 0);
    const heightAttr = Number($(el).attr('height') || 0);
    if ((widthAttr > 0 && widthAttr < 48) || (heightAttr > 0 && heightAttr < 48)) return;
    const alt = cleanText($(el).attr('alt') || $(el).attr('title'));
    if (/icon|logo-small|badge/i.test(alt) && widthAttr > 0 && widthAttr < 90) return;

    let imgScore = 5;
    if (/hero|banner|slider|campus|building|product|feature|cover|gallery|photo/i.test(`${resolved} ${alt}`)) imgScore += 8;
    if (/logo|icon|avatar|emoji|flag|badge|spinner/i.test(`${resolved} ${alt}`)) imgScore -= 6;
    if (/\.svg(\?|$)/i.test(resolved)) imgScore -= 8;
    if (widthAttr >= 400) imgScore += 6;

    images.push({
      url: resolved,
      alt: alt || 'Website visual',
      role: images.length === 0 ? 'hero' : 'gallery',
      width: widthAttr || null,
      height: heightAttr || null,
      score: imgScore,
    });
  });

  // Remove non-content elements for clean text extraction
  $('script, style, noscript, iframe, svg, template').remove();

  // Extract visible text before stripping header/footer for regex email/phone scanning
  const fullVisibleText = cleanText($('body').text());

  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  for (const match of fullVisibleText.match(emailRegex) || []) {
    if (!/\.(png|jpg|jpeg|gif|svg|webp|css|js)$/i.test(match)) {
      emails.push(match);
    }
  }

  const phoneRegex = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g;
  for (const match of fullVisibleText.match(phoneRegex) || []) {
    const digits = match.replace(/\D/g, '');
    if (digits.length >= 8 && digits.length <= 15 && !/^(19|20)\d{2}/.test(digits)) {
      phones.push(cleanText(match));
    }
  }

  // Strip header/nav/menu/footer/cookie/modal noise for structured content extraction
  $(
    'header, footer, nav, aside, [role="navigation"], [role="banner"], [role="contentinfo"], .navbar, .nav, .menu, .dropdown-menu, .topbar, .sidebar, #menu, #nav, #navbar, #header, #footer, [class*="cookie"], [id*="cookie"], [class*="popup"], [class*="modal"]'
  ).remove();

  const headings = [];
  $('h1, h2, h3').each((_, el) => {
    const txt = cleanText($(el).text());
    if (txt.length >= 3 && txt.length <= 160) {
      headings.push({ level: el.tagName.toLowerCase(), text: txt });
    }
  });

  const paragraphs = [];
  $('p').each((_, el) => {
    const txt = cleanText($(el).text());
    if (
      txt.length >= 35 &&
      txt.length <= 1200 &&
      !/report an error|make a suggestion|all rights reserved|accept cookies|cookie policy|privacy policy|terms of service|by using our site/i.test(txt)
    ) {
      paragraphs.push(txt);
    }
  });

  const listItems = [];
  $('main li, article li, section li, ul li').each((_, el) => {
    const $el = $(el);
    // Skip pure navigation menu items (single short anchor link)
    const linkCount = $el.children('a').length;
    const txt = cleanText($el.text());
    if (linkCount > 0 && $el.children().length === linkCount && txt.split(/\s+/).length <= 5) {
      return;
    }
    if (txt.length >= 14 && txt.length <= 240 && !txt.includes('http')) {
      listItems.push(txt);
    }
  });

  // Extract structured sections (heading + associated text/items), deduplicated by heading
  const sections = [];
  const seenSecKeys = new Set();
  $('section, article, main > div, .content > div, .container > div, [class*="card"], [class*="grid"] > div, [class*="row"] > div').each((_, el) => {
    const heading = cleanText($(el).find('h1, h2, h3, h4').first().text());
    if (!heading || heading.length < 2 || heading.length > 100) return;
    if (/^(terms of service|privacy policy|cookie policy|copyright|legal notice)/i.test(heading)) return;
    const hKey = heading.toLowerCase();
    if (seenSecKeys.has(hKey)) return;

    const paras = [];
    $(el)
      .find('p')
      .each((__, p) => {
        const t = cleanText($(p).text());
        if (t.length >= 22 && t.length <= 600) paras.push(t);
      });
    const bullets = [];
    $(el)
      .find('li')
      .each((__, li) => {
        const $li = $(li);
        const linkCount = $li.children('a').length;
        const t = cleanText($li.text());
        if (linkCount > 0 && $li.children().length === linkCount && t.split(/\s+/).length <= 5) {
          return;
        }
        if (t.length >= 12 && t.length <= 180) bullets.push(t);
      });
    if (paras.length > 0 || bullets.length > 0) {
      seenSecKeys.add(hKey);
      const uniqueParas = uniqueStrings(paras, 3);
      sections.push({
        heading,
        summary: uniqueParas.slice(0, 2).join(' '),
        bullets: uniqueStrings(bullets, 8),
      });
    }
  });

  return {
    $,
    pageUrl,
    pageTitle,
    ogTitle,
    ogSiteName,
    schemaName,
    schemaTypes,
    metaDescription,
    favicon,
    fullVisibleText,
    headings,
    paragraphs: uniqueStrings(paragraphs, 30),
    listItems: uniqueStrings(listItems, 40),
    sections: sections.slice(0, 15),
    images,
    emails: uniqueStrings(emails, 5),
    phones: uniqueStrings(phones, 5),
    addresses: uniqueStrings(addressCandidates, 3),
    socialLinks: uniqueStrings(socialLinks, 8),
    internalLinks,
  };
}

const CATEGORY_RULES = [
  {
    id: 'education',
    label: 'Education & Academic',
    keywords: ['university', 'college', 'school', 'academy', 'courses', 'admissions', 'faculty', 'campus', 'degree', 'curriculum', 'students', 'tuition', 'syllabus', 'scholarship'],
    domains: ['.edu', '.ac.'],
    schema: ['EducationalOrganization', 'CollegeOrUniversity', 'School', 'Course'],
  },
  {
    id: 'healthcare',
    label: 'Healthcare & Medical',
    keywords: ['hospital', 'clinic', 'medical', 'doctors', 'patients', 'healthcare', 'departments', 'emergency', 'appointments', 'cardiology', 'diagnostics', 'treatment', 'pharmacy'],
    schema: ['Hospital', 'MedicalOrganization', 'MedicalClinic', 'Physician'],
  },
  {
    id: 'ecommerce',
    label: 'E-commerce & Retail',
    keywords: ['add to cart', 'shop now', 'catalog', 'free shipping', 'bestsellers', 'collections', 'checkout', 'wishlist', 'store', 'discount', 'buy now', 'products'],
    schema: ['Store', 'Product', 'Offer'],
  },
  {
    id: 'realestate',
    label: 'Real Estate & Property',
    keywords: ['real estate', 'properties', 'apartments', 'villas', 'bedrooms', 'sq ft', 'sqft', 'floor plan', 'amenities', 'penthouse', 'residential', 'commercial space', 'broker'],
    schema: ['RealEstateAgent', 'Residence', 'Apartment'],
  },
  {
    id: 'hospitality',
    label: 'Restaurant & Hospitality',
    keywords: ['menu', 'restaurant', 'dining', 'cuisine', 'chef', 'reservations', 'hotel', 'rooms', 'suites', 'check-in', 'breakfast', 'hospitality', 'bistro', 'cafe'],
    schema: ['Restaurant', 'Hotel', 'FoodEstablishment', 'LodgingBusiness'],
  },
  {
    id: 'travel',
    label: 'Travel & Tourism',
    keywords: ['travel', 'tourism', 'tours', 'itinerary', 'destinations', 'vacation', 'packages', 'flights', 'excursions', 'expedition', 'book your trip'],
    schema: ['TouristAttraction', 'TravelAgency'],
  },
  {
    id: 'nonprofit',
    label: 'NGO & Nonprofit',
    keywords: ['nonprofit', 'ngo', 'donate', 'charity', 'volunteer', 'foundation', 'community impact', 'advocacy', 'humanitarian', 'cause', 'fundraising'],
    domains: ['.org'],
    schema: ['NGO', 'NonprofitType'],
  },
  {
    id: 'technology',
    label: 'Technology & SaaS',
    keywords: ['saas', 'software', 'platform', 'api', 'cloud', 'automation', 'analytics', 'integrations', 'ai', 'developer', 'documentation', 'workflow', 'sdk', 'enterprise software'],
    schema: ['SoftwareApplication', 'TechArticle'],
  },
  {
    id: 'agency',
    label: 'Creative & Digital Agency',
    keywords: ['agency', 'branding', 'digital marketing', 'seo', 'campaigns', 'creative studio', 'ux/ui', 'case studies', 'clients', 'web design'],
  },
  {
    id: 'fitness',
    label: 'Fitness & Wellness',
    keywords: ['fitness', 'gym', 'wellness', 'yoga', 'workout', 'personal training', 'membership', 'spa', 'pilates', 'nutrition'],
    schema: ['HealthClub', 'ExerciseGym'],
  },
  {
    id: 'event',
    label: 'Event & Conference',
    keywords: ['conference', 'summit', 'speakers', 'agenda', 'schedule', 'tickets', 'venue', 'keynote', 'workshop', 'sponsors'],
    schema: ['Event'],
  },
  {
    id: 'government',
    label: 'Government & Public Sector',
    keywords: ['government', 'municipal', 'public services', 'department of', 'citizens', 'ministry', 'official website', 'civic'],
    domains: ['.gov'],
    schema: ['GovernmentOrganization'],
  },
  {
    id: 'portfolio',
    label: 'Personal Portfolio',
    keywords: ['portfolio', 'freelancer', 'my work', 'projects', 'resume', 'cv', 'hire me'],
    schema: ['Person'],
  },
];

export function detectWebsiteCategory({ url, text, title, schemaTypes }) {
  const lowerUrl = url.toLowerCase();
  const combined = `${title} ${text}`.toLowerCase();
  const scores = {};

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    if (rule.domains) {
      for (const d of rule.domains) {
        if (lowerUrl.includes(d)) score += 6;
      }
    }
    if (rule.schema) {
      for (const s of rule.schema) {
        if (schemaTypes.some((t) => t.toLowerCase().includes(s.toLowerCase()))) {
          score += 10;
        }
      }
    }
    for (const kw of rule.keywords) {
      if (combined.includes(kw)) score += 2;
    }
    scores[rule.id] = score;
  }

  let bestId = 'corporate';
  let bestScore = 3; // threshold
  for (const [id, sc] of Object.entries(scores)) {
    if (sc > bestScore) {
      bestScore = sc;
      bestId = id;
    }
  }

  const matched = CATEGORY_RULES.find((r) => r.id === bestId);
  return {
    id: bestId,
    label: matched ? matched.label : 'Corporate & Business',
    confidence: Math.min(0.98, Number((0.55 + bestScore * 0.03).toFixed(2))),
  };
}

export function extractDomainKeyword(targetUrl) {
  try {
    const host = new URL(targetUrl).hostname.toLowerCase().replace(/^www\./, '');
    const parts = host.split('.').filter(Boolean);
    if (parts.length === 0) return 'Website';
    // Handle multi-part public suffixes like .co.uk, .ac.in, .org.in, .edu.au
    const twoPartTld = parts.length >= 3 && /^(co|com|org|net|edu|ac|gov)$/i.test(parts[parts.length - 2]);
    const labelIndex = twoPartTld ? parts.length - 3 : Math.max(0, parts.length - 2);
    const raw = parts[labelIndex] || parts[0];
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  } catch {
    return 'Website';
  }
}

function inferBrandName(primary, finalUrl) {
  const domainKeyword = extractDomainKeyword(finalUrl);
  const genericWords = /^(home|welcome|index|official website|main page|untitled)$/i;

  if (primary.schemaName && primary.schemaName.length <= 55 && !genericWords.test(primary.schemaName)) {
    return primary.schemaName;
  }
  if (primary.ogSiteName && primary.ogSiteName.length <= 55 && !genericWords.test(primary.ogSiteName)) {
    return primary.ogSiteName;
  }
  const title = primary.pageTitle || primary.ogTitle || '';
  if (title) {
    const parts = title.split(/\s[|\-–—:]\s/).map(cleanText).filter(Boolean);
    // Prefer segment that matches the domain keyword if available
    const keywordMatch = parts.find((p) => p.toLowerCase().includes(domainKeyword.toLowerCase()) && p.length <= 45);
    if (keywordMatch) return keywordMatch;
    if (parts.length > 1) {
      const candidate = parts.find((p) => p.length >= 2 && p.length <= 40 && !genericWords.test(p)) || parts[0];
      if (candidate && !genericWords.test(candidate)) return candidate;
    }
    if (title.length <= 42 && !genericWords.test(title)) return title;
  }
  return domainKeyword;
}

function pickDiverseInternalLinks(links, mainUrl, maxLinks) {
  const linkScoreMap = new Map();
  for (const item of links) {
    if (item.url === mainUrl) continue;
    const prev = linkScoreMap.get(item.url);
    if (!prev || item.score > prev.score) {
      linkScoreMap.set(item.url, item);
    }
  }
  const sorted = Array.from(linkScoreMap.values()).sort((a, b) => b.score - a.score);
  const chosen = [];
  const folderCounts = new Map();

  for (const item of sorted) {
    if (chosen.length >= maxLinks) break;
    let folder = '/';
    try {
      const segs = new URL(item.url).pathname.split('/').filter(Boolean);
      folder = segs[0] || '/';
    } catch {
      folder = '/';
    }
    const count = folderCounts.get(folder) || 0;
    if (folder !== '/' && count >= 2) continue;
    folderCounts.set(folder, count + 1);
    chosen.push(item);
  }
  // Fill remaining slots if needed
  for (const item of sorted) {
    if (chosen.length >= maxLinks) break;
    if (!chosen.includes(item)) chosen.push(item);
  }
  return chosen;
}

export async function analyzeWebsite(rawUrl) {
  let targetUrl = await assertSafeUrlTarget(rawUrl);
  let fetchMethod = 'axios-cheerio';
  let mainPage;

  try {
    mainPage = await fetchHtmlAxios(targetUrl);
  } catch (err) {
    const hadExplicitScheme = /^https?:\/\//i.test(String(rawUrl || '').trim());
    let recovered = false;

    // Try HTTP fallback for bare domains if HTTPS failed with connection/TLS error
    if (!hadExplicitScheme && targetUrl.startsWith('https://') && !/blocked|captcha|401|403/i.test(err.message)) {
      try {
        const httpFallback = targetUrl.replace(/^https:\/\//i, 'http://');
        targetUrl = await assertSafeUrlTarget(httpFallback);
        mainPage = await fetchHtmlAxios(targetUrl);
        recovered = true;
      } catch {
        // continue to Playwright fallback
      }
    }

    // Try headless Chrome if axios got blocked by soft header check (403) or network quirks (still rejects real CAPTCHA/401)
    if (!recovered && !/captcha|human|401/i.test(err.message)) {
      try {
        mainPage = await fetchHtmlPlaywright(targetUrl);
        fetchMethod = 'playwright-spa';
        recovered = true;
      } catch {
        // throw original error below
      }
    }

    if (!recovered) {
      throw err;
    }
  }

  let primarySignals = extractPageSignals(mainPage.html, mainPage.finalUrl);

  // Fallback to Playwright if page looks like an unrendered JS SPA
  if (fetchMethod === 'axios-cheerio' && looksLikeEmptySpa(primarySignals.$, primarySignals.fullVisibleText)) {
    try {
      const rendered = await fetchHtmlPlaywright(mainPage.finalUrl);
      const renderedSignals = extractPageSignals(rendered.html, rendered.finalUrl);
      if (renderedSignals.fullVisibleText.length > primarySignals.fullVisibleText.length) {
        primarySignals = renderedSignals;
        mainPage.finalUrl = rendered.finalUrl;
        fetchMethod = 'playwright-spa';
      }
    } catch {
      // Keep axios result if Playwright isn't available or timed out, unless page is genuinely empty
    }
  }

  if (primarySignals.fullVisibleText.length < 40 && primarySignals.headings.length === 0) {
    throw new Error('Website returned no readable public content to build a brochure.');
  }

  const candidatePages = pickDiverseInternalLinks(
    primarySignals.internalLinks,
    mainPage.finalUrl,
    Math.max(0, env.CRAWL_MAX_PAGES - 1)
  );

  const subPages = [];
  if (candidatePages.length > 0) {
    const results = await Promise.allSettled(
      candidatePages.map(async (link) => {
        const fetched = await fetchHtmlAxios(link.url);
        return extractPageSignals(fetched.html, fetched.finalUrl);
      })
    );
    for (const r of results) {
      if (r.status === 'fulfilled') {
        subPages.push(r.value);
      }
    }
  }

  const allPages = [primarySignals, ...subPages];
  const domainKeyword = extractDomainKeyword(mainPage.finalUrl);
  const brandName = inferBrandName(primarySignals, mainPage.finalUrl);

  const allHeadings = uniqueStrings(
    allPages.flatMap((p) => p.headings.map((h) => h.text)),
    35
  );
  const allParagraphs = uniqueStrings(
    allPages.flatMap((p) => p.paragraphs),
    40
  );
  const allListItems = uniqueStrings(
    allPages.flatMap((p) => p.listItems),
    50
  );
  // Deduplicate sections globally across all crawled pages
  const sectionMap = new Map();
  for (const page of allPages) {
    for (const sec of page.sections) {
      const key = sec.heading.toLowerCase();
      if (!sectionMap.has(key) && (sec.summary || sec.bullets.length > 0)) {
        sectionMap.set(key, sec);
      }
    }
  }
  const allSections = Array.from(sectionMap.values()).slice(0, 28);

  // Deduplicate and rank images by relevance score
  const imageMap = new Map();
  for (const page of allPages) {
    for (const img of page.images) {
      const prev = imageMap.get(img.url);
      if (!prev || (img.score || 0) > (prev.score || 0)) {
        imageMap.set(img.url, img);
      }
    }
  }
  const candidateImages = Array.from(imageMap.values())
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 28);

  // Verify which image URLs actually resolve with valid image/* headers and prioritize crisp fast-loading photos
  const verifiedImages = [];
  await Promise.allSettled(
    candidateImages.map(async (img) => {
      try {
        await assertSafeUrlTarget(img.url);
        const head = await axios.head(img.url, {
          timeout: 3500,
          maxRedirects: 4,
          headers: { 'User-Agent': USER_AGENT },
        });
        const ct = String(head.headers['content-type'] || '').toLowerCase();
        const cl = Number(head.headers['content-length'] || 0);
        if (head.status >= 200 && head.status < 400 && (!ct || ct.startsWith('image/'))) {
          let adjustedScore = img.score || 5;
          // Prefer fast web-sized images (20 KB - 3.5 MB) over tiny icons or huge 10MB+ raw photos
          if (cl > 0 && cl < 3000) adjustedScore -= 15;
          else if (cl >= 20000 && cl <= 3500000) adjustedScore += 10;
          else if (cl > 6000000) adjustedScore -= 4;
          verifiedImages.push({ ...img, score: adjustedScore, bytes: cl || null });
        }
      } catch {
        // Skip broken or unreachable image URLs
      }
    })
  );

  const images = (verifiedImages.length > 0 ? verifiedImages : candidateImages)
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 20);

  const emails = uniqueStrings(allPages.flatMap((p) => p.emails), 5);
  const phones = uniqueStrings(allPages.flatMap((p) => p.phones), 5);
  const addresses = uniqueStrings(allPages.flatMap((p) => p.addresses), 3);
  const socialLinks = uniqueStrings(allPages.flatMap((p) => p.socialLinks), 8);
  const schemaTypes = uniqueStrings(allPages.flatMap((p) => p.schemaTypes), 10);

  const combinedText = `${primarySignals.metaDescription} ${allHeadings.join(' ')} ${allParagraphs.slice(0, 12).join(' ')}`;
  const category = detectWebsiteCategory({
    url: mainPage.finalUrl,
    text: combinedText,
    title: primarySignals.pageTitle || brandName,
    schemaTypes,
  });

  // Heuristic grouping of extracted offerings/features/highlights directly from page facts
  const offerings = [];
  const features = [];
  const usedOfferingTitles = new Set();

  for (const sec of allSections) {
    const hLower = sec.heading.toLowerCase();
    if (/^(all languages|menu|skip to|navigation|cookie)/i.test(hLower)) continue;
    const desc = sec.summary || sec.bullets.slice(0, 2).join('. ');
    if (!desc || desc.length < 18) continue;

    if (/product|service|course|program|solution|menu|department|property|room|plan|package|tutorial|learn|certif|host/i.test(hLower)) {
      if (!usedOfferingTitles.has(hLower)) {
        usedOfferingTitles.add(hLower);
        offerings.push({ title: sec.heading, description: desc });
      }
    } else if (/feature|benefit|why|highlight|facility|amenity|advantage|capability|practice|progress/i.test(hLower)) {
      features.push(`${sec.heading}: ${desc}`);
      for (const b of sec.bullets.slice(0, 4)) features.push(b);
    }
  }

  // Ensure offerings also includes remaining substantive topic sections (e.g., languages, tracks, initiatives)
  for (const sec of allSections) {
    if (offerings.length >= 14) break;
    const hLower = sec.heading.toLowerCase();
    if (usedOfferingTitles.has(hLower)) continue;
    if (/^(all languages|menu|skip to|navigation|cookie)/i.test(hLower)) continue;
    const desc = sec.summary || sec.bullets.slice(0, 2).join('. ');
    if (desc && desc.length >= 20) {
      usedOfferingTitles.add(hLower);
      offerings.push({ title: sec.heading, description: desc });
    }
  }

  return {
    normalizedUrl: mainPage.finalUrl,
    domain: new URL(mainPage.finalUrl).hostname,
    domainKeyword,
    fetchMethod,
    crawledPages: allPages.map((p) => p.pageUrl),
    brandName,
    title: primarySignals.pageTitle || primarySignals.ogTitle || brandName,
    description: primarySignals.metaDescription || allParagraphs[0] || '',
    category,
    favicon: primarySignals.favicon,
    headings: allHeadings,
    paragraphs: allParagraphs,
    listItems: allListItems,
    sections: allSections,
    extractedOfferings: offerings.slice(0, 10),
    extractedFeatures: uniqueStrings(features.length > 0 ? features : allListItems, 12),
    images,
    contact: {
      emails,
      phones,
      addresses,
      socialLinks,
      website: mainPage.finalUrl,
    },
    analyzedAt: new Date().toISOString(),
  };
}
