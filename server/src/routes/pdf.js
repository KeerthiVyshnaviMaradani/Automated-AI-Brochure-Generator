import express from 'express';
import { z } from 'zod';
import { exportBrochurePdf, generateQrCodeDataUrl, generateQrCodeSvg } from '../services/pdfExporter.js';
import { validateAndNormalizeUrl } from '../utils/security.js';
import { env } from '../config/env.js';

const router = express.Router();

const pdfSchema = z.object({
  pagesHtml: z.string().min(10, 'Brochure HTML is required for PDF export.'),
  cssText: z.string().optional().default(''),
  pageCount: z.coerce.number().int().min(1).max(3).default(2),
  pageSize: z.enum(['A4', 'Letter', 'Legal', 'A5']).optional().default('A4'),
  fileName: z.string().optional().default('webbrochure'),
});

router.post('/export-pdf', async (req, res) => {
  const parsed = pdfSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid PDF export payload.' });
  }
  try {
    const { buffer, pageCount } = await exportBrochurePdf({
      pagesHtml: parsed.data.pagesHtml,
      cssText: parsed.data.cssText,
      expectedPageCount: parsed.data.pageCount,
      pageSize: parsed.data.pageSize,
      baseUrl: `http://127.0.0.1:${env.PORT}`,
    });
    const safeName = parsed.data.fileName.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60) || 'brochure';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-${pageCount}p.pdf"`);
    res.setHeader('X-Brochure-Page-Count', String(pageCount));
    return res.send(buffer);
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to generate PDF document.',
    });
  }
});

router.post('/qr', async (req, res) => {
  try {
    const normalized = validateAndNormalizeUrl(req.body?.url);
    const [svg, dataUrl] = await Promise.all([
      generateQrCodeSvg(normalized),
      generateQrCodeDataUrl(normalized),
    ]);
    return res.json({ url: normalized, svg, dataUrl });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Invalid URL for QR code.' });
  }
});

export default router;
