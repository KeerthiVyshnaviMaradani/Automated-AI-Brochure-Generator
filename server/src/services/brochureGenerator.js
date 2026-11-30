import axios from 'axios';
import { z } from 'zod';
import { env } from '../config/env.js';
import { TEMPLATE_CATALOG } from '../data/templates.js';
import { extractDomainKeyword } from './crawler.js';

const highlightPillSchema = z.object({
  title: z.string().max(80),
  subtitle: z.string().max(140),
});

const sectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(120),
  subtitle: z.string().max(180).optional().default(''),
  body: z.string().min(1).max(1200),
  items: z.array(z.string().max(260)).max(8).optional().default([]),
  type: z
    .enum(['overview', 'offerings', 'features', 'highlights', 'additional', 'audience', 'contact'])
    .optional()
    .default('overview'),
});

const pageSchema = z.object({
  pageNumber: z.number().int().min(1).max(3),
  pageRole: z.enum(['cover-overview', 'offerings-features', 'details-contact', 'single-complete']),
  heading: z.string().min(1).max(140),
  subheading: z.string().max(240).optional().default(''),
  highlightPills: z.array(highlightPillSchema).max(4).optional().default([]),
  pageImages: z.array(z.string()).max(6).optional().default([]),
  sections: z.array(sectionSchema).min(1).max(8),
});

const brochureContentSchema = z.object({
  domainKeyword: z.string().min(1).max(80).optional(),
  brochureTitle: z.string().min(1).max(160).optional(),
  brandName: z.string().min(1).max(100),
  tagline: z.string().min(1).max(200),
  headline: z.string().min(1).max(160),
  introduction: z.string().min(1).max(900),
  categoryLabel: z.string().min(1).max(80),
  purpose: z.string().min(1).max(80),
  heroImage: z.string().nullable().optional(),
  galleryImages: z.array(z.string()).max(12).optional().default([]),
  pages: z.array(pageSchema).min(1).max(3),
  contact: z.object({
    website: z.string(),
    emails: z.array(z.string()).optional().default([]),
    phones: z.array(z.string()).optional().default([]),
    addresses: z.array(z.string()).optional().default([]),
    socialLinks: z.array(z.string()).optional().default([]),
  }),
  callToAction: z.object({
    heading: z.string().max(120),
    description: z.string().max(320),
    buttonLabel: z.string().max(60),
  }),
  generationMode: z.enum(['ai-gemini', 'ai-openai', 'deterministic']).optional().default('deterministic'),
});

