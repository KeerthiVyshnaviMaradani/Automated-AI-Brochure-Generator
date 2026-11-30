import express from 'express';
import { z } from 'zod';
import {
  deleteBrochureById,
  getBrochureById,
  getDownloadHistory,
  listBrochures,
  recordBrochureDownload,
  saveBrochure,
} from '../db/database.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();

const saveBrochureSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1).max(200),
  sourceUrl: z.string().trim().min(1).max(2048),
  category: z.string().trim().min(1).max(100).default('general'),
  purpose: z.string().trim().min(1).max(100).default('overview'),
  pageCount: z.number().int().min(1).max(3).default(2),
  templateId: z.string().trim().min(1).max(100).default('modern-corporate'),
  data: z.record(z.any()),
  customization: z.record(z.any()).optional().default({}),
});

router.get('/', optionalAuth, (req, res) => {
  const items = listBrochures(req.user?.id || null);
  return res.json({ brochures: items });
});

router.get('/history/downloads', optionalAuth, (req, res) => {
  const history = getDownloadHistory(req.user?.id || null);
  return res.json({ history });
});

router.get('/:id', optionalAuth, (req, res) => {
  const brochure = getBrochureById(req.params.id);
  if (!brochure) {
    return res.status(404).json({ error: 'Brochure not found.' });
  }
  return res.json({ brochure });
});

router.post('/', optionalAuth, (req, res) => {
  const parsed = saveBrochureSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid brochure payload.' });
  }
  const saved = saveBrochure({
    ...parsed.data,
    userId: req.user?.id || null,
  });
  return res.status(201).json({ brochure: saved });
});

router.put('/:id', optionalAuth, (req, res) => {
  const parsed = saveBrochureSchema.safeParse({ ...req.body, id: req.params.id });
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid brochure payload.' });
  }
  const existing = getBrochureById(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Brochure not found.' });
  }
  const updated = saveBrochure({
    ...parsed.data,
    id: req.params.id,
    userId: existing.userId ?? req.user?.id ?? null,
  });
  return res.json({ brochure: updated });
});

router.delete('/:id', optionalAuth, (req, res) => {
  try {
    const deleted = deleteBrochureById(req.params.id, req.user?.id || null);
    if (!deleted) {
      return res.status(404).json({ error: 'Brochure not found.' });
    }
    return res.json({ deleted: true });
  } catch (err) {
    return res.status(403).json({ error: err.message });
  }
});

router.post('/:id/download', optionalAuth, (req, res) => {
  const updated = recordBrochureDownload(req.params.id, {
    userId: req.user?.id || null,
    format: req.body?.format || 'pdf',
    pageCount: req.body?.pageCount,
    templateId: req.body?.templateId,
  });
  if (!updated) {
    return res.status(404).json({ error: 'Brochure not found.' });
  }
  return res.json({ brochure: updated });
});

export default router;
