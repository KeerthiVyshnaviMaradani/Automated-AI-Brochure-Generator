import express from 'express';
import { z } from 'zod';
import {
  generateBrochureContent,
  recommendDesigns,
  rewriteBrochureSection,
  verifyBrochureFactualAccuracy,
} from '../services/brochureGenerator.js';
import { TEMPLATE_CATALOG } from '../data/templates.js';

const router = express.Router();

const generateSchema = z.object({
  analysis: z.record(z.any()),
  purpose: z.string().trim().default('overview'),
  pageCount: z.coerce.number().int().min(1).max(3).default(2),
});

router.get('/templates', (_req, res) => {
  return res.json({ templates: TEMPLATE_CATALOG });
});

router.post('/generate', async (req, res) => {
  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid generation request.' });
  }
  try {
    const brochure = await generateBrochureContent(parsed.data);
    return res.json({ success: true, brochure });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to generate brochure content.' });
  }
});

router.post('/rewrite', async (req, res) => {
  const { section, instruction, purpose } = req.body || {};
  if (!section || typeof section !== 'object') {
    return res.status(400).json({ error: 'Section object is required.' });
  }
  try {
    const rewritten = await rewriteBrochureSection({ section, instruction, purpose });
    return res.json({ success: true, section: rewritten });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to rewrite section.' });
  }
});

router.post('/verify', (req, res) => {
  const { brochureData, analysis } = req.body || {};
  if (!brochureData) {
    return res.status(400).json({ error: 'brochureData is required for verification.' });
  }
  const report = verifyBrochureFactualAccuracy({ brochureData, analysis });
  return res.json({ success: true, report });
});

router.post('/recommend-design', (req, res) => {
  const { categoryId, category, purpose } = req.body || {};
  const resolvedCategory = categoryId || category?.id || category || 'corporate';
  const result = recommendDesigns({ categoryId: resolvedCategory, purpose });
  return res.json({ success: true, ...result });
});

export default router;