const CATEGORY_LABELS_MAP = {
  education: {
    themeHeadline: 'Shaping Academic Excellence & Future Leaders',
    offeringsTitle: 'Academic Programs & Courses',
    featuresTitle: 'Campus Facilities & Learning Highlights',
    additionalTitle: 'Admissions, Research & Student Life',
    audienceTitle: 'Opportunities & Campus Resources',
    ctaHeading: 'Explore Programs & Admissions',
  },
  healthcare: {
    themeHeadline: 'Compassionate Care & Clinical Excellence',
    offeringsTitle: 'Medical Departments & Services',
    featuresTitle: 'Clinical Facilities & Patient Care',
    additionalTitle: 'Care Standards & Patient Resources',
    audienceTitle: 'Specialized Support & Appointments',
    ctaHeading: 'Schedule a Consultation or Visit',
  },
  ecommerce: {
    themeHeadline: 'Curated Quality & Modern Shopping Experience',
    offeringsTitle: 'Featured Products & Collections',
    featuresTitle: 'Product Highlights & Shopping Benefits',
    additionalTitle: 'Customer Experience & Availability',
    audienceTitle: 'Crafted For Everyday Value',
    ctaHeading: 'Browse the Full Collection Online',
  },
  realestate: {
    themeHeadline: 'Distinctive Spaces & Elevated Living',
    offeringsTitle: 'Properties & Spaces',
    featuresTitle: 'Amenities & Specifications',
    additionalTitle: 'Location & Property Highlights',
    audienceTitle: 'Residential & Investment Highlights',
    ctaHeading: 'Book a Viewing or Request Details',
  },
  hospitality: {
    themeHeadline: 'Memorable Hospitality & Curated Experiences',
    offeringsTitle: 'Menu, Suites & Experiences',
    featuresTitle: 'Signature Specialties & Amenities',
    additionalTitle: 'Guest Experience & Services',
    audienceTitle: 'Dining, Stays & Private Events',
    ctaHeading: 'Reserve Your Experience Today',
  },
  travel: {
    themeHeadline: 'Inspiring Journeys & Unforgettable Destinations',
    offeringsTitle: 'Destinations & Tour Packages',
    featuresTitle: 'Travel Highlights & Included Services',
    additionalTitle: 'Trip Planning & Support',
    audienceTitle: 'Curated Itineraries & Experiences',
    ctaHeading: 'Plan Your Next Journey',
  },
  nonprofit: {
    themeHeadline: 'Driving Meaningful Community Impact Together',
    offeringsTitle: 'Initiatives & Core Programs',
    featuresTitle: 'Community Impact & Focus Areas',
    additionalTitle: 'How to Get Involved',
    audienceTitle: 'Partnerships & Outreach',
    ctaHeading: 'Support the Mission Online',
  },
  technology: {
    themeHeadline: 'Powering Modern Innovation & Digital Scale',
    offeringsTitle: 'Products, Platform & Solutions',
    featuresTitle: 'Key Capabilities & Architecture',
    additionalTitle: 'Integration, Security & Resources',
    audienceTitle: 'Built For Modern Teams',
    ctaHeading: 'Explore the Platform & Documentation',
  },
  agency: {
    themeHeadline: 'Creative Strategy & Measurable Brand Growth',
    offeringsTitle: 'Services & Creative Solutions',
    featuresTitle: 'Capabilities & Delivery Approach',
    additionalTitle: 'Process & Client Collaboration',
    audienceTitle: 'Brands & Organizations We Serve',
    ctaHeading: 'Start a Project Conversation',
  },
  fitness: {
    themeHeadline: 'Empowering Strength, Health & Everyday Wellness',
    offeringsTitle: 'Programs, Classes & Wellness',
    featuresTitle: 'Facilities & Coaching Highlights',
    additionalTitle: 'Membership & Guidance',
    audienceTitle: 'Training For Every Goal',
    ctaHeading: 'Explore Classes & Memberships',
  },
  event: {
    themeHeadline: 'Connecting Ideas, Leaders & Experiences',
    offeringsTitle: 'Program Tracks & Highlights',
    featuresTitle: 'Key Sessions & Experience',
    additionalTitle: 'Venue & Attendee Resources',
    audienceTitle: 'Who Should Attend',
    ctaHeading: 'View Schedule & Event Details',
  },
  government: {
    themeHeadline: 'Transparent Public Services & Civic Information',
    offeringsTitle: 'Public Services & Initiatives',
    featuresTitle: 'Key Programs & Citizen Resources',
    additionalTitle: 'Accessibility & Public Information',
    audienceTitle: 'Community & Stakeholder Support',
    ctaHeading: 'Access Official Services Online',
  },
  portfolio: {
    themeHeadline: 'Crafted Work, Design Thinking & Expertise',
    offeringsTitle: 'Selected Work & Expertise',
    featuresTitle: 'Core Skills & Approach',
    additionalTitle: 'Background & Collaboration',
    audienceTitle: 'Capabilities & Delivery',
    ctaHeading: 'Explore Full Portfolio Online',
  },
  corporate: {
    themeHeadline: 'Delivering Trusted Solutions & Lasting Value',
    offeringsTitle: 'Products & Core Services',
    featuresTitle: 'Key Capabilities & Benefits',
    additionalTitle: 'Overview & Strategic Focus',
    audienceTitle: 'Solutions & Resources',
    ctaHeading: 'Connect With Us Online',
  },
};

