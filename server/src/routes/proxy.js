import express from 'express';
import axios from 'axios';
import { assertSafeUrlTarget } from '../utils/security.js';

const router = express.Router();

router.get('/image-proxy', async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl) {
    return res.status(400).json({ error: 'Missing image url query parameter.' });
  }
  try {
    const safeUrl = await assertSafeUrlTarget(rawUrl);
    const response = await axios.get(safeUrl, {
      responseType: 'arraybuffer',
      timeout: 18000,
      maxRedirects: 4,
      maxContentLength: 25 * 1024 * 1024,
      maxBodyLength: 25 * 1024 * 1024,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
      },
    });
    const finalUrl = response.request?.res?.responseUrl || safeUrl;
    await assertSafeUrlTarget(finalUrl);

    const contentType = String(response.headers['content-type'] || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      return res.status(415).json({ error: 'Upstream URL did not return an image.' });
    }
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(Buffer.from(response.data));
  } catch (err) {
    return res.status(422).json({ error: err.message || 'Unable to load image.' });
  }
});

export default router;
