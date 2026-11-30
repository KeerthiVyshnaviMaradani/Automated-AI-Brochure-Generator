import express from 'express';
import { z } from 'zod';
import { analyzeWebsite } from '../services/crawler.js';

const router = express.Router();

const analyzeSchema = z.object({
  url: z.string().trim().min(1, 'Website URL is required.').max(2048),
});

async function handleAnalyze(req, res) {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid URL request.' });
  }
  try {
    const analysis = await analyzeWebsite(parsed.data.url);
    return res.json({ success: true, analysis });
  } catch (err) {
    return res.status(422).json({
      success: false,
      error: err.message || 'Failed to analyze the requested website.',
    });
  }
}

router.post('/website/analyze', handleAnalyze);
router.post('/scrape', handleAnalyze);

export default router;