function truncate(text, maxLen) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${lastSpace > 32 ? sliced.slice(0, lastSpace) : sliced}…`;
}

function buildDomainBrochureTitle(domainKeyword, brandName, purpose, analysis, labels) {
  const keyword = domainKeyword || extractDomainKeyword(analysis.normalizedUrl || '');
  const genericHeadingRx =
    /^(menu|search|home|login|skip to|awards|accolades|contact|about us|quick links|news|events|gallery|downloads|why )/i;
  const candidateHeading = (analysis.headings || []).find(
    (h) =>
      h.length >= 24 &&
      h.length <= 72 &&
      h.split(/\s+/).length >= 4 &&
      !genericHeadingRx.test(h)
  );

  let subtitle = labels.themeHeadline;
  if (purpose === 'product-catalog') {
    subtitle = 'Featured Products, Solutions & Catalog Guide';
  } else if (purpose === 'service-guide') {
    subtitle = 'Services, Capabilities & Solutions Overview';
  } else if (purpose === 'event-promo') {
    subtitle = 'Highlights, Schedule & Key Experiences';
  } else if (candidateHeading) {
    const cleaned = candidateHeading
      .replace(new RegExp(keyword, 'i'), '')
      .replace(/^[\s:\-–—]+/, '')
      .trim();
    if (cleaned.length >= 18) {
      subtitle = cleaned;
    }
  } else if (
    brandName &&
    !brandName.toLowerCase().includes(keyword.toLowerCase()) &&
    brandName.length >= 12
  ) {
    subtitle = brandName;
  }

  return {
    domainKeyword: keyword,
    brochureTitle: `${keyword} — ${truncate(subtitle, 78)}`,
    headline: truncate(subtitle, 85),
  };
}

function distributePageImages(imageUrls, pageCount) {
  if (!imageUrls || imageUrls.length === 0) {
    return { 1: [], 2: [], 3: [] };
  }
  const hero = imageUrls[0];
  const rest = imageUrls.slice(1);

  if (pageCount === 1) {
    return {
      1: [hero, ...rest.slice(0, 3)].filter(Boolean),
      2: [],
      3: [],
    };
  }
  if (pageCount === 2) {
    const p1 = [hero, ...rest.slice(0, 2)].filter(Boolean);
    const p2Pool = rest.slice(2, 6);
    const p2 = p2Pool.length > 0 ? p2Pool : imageUrls.slice(0, Math.min(3, imageUrls.length));
    return { 1: p1, 2: p2, 3: [] };
  }
  // 3 pages: guarantee distinct images first, fall back to available site images so Page 2 & 3 always have visuals
  const p1 = [hero, ...rest.slice(0, 2)].filter(Boolean);
  const p2Pool = rest.slice(2, 5);
  const p3Pool = rest.slice(5, 8);
  const p2 = p2Pool.length > 0 ? p2Pool : imageUrls.slice(Math.min(1, imageUrls.length - 1), Math.min(4, imageUrls.length));
  const p3 = p3Pool.length > 0 ? p3Pool : imageUrls.slice(0, Math.min(3, imageUrls.length));
  return { 1: p1, 2: p2, 3: p3 };
}

function buildHighlightPills(analysis, offerings, features) {
  const candidates = [];
  for (const off of analysis.extractedOfferings || []) {
    if (off.title) {
      candidates.push({
        title: truncate(off.title, 36),
        subtitle: truncate(off.description || off.title, 70),
      });
    }
  }
  for (const h of analysis.headings || []) {
    if (candidates.length >= 4) break;
    if (h.length >= 4 && h.length <= 42 && !candidates.some((c) => c.title.toLowerCase() === h.toLowerCase())) {
      candidates.push({
        title: truncate(h, 36),
        subtitle: truncate(features[candidates.length] || offerings[candidates.length] || analysis.description || h, 70),
      });
    }
  }
  for (const f of features) {
    if (candidates.length >= 3) break;
    candidates.push({
      title: truncate(f.split(':')[0] || f, 36),
      subtitle: truncate(f, 70),
    });
  }
  return candidates.slice(0, 3);
}

function inferTopicLabel(text, index) {
  const lower = String(text || '').toLowerCase();
  if (/vision|mission|evolve into|centre of excellence/i.test(lower)) return 'Vision & Mission';
  if (/placement|selected in|package|lpa|internship|recruit/i.test(lower)) return 'Placements & Careers';
  if (/gate-|rank|award|accolade|naac|nba|accredited/i.test(lower)) return 'Rankings & Recognition';
  if (/civil engineering/i.test(lower)) return 'Civil Engineering';
  if (/computer science|cse\b|software|ai\b|machine learning/i.test(lower)) return 'Computer Science & Technology';
  if (/electronics|ece\b|eee\b|mechanical/i.test(lower)) return 'Engineering Disciplines';
  if (/campus|library|laboratory|hostel|facility|playground|infrastructure/i.test(lower)) return 'Campus & Facilities';
  if (/research|innovation|agrivoltaic|patent|project/i.test(lower)) return 'Research & Innovation';
  if (/admission|enroll|eligibility|scholarship/i.test(lower)) return 'Admissions & Programs';
  if (/payment|api|checkout|billing|security|cloud|platform/i.test(lower)) return 'Platform Capabilities';
  if (/support|service|client|customer|solution/i.test(lower)) return 'Solutions & Support';
  const fallbacks = ['Core Focus', 'Program Highlight', 'Key Initiative', 'Featured Capability', 'Strategic Value'];
  return fallbacks[index % fallbacks.length];
}

function ensureTitledMatter(rawText, index) {
  const clean = truncate(rawText, 165);
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 2 && colonIdx < 48) {
    return clean;
  }
  return `${inferTopicLabel(clean, index)}: ${clean}`;
}

export function buildDeterministicBrochure({ analysis, purpose = 'overview', pageCount = 2 }) {
  const catId = analysis.category?.id || 'corporate';
  const labels = CATEGORY_LABELS_MAP[catId] || CATEGORY_LABELS_MAP.corporate;
  const domainKeyword = analysis.domainKeyword || extractDomainKeyword(analysis.normalizedUrl || '');
  const brandName = analysis.brandName || domainKeyword;
  const { brochureTitle, headline } = buildDomainBrochureTitle(
    domainKeyword,
    brandName,
    purpose,
    analysis,
    labels
  );

  const intro =
    truncate(analysis.description, 380) ||
    truncate(analysis.paragraphs?.[0], 380) ||
    `${brandName} presents its official programs, offerings, and public information at ${analysis.domain}.`;

  const tagline = truncate(
    analysis.headings?.[0] || analysis.category?.label || `${domainKeyword} Official Brochure`,
    110
  );

  const paragraphs = (analysis.paragraphs || []).filter((p) => p && p.length >= 25);
  const extraSections = (analysis.sections || []).filter((s) => s.heading && (s.summary || s.bullets?.length));

  // Global deduplication tracker so the same sentence/card NEVER repeats across sections or pages
  const usedFingerprints = new Set();
  const fingerprint = (txt) => String(txt || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 55);
  const isUnused = (txt) => {
    const fp = fingerprint(txt);
    return fp.length >= 8 && !usedFingerprints.has(fp);
  };
  const markUsed = (txt) => {
    const fp = fingerprint(txt);
    if (fp) usedFingerprints.add(fp);
    const colon = String(txt || '').indexOf(':');
    if (colon > 2 && colon < 52) {
      const bodyFp = fingerprint(txt.slice(colon + 1));
      if (bodyFp) usedFingerprints.add(bodyFp);
    }
  };

  // Build rich multi-sentence narrative blocks without duplicating sentences
  const buildNarrative = (seedList, minChars = 175, maxChars = 360) => {
    const picked = [];
    let len = 0;
    for (const candidate of seedList) {
      const clean = String(candidate || '').trim();
      if (!clean || !isUnused(clean)) continue;
      picked.push(clean);
      markUsed(clean);
      len += clean.length;
      if (len >= minChars) break;
    }
    if (picked.length === 0) return '';
    return truncate(picked.join(' '), maxChars);
  };

  const introParagraph =
    buildNarrative([analysis.description, ...paragraphs], 165, 360) ||
    `${brandName} presents its official programs, offerings, and public resources at ${analysis.domain}.`;

  const overviewParagraph =
    buildNarrative(paragraphs, 175, 360) ||
    buildNarrative(extraSections.map((s) => s.summary), 160, 340) ||
    `Explore key solutions, features, and verified details published directly on ${analysis.domain}.`;

  // Build unified pool of titled topic cards ("Topic: Rich Matter") from extracted sections & offerings
  const topicCardPool = [];
  const seenTitles = new Set();
  const pushTopicCard = (title, body) => {
    const cleanTitle = truncate(String(title || '').replace(/[:\-–—]+$/, '').trim(), 46);
    const cleanBody = truncate(String(body || '').trim(), 165);
    if (!cleanTitle || !cleanBody || cleanBody.length < 18) return;
    const tKey = cleanTitle.toLowerCase();
    if (seenTitles.has(tKey) || !isUnused(cleanBody)) return;
    seenTitles.add(tKey);
    topicCardPool.push(`${cleanTitle}: ${cleanBody}`);
  };

  for (const off of analysis.extractedOfferings || []) {
    pushTopicCard(off.title, off.description);
  }
  for (const sec of extraSections) {
    const body = sec.summary || sec.bullets.slice(0, 2).join('. ');
    pushTopicCard(sec.heading, body);
  }
  for (let i = 0; i < (analysis.extractedFeatures || []).length; i++) {
    const raw = analysis.extractedFeatures[i];
    const colon = raw.indexOf(':');
    if (colon > 2 && colon < 48) {
      pushTopicCard(raw.slice(0, colon), raw.slice(colon + 1));
    } else if (raw.length >= 22) {
      pushTopicCard(inferTopicLabel(raw, i), raw);
    }
  }
  for (let i = 0; i < paragraphs.length; i++) {
    pushTopicCard(inferTopicLabel(paragraphs[i], i), paragraphs[i]);
  }

  const takeUniqueCards = (count) => {
    const picked = [];
    for (const card of topicCardPool) {
      if (picked.length >= count) break;
      const bodyPart = card.includes(':') ? card.slice(card.indexOf(':') + 1) : card;
      if (isUnused(bodyPart) && isUnused(card)) {
        markUsed(card);
        picked.push(card);
      }
    }
    return picked;
  };

  const imageUrls = (analysis.images || []).map((img) => img.url).filter(Boolean);
  const heroImage = imageUrls[0] || null;
  const galleryImages = imageUrls.slice(1, 10);
  const pageImageMap = distributePageImages(imageUrls, pageCount);

  const highlightPills = [];
  for (const sec of extraSections) {
    if (highlightPills.length >= 3) break;
    if (sec.heading && sec.summary && sec.heading.length <= 40) {
      highlightPills.push({
        title: truncate(sec.heading, 34),
        subtitle: truncate(sec.summary, 68),
      });
    }
  }
  if (highlightPills.length < 3) {
    for (const pill of buildHighlightPills(analysis, topicCardPool, [])) {
      if (highlightPills.length >= 3) break;
      if (!highlightPills.some((p) => p.title.toLowerCase() === pill.title.toLowerCase())) {
        highlightPills.push(pill);
      }
    }
  }

  const contact = {
    website: analysis.normalizedUrl,
    emails: analysis.contact?.emails || [],
    phones: analysis.contact?.phones || [],
    addresses: analysis.contact?.addresses || [],
    socialLinks: analysis.contact?.socialLinks || [],
  };

  const callToAction = {
    heading: labels.ctaHeading,
    description: `Scan the QR code or visit ${analysis.normalizedUrl} for full details directly from ${brandName}.`,
    buttonLabel: `Visit ${domainKeyword}`,
  };

  const p1KeyPoints = takeUniqueCards(5);
  const p1Offerings = takeUniqueCards(4);

  let pages = [];

  if (pageCount === 1) {
    pages = [
      {
        pageNumber: 1,
        pageRole: 'single-complete',
        heading: headline,
        subheading: tagline,
        highlightPills,
        pageImages: pageImageMap[1],
        sections: [
          {
            id: 'sec-intro',
            title: 'Introduction',
            body: introParagraph,
            items: [],
            type: 'overview',
          },
          {
            id: 'sec-overview',
            title: `About ${domainKeyword}`,
            body: overviewParagraph,
            items: [],
            type: 'overview',
          },
          {
            id: 'sec-key-points',
            title: 'Key Highlights',
            body: `Verified highlights and strengths from ${brandName}:`,
            items: p1KeyPoints.length > 0 ? p1KeyPoints : [introParagraph],
            type: 'highlights',
          },
          {
            id: 'sec-more-info',
            title: labels.offeringsTitle,
            body: `Core offerings and topics featured on ${analysis.domain}:`,
            items: p1Offerings.length > 0 ? p1Offerings : p1KeyPoints.slice(0, 3),
            type: 'offerings',
          },
        ],
      },
    ];
  } else if (pageCount === 2) {
    const p2Offerings = takeUniqueCards(4);
    const p2Features = takeUniqueCards(4);
    const p2Additional = takeUniqueCards(4);
    const p2Body1 =
      buildNarrative(paragraphs, 150, 320) ||
      `Detailed programs, products, and core services published by ${brandName}.`;
    const p2Body2 =
      buildNarrative(paragraphs, 150, 320) ||
      `Capabilities, resources, and practical highlights from ${analysis.domain}.`;
    const p2Body3 =
      buildNarrative(paragraphs, 140, 280) ||
      `Additional resources, guides, and verified information published at ${analysis.domain}.`;

    pages = [
      {
        pageNumber: 1,
        pageRole: 'cover-overview',
        heading: headline,
        subheading: tagline,
        highlightPills,
        pageImages: pageImageMap[1],
        sections: [
          {
            id: 'sec-intro',
            title: 'Introduction',
            body: introParagraph,
            items: [],
            type: 'overview',
          },
          {
            id: 'sec-overview',
            title: `About ${domainKeyword}`,
            body: overviewParagraph,
            items: [],
            type: 'overview',
          },
          {
            id: 'sec-p1-highlights',
            title: 'Key Highlights',
            body: `Primary strengths published by ${brandName}:`,
            items: p1KeyPoints,
            type: 'highlights',
          },
          {
            id: 'sec-p1-topics',
            title: 'Featured Areas',
            body: `Explore top areas across ${analysis.domain}:`,
            items: p1Offerings.length > 0 ? p1Offerings : p1KeyPoints,
            type: 'offerings',
          },
        ],
      },
      {
        pageNumber: 2,
        pageRole: 'offerings-features',
        heading: labels.offeringsTitle,
        subheading: `${domainKeyword} • ${labels.featuresTitle}`,
        highlightPills: [],
        pageImages: pageImageMap[2],
        sections: [
          {
            id: 'sec-p2-offerings',
            title: labels.offeringsTitle,
            body: p2Body1,
            items: p2Offerings,
            type: 'offerings',
          },
          {
            id: 'sec-p2-features',
            title: labels.featuresTitle,
            body: p2Body2,
            items:
              p2Features.length > 0
                ? p2Features
                : (analysis.listItems || [])
                    .filter((x) => isUnused(x))
                    .slice(0, 4)
                    .map((x, i) => ensureTitledMatter(x, i)),
            type: 'features',
          },
          {
            id: 'sec-p2-additional',
            title: labels.additionalTitle,
            body: p2Body3,
            items:
              p2Additional.length > 0
                ? p2Additional
                : (analysis.listItems || [])
                    .filter((x) => isUnused(x))
                    .slice(0, 4)
                    .map((x, i) => ensureTitledMatter(x, i)),
            type: 'additional',
          },
        ],
      },
    ];
  } else {
    const p2Offerings = takeUniqueCards(4);
    const p2Features = takeUniqueCards(4);
    const p2Tools = takeUniqueCards(4);
    const p3Additional = takeUniqueCards(4);
    const p3Audience = takeUniqueCards(4);
    const p2Body1 =
      buildNarrative(paragraphs, 150, 320) ||
      `Primary offerings and specialized initiatives provided by ${brandName}.`;
    const p2Body2 =
      buildNarrative(paragraphs, 150, 320) ||
      `Capabilities, facilities, and key features from ${analysis.domain}.`;
    const p2Body3 =
      buildNarrative(paragraphs, 140, 280) ||
      `Specialized programs, tools, and structured solutions published by ${brandName}.`;
    const p3Body1 =
      buildNarrative(paragraphs, 150, 320) ||
      `Additional resources, community information, and guides published at ${analysis.normalizedUrl}.`;
    const p3Body2 =
      buildNarrative(paragraphs, 140, 300) ||
      `Designed for stakeholders, visitors, and communities engaging with ${brandName}.`;

    const fallbackListItems = (analysis.listItems || [])
      .filter((x) => isUnused(x))
      .slice(0, 8)
      .map((x, i) => ensureTitledMatter(x, i));

    pages = [
      {
        pageNumber: 1,
        pageRole: 'cover-overview',
        heading: headline,
        subheading: tagline,
        highlightPills,
        pageImages: pageImageMap[1],
        sections: [
          {
            id: 'sec-cover-intro',
            title: 'Introduction',
            body: introParagraph,
            items: [],
            type: 'overview',
          },
          {
            id: 'sec-cover-overview',
            title: `About ${domainKeyword}`,
            body: overviewParagraph,
            items: [],
            type: 'overview',
          },
          {
            id: 'sec-cover-summary',
            title: 'Priority Highlights',
            body: `Top-priority strengths from ${brandName}:`,
            items: p1KeyPoints,
            type: 'highlights',
          },
          {
            id: 'sec-cover-topics',
            title: 'Core Focus Areas',
            body: `Primary focus areas across ${analysis.domain}:`,
            items: p1Offerings.length > 0 ? p1Offerings : p1KeyPoints,
            type: 'offerings',
          },
        ],
      },
      {
        pageNumber: 2,
        pageRole: 'offerings-features',
        heading: labels.offeringsTitle,
        subheading: `${domainKeyword} • ${labels.featuresTitle}`,
        highlightPills: [],
        pageImages: pageImageMap[2],
        sections: [
          {
            id: 'sec-p2-offerings',
            title: labels.offeringsTitle,
            body: p2Body1,
            items: p2Offerings,
            type: 'offerings',
          },
          {
            id: 'sec-p2-features',
            title: labels.featuresTitle,
            body: p2Body2,
            items: p2Features.length > 0 ? p2Features : fallbackListItems.slice(0, 4),
            type: 'features',
          },
          {
            id: 'sec-p2-tools',
            title: 'Specialized Solutions & Benefits',
            body: p2Body3,
            items:
              p2Tools.length > 0
                ? p2Tools
                : fallbackListItems.length > 0
                ? fallbackListItems.slice(0, 4)
                : p2Offerings.slice(0, 2),
            type: 'additional',
          },
        ],
      },
      {
        pageNumber: 3,
        pageRole: 'details-contact',
        heading: labels.additionalTitle,
        subheading: `${domainKeyword} • Connect & Explore`,
        highlightPills: [],
        pageImages: pageImageMap[3],
        sections: [
          {
            id: 'sec-p3-additional',
            title: labels.additionalTitle,
            body: p3Body1,
            items: p3Additional.length > 0 ? p3Additional : fallbackListItems.slice(0, 4),
            type: 'additional',
          },
          {
            id: 'sec-p3-audience',
            title: labels.audienceTitle,
            body: p3Body2,
            items: p3Audience.length > 0 ? p3Audience : fallbackListItems.slice(4, 8),
            type: 'audience',
          },
        ],
      },
    ];
  }

  return brochureContentSchema.parse({
    domainKeyword,
    brochureTitle,
    brandName,
    tagline,
    headline,
    introduction: intro,
    categoryLabel: analysis.category?.label || 'General',
    purpose,
    heroImage,
    galleryImages,
    pages,
    contact,
    callToAction,
    generationMode: 'deterministic',
  });
}

async function callAiJson(systemPrompt, userPrompt) {
  if (env.GEMINI_API_KEY) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.GEMINI_MODEL
    )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
    const res = await axios.post(
      endpoint,
      {
        contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
        },
      },
      { timeout: 22000 }
    );
    const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty Gemini response');
    return { raw: JSON.parse(text), provider: 'ai-gemini' };
  }

  if (env.OPENAI_API_KEY) {
    const res = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: env.OPENAI_MODEL,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      },
      {
        timeout: 22000,
        headers: { Authorization: `Bearer ${env.OPENAI_API_KEY}` },
      }
    );
    const text = res.data?.choices?.[0]?.message?.content;
    if (!text) throw new Error('Empty OpenAI response');
    return { raw: JSON.parse(text), provider: 'ai-openai' };
  }

  return null;
}

export async function generateBrochureContent({ analysis, purpose = 'overview', pageCount = 2 }) {
  const validPageCount = [1, 2, 3].includes(Number(pageCount)) ? Number(pageCount) : 2;
  const deterministic = buildDeterministicBrochure({
    analysis,
    purpose,
    pageCount: validPageCount,
  });

  if (!env.GEMINI_API_KEY && !env.OPENAI_API_KEY) {
    return deterministic;
  }

  const systemPrompt = `You are a senior brochure copywriter and magazine designer.
