import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const tempDb = path.join(os.tmpdir(), `webbrochure-test-${Date.now()}.db`);
process.env.TEST_DB_PATH = tempDb;

const { createApp } = await import('../src/index.js');
const { db } = await import('../src/db/database.js');
const { closePdfBrowser } = await import('../src/services/pdfExporter.js');
const { validateAndNormalizeUrl, isPrivateOrReservedIp } = await import('../src/utils/security.js');
const { detectWebsiteCategory, extractDomainKeyword } = await import('../src/services/crawler.js');
const { generateBrochureContent, verifyBrochureFactualAccuracy, recommendDesigns } = await import(
  '../src/services/brochureGenerator.js'
);
const { TEMPLATE_CATALOG } = await import('../src/data/templates.js');

const app = createApp();
let server;
let baseUrl;

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await closePdfBrowser();
  await new Promise((resolve) => server.close(resolve));
  try {
    db.close();
  } catch {
    // ignore
  }
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${tempDb}${suffix}`;
    if (fs.existsSync(file)) {
      try {
        fs.unlinkSync(file);
      } catch {
        // ignore Windows lock cleanup
      }
    }
  }
});

test('URL validation normalizes .com, .org, .edu, subpaths, query params and blocks SSRF', () => {
  assert.equal(validateAndNormalizeUrl('example.com'), 'https://example.com/');
  assert.equal(validateAndNormalizeUrl('wikipedia.org/wiki/AI'), 'https://wikipedia.org/wiki/AI');
  assert.equal(
    validateAndNormalizeUrl('http://example.edu/course?id=123#top'),
    'http://example.edu/course?id=123'
  );
  assert.equal(validateAndNormalizeUrl('https://www.company.co.uk/services'), 'https://www.company.co.uk/services');

  assert.throws(() => validateAndNormalizeUrl('http://localhost:3000'), /local or internal/i);
  assert.throws(() => validateAndNormalizeUrl('http://127.0.0.1/admin'), /private or reserved/i);
  assert.throws(() => validateAndNormalizeUrl('http://169.254.169.254/latest/meta-data'), /private or reserved/i);
  assert.throws(() => validateAndNormalizeUrl('javascript:alert(1)'), /HTTP and HTTPS/i);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(extractDomainKeyword('https://vignanlara.org/about'), 'Vignanlara');
  assert.equal(extractDomainKeyword('https://stripe.com/payments'), 'Stripe');
  assert.equal(extractDomainKeyword('https://www.stanford.edu'), 'Stanford');
});

test('Website category detection adapts to diverse domains', () => {
  assert.equal(
    detectWebsiteCategory({
      url: 'https://www.stanford.edu/academics',
      title: 'Stanford University',
      text: 'Undergraduate admissions, courses, degree programs, campus facilities and faculty.',
      schemaTypes: ['CollegeOrUniversity'],
    }).id,
    'education'
  );
  assert.equal(
    detectWebsiteCategory({
      url: 'https://cityhospital.org',
      title: 'City General Hospital',
      text: 'Medical departments, cardiology clinic, emergency care, doctors and appointments.',
      schemaTypes: ['Hospital'],
    }).id,
    'healthcare'
  );
  assert.equal(
    detectWebsiteCategory({
      url: 'https://freshbistro.com/menu',
      title: 'Fresh Bistro Restaurant',
      text: 'Seasonal dining menu, chef specials, reservations and private dining.',
      schemaTypes: ['Restaurant'],
    }).id,
    'hospitality'
  );
});

test('Template catalog provides at least 20 distinct templates (25 implemented)', () => {
  assert.ok(TEMPLATE_CATALOG.length >= 25);
  const ids = new Set(TEMPLATE_CATALOG.map((t) => t.id));
  const variants = new Set(TEMPLATE_CATALOG.map((t) => t.layoutVariant));
  assert.equal(ids.size, TEMPLATE_CATALOG.length);
  assert.equal(variants.size, TEMPLATE_CATALOG.length);
});

test('Brochure generator produces exact 1, 2, and 3 page structures with factual accuracy', async () => {
  const sampleAnalysis = {
    normalizedUrl: 'https://greenvalley.edu',
    domain: 'greenvalley.edu',
    brandName: 'Green Valley College',
    title: 'Green Valley College — Official Site',
    description: 'Green Valley College offers accredited degree programs in science and arts.',
    category: { id: 'education', label: 'Education & Academic', confidence: 0.92 },
    headings: ['Academic Excellence', 'Degree Programs', 'Campus Facilities', 'Admissions'],
    paragraphs: [
      'Green Valley College provides undergraduate and graduate education across 12 academic departments.',
      'Our campus features modern laboratories, a central research library, and student residence halls.',
      'Admissions advisors guide prospective students through program selection and campus tours.',
    ],
    listItems: ['Computer Science B.S.', 'Environmental Studies', 'Central Research Library'],
    extractedOfferings: [
      { title: 'Undergraduate Degrees', description: 'Four-year programs across science and humanities.' },
      { title: 'Graduate Research', description: 'Specialized master programs with faculty mentorship.' },
    ],
    extractedFeatures: ['24/7 Digital Library', 'Modern Science Labs'],
    images: [
      { url: 'https://greenvalley.edu/campus.jpg', alt: 'Campus', role: 'hero', width: 800, height: 500 },
      { url: 'https://greenvalley.edu/lab.jpg', alt: 'Lab', role: 'gallery', width: 800, height: 500 },
      { url: 'https://greenvalley.edu/library.jpg', alt: 'Library', role: 'gallery', width: 800, height: 500 },
      { url: 'https://greenvalley.edu/auditorium.jpg', alt: 'Auditorium', role: 'gallery', width: 800, height: 500 },
    ],
    contact: {
      website: 'https://greenvalley.edu',
      emails: ['admissions@greenvalley.edu'],
      phones: ['+1 555-019-2020'],
      addresses: ['100 Campus Way, Oakridge'],
      socialLinks: [],
    },
  };

  for (const count of [1, 2, 3]) {
    const brochure = await generateBrochureContent({
      analysis: sampleAnalysis,
      purpose: 'institutional',
      pageCount: count,
    });
    assert.equal(brochure.pages.length, count);
    assert.equal(brochure.brandName, 'Green Valley College');
    assert.equal(brochure.domainKeyword, 'Greenvalley');
    assert.ok(brochure.brochureTitle.includes('Greenvalley'));
    assert.equal(brochure.contact.website, 'https://greenvalley.edu');
    if (count >= 2) {
      assert.ok(brochure.pages[1].pageImages.length >= 1, 'Page 2 should include website images');
    }
    if (count === 3) {
      assert.ok(brochure.pages[2].pageImages.length >= 1, 'Page 3 should include website images');
    }
    const report = verifyBrochureFactualAccuracy({ brochureData: brochure, analysis: sampleAnalysis });
    assert.equal(report.verified, true);
  }

  const recs = recommendDesigns({ categoryId: 'education', purpose: 'institutional' });
  assert.ok(recs.recommended.length >= 3);
  assert.equal(recs.recommended[0].id, 'magazine-mosaic');
  assert.ok(recs.recommended.some((r) => r.id === 'education-academic'));
});

test('Auth, Brochures CRUD, Download History, and QR endpoints work end-to-end', async () => {
  // Demo login
  const demoRes = await fetch(`${baseUrl}/api/auth/demo`, { method: 'POST' });
  assert.equal(demoRes.status, 200);
  const demoJson = await demoRes.json();
  assert.ok(demoJson.token);
  assert.equal(demoJson.user.email, 'demo@webbrochure.studio');

  // Signup & Signin
  const uniqueEmail = `tester_${Date.now()}@example.org`;
  const signupRes = await fetch(`${baseUrl}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test User', email: uniqueEmail, password: 'password123' }),
  });
  assert.equal(signupRes.status, 201);
  const { token } = await signupRes.json();

  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(meRes.status, 200);

  // Save brochure
  const saveRes = await fetch(`${baseUrl}/api/brochures`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      title: 'Test Org Brochure',
      sourceUrl: 'https://example.org',
      category: 'NGO & Nonprofit',
      purpose: 'overview',
      pageCount: 2,
      templateId: 'green-eco-friendly',
      data: { brandName: 'Example Org', pages: [{ pageNumber: 1 }, { pageNumber: 2 }] },
      customization: {},
    }),
  });
  assert.equal(saveRes.status, 201);
  const { brochure: saved } = await saveRes.json();
  assert.ok(saved.id);

  // Record download
  const dlRes = await fetch(`${baseUrl}/api/brochures/${saved.id}/download`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ format: 'pdf', pageCount: 2, templateId: 'green-eco-friendly' }),
  });
  assert.equal(dlRes.status, 200);
  const dlJson = await dlRes.json();
  assert.equal(dlJson.brochure.downloadCount, 1);

  // QR generation
  const qrRes = await fetch(`${baseUrl}/api/brochure/qr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'example.org/about?ref=brochure' }),
  });
  assert.equal(qrRes.status, 200);
  const qrJson = await qrRes.json();
  assert.equal(qrJson.url, 'https://example.org/about?ref=brochure');
  assert.ok(qrJson.svg.includes('<svg'));
});

test('PDF export produces exact 1, 2, and 3 page PDFs verified by pdf-lib', async () => {
  for (const expectedCount of [1, 2, 3]) {
    const pagesHtml = Array.from({ length: expectedCount }, (_, idx) => {
      return `<div class="brochure-export-page" style="padding:24px;background:#fff;color:#111;">
        <h1>Page ${idx + 1} of ${expectedCount}</h1>
        <p>Verified WebBrochure Studio PDF export test content.</p>
      </div>`;
    }).join('\n');

    const res = await fetch(`${baseUrl}/api/brochure/export-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pagesHtml,
        cssText: '',
        pageCount: expectedCount,
        pageSize: 'A4',
        fileName: 'verification-test',
      }),
    });

    assert.equal(res.status, 200, `PDF export failed for ${expectedCount} pages`);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    assert.equal(Number(res.headers.get('x-brochure-page-count')), expectedCount);

    const bytes = new Uint8Array(await res.arrayBuffer());
    const loadedPdf = await PDFDocument.load(bytes);
    assert.equal(loadedPdf.getPageCount(), expectedCount);
  }
});
