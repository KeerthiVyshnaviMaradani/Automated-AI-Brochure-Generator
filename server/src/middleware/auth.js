import { verifyToken } from '../utils/security.js';
import { findUserById } from '../db/database.js';

export function optionalAuth(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const decoded = verifyToken(token);
    if (decoded?.sub) {
      const user = findUserById(decoded.sub);
      if (user) {
        req.user = user;
      }
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const token = authHeader.slice(7).trim();
  const decoded = verifyToken(token);
  if (!decoded?.sub) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
  const user = findUserById(decoded.sub);
  if (!user) {
    return res.status(401).json({ error: 'User account no longer exists.' });
  }
  req.user = user;
  next();
}
