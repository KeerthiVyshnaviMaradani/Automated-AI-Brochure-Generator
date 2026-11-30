import express from 'express';
import { z } from 'zod';
import { createUser, findUserByEmail } from '../db/database.js';
import { signToken, verifyPassword } from '../utils/security.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(80),
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
});

const signinSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

router.post('/signup', (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup data.' });
  }
  try {
    const user = createUser(parsed.data);
    const token = signToken({ sub: user.id, email: user.email, role: user.role });
    return res.status(201).json({ user, token });
  } catch (err) {
    return res.status(409).json({ error: err.message });
  }
});

router.post('/signin', (req, res) => {
  const parsed = signinSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
  }
  const userRecord = findUserByEmail(parsed.data.email);
  if (!userRecord || !verifyPassword(parsed.data.password, userRecord.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  const user = {
    id: userRecord.id,
    name: userRecord.name,
    email: userRecord.email,
    role: userRecord.role,
    created_at: userRecord.created_at,
  };
  const token = signToken({ sub: user.id, email: user.email, role: user.role });
  return res.json({ user, token });
});

router.post('/demo', (_req, res) => {
  const demoRecord = findUserByEmail('demo@webbrochure.studio');
  if (!demoRecord) {
    return res.status(500).json({ error: 'Demo user is not configured.' });
  }
  const user = {
    id: demoRecord.id,
    name: demoRecord.name,
    email: demoRecord.email,
    role: demoRecord.role,
    created_at: demoRecord.created_at,
  };
  const token = signToken({ sub: user.id, email: user.email, role: user.role });
  return res.json({ user, token });
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

export default router;