Strictly follow these rules:
1. Use ONLY factual information explicitly present in the provided extracted website JSON.
2. NEVER invent prices, statistics, awards, certifications, testimonials, contact info, or products.
3. Make the brochureTitle and headline prominently reflect the main domain keyword "${deterministic.domainKeyword}" and website category (${analysis.category?.label || 'General'}).
4. Each page must contain multiple well-organized sections with substantive related matter (Introduction, Overview, Key Points, Offerings, Additional Info).
5. Preserve pageImages, heroImage, galleryImages, and contact from the source data.
6. Output valid JSON matching the exact schema requested with exactly ${validPageCount} pages in "pages".`;

  const compactSource = {
    url: analysis.normalizedUrl,
    domainKeyword: deterministic.domainKeyword,
    brandName: analysis.brandName,
    category: analysis.category,
    description: analysis.description,
    headings: (analysis.headings || []).slice(0, 20),
    paragraphs: (analysis.paragraphs || []).slice(0, 14),
    offerings: (analysis.extractedOfferings || []).slice(0, 10),
    features: (analysis.extractedFeatures || []).slice(0, 10),
    contact: analysis.contact,
  };

  const userPrompt = `Generate a ${validPageCount}-page brochure JSON matching this exact structure:
${JSON.stringify(deterministic, null, 2)}

