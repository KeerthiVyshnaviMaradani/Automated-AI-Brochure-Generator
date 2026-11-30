import { PDFDocument } from 'pdf-lib';
import QRCode from 'qrcode';
import { env } from '../config/env.js';

let sharedBrowser = null;

async function getBrowser() {
  if (sharedBrowser && sharedBrowser.isConnected()) {
    return sharedBrowser;
  }
  const { chromium } = await import('playwright');
  const candidates = ['chrome', undefined, 'msedge'];
  for (const channel of candidates) {
    try {
      sharedBrowser = await chromium.launch({
        headless: env.PLAYWRIGHT_HEADLESS,
        ...(channel ? { channel } : {}),
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      return sharedBrowser;
    } catch {
      // Try next browser channel
    }
  }
  throw new Error(
    'No headless Chromium/Edge/Chrome browser available for PDF export. Run "npx playwright install chromium" in server/.'
  );
}

export async function generateQrCodeSvg(url) {
  return QRCode.toString(url, {
    type: 'svg',
    margin: 1,
    width: 160,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export async function generateQrCodeDataUrl(url) {
  return QRCode.toDataURL(url, {
    margin: 1,
    width: 240,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

const PAGE_DIMENSIONS = {
  A4: { widthMm: 210, heightMm: 297 },
  Letter: { widthMm: 215.9, heightMm: 279.4 },
  Legal: { widthMm: 215.9, heightMm: 355.6 },
  A5: { widthMm: 148, heightMm: 210 },
};

export async function exportBrochurePdf({
  pagesHtml,
  cssText = '',
  expectedPageCount = 2,
  pageSize = 'A4',
  baseUrl = `http://127.0.0.1:${env.PORT}`,
}) {
  const dims = PAGE_DIMENSIONS[pageSize] || PAGE_DIMENSIONS.A4;
  // Rewrite relative image proxy URLs so headless browser loads them from local server
  const resolvedHtml = String(pagesHtml || '').replaceAll(
    'src="/api/image-proxy',
    `src="${baseUrl}/api/image-proxy`
  );

  const fullDocument = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <base href="${baseUrl}/" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Inter:wght@300;400;500;600;700;800&family=Lora:ital,wght@0,500;0,600;0,700;1,500&family=Merriweather:wght@400;700&family=Montserrat:wght@500;600;700;800&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Poppins:wght@400;500;600;700;800&family=Roboto+Slab:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: ${dims.widthMm}mm ${dims.heightMm}mm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: transparent;
    }
    .brochure-export-page {
      width: ${dims.widthMm}mm !important;
      height: ${dims.heightMm}mm !important;
      max-height: ${dims.heightMm}mm !important;
      overflow: hidden !important;
      position: relative;
      page-break-after: always;
      break-after: page;
    }
    .brochure-export-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    ${cssText}
  </style>
</head>
<body>
  ${resolvedHtml}
</body>
</html>`;

  const browser = await getBrowser();
  const context = await browser.newContext({
    viewport: { width: 1200, height: 1600 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  try {
    await page.setContent(fullDocument, { waitUntil: 'load', timeout: 15000 });
    await page.evaluate(async () => {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 4000)),
        ]);
      }
      const imgs = Array.from(document.querySelectorAll('img'));
      await Promise.all(
        imgs.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((resolve) => {
            const timer = setTimeout(resolve, 4500);
            img.addEventListener('load', () => {
              clearTimeout(timer);
              resolve();
            });
            img.addEventListener('error', () => {
              clearTimeout(timer);
              img.style.display = 'none';
              resolve();
            });
          });
        })
      );
    });

    const pdfBuffer = await page.pdf({
      width: `${dims.widthMm}mm`,
      height: `${dims.heightMm}mm`,
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
    });

    const pdfDoc = await PDFDocument.load(pdfBuffer);
    const actualCount = pdfDoc.getPageCount();

    // Ensure exact page count matches user selection if subpixel rounding created a trailing blank page
    if (actualCount > expectedPageCount) {
      for (let i = actualCount - 1; i >= expectedPageCount; i--) {
        pdfDoc.removePage(i);
      }
      const trimmedBytes = await pdfDoc.save();
      return {
        buffer: Buffer.from(trimmedBytes),
        pageCount: pdfDoc.getPageCount(),
      };
    }

    return {
      buffer: Buffer.from(pdfBuffer),
      pageCount: actualCount,
    };
  } finally {
    await context.close().catch(() => {});
  }
}

export async function closePdfBrowser() {
  if (sharedBrowser) {
    try {
      await sharedBrowser.close();
    } catch {
      // ignore
    }
    sharedBrowser = null;
  }
}