Source Website Data:
${JSON.stringify(compactSource, null, 2)}

Keep heroImage, galleryImages, pageImages, and contact accurate from source data. Return JSON only.`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await callAiJson(systemPrompt, userPrompt);
      if (!result) break;
      const candidate = {
        ...result.raw,
        domainKeyword: deterministic.domainKeyword,
        heroImage: deterministic.heroImage,
        galleryImages: deterministic.galleryImages,
        contact: deterministic.contact,
        pages: (result.raw.pages || []).map((p, idx) => ({
          ...p,
          pageImages: deterministic.pages[idx]?.pageImages || [],
        })),
        generationMode: result.provider,
      };
      const parsed = brochureContentSchema.safeParse(candidate);
      if (parsed.success && parsed.data.pages.length === validPageCount) {
        return parsed.data;
      }
    } catch {
      // Retry once, then fall back cleanly to deterministic synthesis
    }
  }

  return deterministic;
}

export async function rewriteBrochureSection({ section, instruction, purpose = 'overview' }) {
  const mode = String(instruction || 'concise').toLowerCase();
  if (env.GEMINI_API_KEY || env.OPENAI_API_KEY) {
    try {
      const result = await callAiJson(
        'Rewrite the brochure section cleanly without inventing new facts or numbers. Return JSON with { "title": string, "body": string, "items": string[] }.',
        JSON.stringify({ section, instruction, purpose })
      );
      if (result?.raw?.title && result?.raw?.body) {
        return {
          ...section,
          title: String(result.raw.title).slice(0, 120),
          body: String(result.raw.body).slice(0, 1200),
          items: Array.isArray(result.raw.items) ? result.raw.items.map(String).slice(0, 8) : section.items || [],
        };
      }
    } catch {
      // Fallback to deterministic refinement
    }
  }

  let body = String(section.body || '').trim();
  if (mode.includes('short') || mode.includes('concise')) {
    body = truncate(body, 180);
  } else if (mode.includes('formal') || mode.includes('executive')) {
    body = body.replace(/\bwe're\b/gi, 'we are').replace(/\byou'll\b/gi, 'you will');
  } else if (mode.includes('bullet')) {
    const sentences = body.split(/(?<=[.!?])\s+/).filter((s) => s.length > 10);
    return {
      ...section,
      body: sentences[0] || body,
      items: Array.from(new Set([...(section.items || []), ...sentences.slice(1, 4)])).slice(0, 6),
    };
  }
  return { ...section, body };
}

export function verifyBrochureFactualAccuracy({ brochureData, analysis }) {
  const issues = [];
  const warnings = [];
  const sourceBlob = JSON.stringify({
    brandName: analysis?.brandName,
    title: analysis?.title,
    description: analysis?.description,
    headings: analysis?.headings,
    paragraphs: analysis?.paragraphs,
    listItems: analysis?.listItems,
    sections: analysis?.sections,
    contact: analysis?.contact,
    normalizedUrl: analysis?.normalizedUrl,
  }).toLowerCase();

  if (analysis?.normalizedUrl && brochureData?.contact?.website !== analysis.normalizedUrl) {
    warnings.push('Brochure website URL differs from normalized source URL.');
  }

  for (const email of brochureData?.contact?.emails || []) {
    if (sourceBlob && !sourceBlob.includes(email.toLowerCase())) {
      warnings.push(`Email "${email}" was added manually or not found on crawled pages.`);
    }
  }
  for (const phone of brochureData?.contact?.phones || []) {
    const digits = phone.replace(/\D/g, '');
    if (digits && sourceBlob && !sourceBlob.replace(/\D/g, '').includes(digits)) {
      warnings.push(`Phone "${phone}" was added manually or not found on crawled pages.`);
    }
  }

  const pageCount = brochureData?.pages?.length || 0;
  if (pageCount < 1 || pageCount > 3) {
    issues.push(`Invalid page count (${pageCount}). Expected 1, 2, or 3 pages.`);
  }

  return {
    verified: issues.length === 0,
    score: Math.max(50, 100 - issues.length * 25 - warnings.length * 5),
    issues,
    warnings,
    checkedAt: new Date().toISOString(),
  };
}

export function recommendDesigns({ categoryId = 'corporate', purpose = 'overview' }) {
  const scored = TEMPLATE_CATALOG.map((tpl) => {
    let score = 1;
    if (tpl.bestFor.includes(categoryId)) score += 10;
    if (tpl.id === 'magazine-mosaic' || tpl.id === 'numbered-prospectus') score += 8;
    if (purpose === 'product-catalog' && ['ecommerce-catalog', 'product-showcase', 'contemporary-marketing'].includes(tpl.id)) {
      score += 6;
    }
    if (purpose === 'institutional' && ['education-academic', 'executive-business', 'blue-professional'].includes(tpl.id)) {
      score += 6;
    }
    if (purpose === 'event-promo' && ['creative-agency', 'colorful-creative', 'gradient-modern'].includes(tpl.id)) {
      score += 6;
    }
    return { ...tpl, matchScore: score };
  }).sort((a, b) => b.matchScore - a.matchScore);

  return {
    recommended: scored.slice(0, 6),
    allTemplatesCount: TEMPLATE_CATALOG.length,
  };
}
