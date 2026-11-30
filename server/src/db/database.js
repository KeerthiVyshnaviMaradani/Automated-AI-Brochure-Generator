import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { hashPassword } from '../utils/security.js';

const dataDir = path.join(env.SERVER_ROOT, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.TEST_DB_PATH || path.join(dataDir, 'webbrochure.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS brochures (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    title TEXT NOT NULL,
    source_url TEXT NOT NULL,
    category TEXT NOT NULL,
    purpose TEXT NOT NULL DEFAULT 'overview',
    page_count INTEGER NOT NULL DEFAULT 2,
    template_id TEXT NOT NULL DEFAULT 'modern-corporate',
    data_json TEXT NOT NULL,
    customization_json TEXT NOT NULL DEFAULT '{}',
    download_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS download_history (
    id TEXT PRIMARY KEY,
    brochure_id TEXT NOT NULL,
    user_id TEXT,
    format TEXT NOT NULL DEFAULT 'pdf',
    page_count INTEGER NOT NULL,
    template_id TEXT NOT NULL,
    downloaded_at TEXT NOT NULL,
    FOREIGN KEY (brochure_id) REFERENCES brochures(id) ON DELETE CASCADE
  );
`);

// Seed demo user if not present
const demoEmail = 'demo@webbrochure.studio';
const existingDemo = db.prepare('SELECT id FROM users WHERE email = ?').get(demoEmail);
if (!existingDemo) {
  db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    'user_demo_001',
    'Demo Studio User',
    demoEmail,
    hashPassword('demo1234'),
    'demo',
    new Date().toISOString()
  );
}

export function createUser({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    throw new Error('An account with this email already exists.');
  }
  const id = `usr_${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, name.trim(), normalizedEmail, hashPassword(password), 'user', createdAt);
  return { id, name: name.trim(), email: normalizedEmail, role: 'user', created_at: createdAt };
}

export function findUserByEmail(email) {
  return db
    .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
    .get(email.trim().toLowerCase());
}

export function findUserById(id) {
  return db
    .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
    .get(id);
}

export function listBrochures(userId = null) {
  const rows = userId
    ? db
        .prepare(
          'SELECT * FROM brochures WHERE user_id = ? OR user_id IS NULL ORDER BY updated_at DESC'
        )
        .all(userId)
    : db
        .prepare('SELECT * FROM brochures WHERE user_id IS NULL ORDER BY updated_at DESC')
        .all();

  return rows.map(hydrateBrochureRow);
}

export function getBrochureById(id) {
  const row = db.prepare('SELECT * FROM brochures WHERE id = ?').get(id);
  return row ? hydrateBrochureRow(row) : null;
}

export function saveBrochure({
  id,
  userId = null,
  title,
  sourceUrl,
  category,
  purpose,
  pageCount,
  templateId,
  data,
  customization = {},
}) {
  const now = new Date().toISOString();
  const brochureId = id || `br_${crypto.randomUUID()}`;
  const existing = getBrochureById(brochureId);

  if (existing) {
    db.prepare(
      `UPDATE brochures
       SET title = ?, source_url = ?, category = ?, purpose = ?, page_count = ?,
           template_id = ?, data_json = ?, customization_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      title,
      sourceUrl,
      category,
      purpose,
      pageCount,
      templateId,
      JSON.stringify(data),
      JSON.stringify(customization),
      now,
      brochureId
    );
    return getBrochureById(brochureId);
  }

  db.prepare(
    `INSERT INTO brochures
     (id, user_id, title, source_url, category, purpose, page_count, template_id, data_json, customization_json, download_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(
    brochureId,
    userId,
    title,
    sourceUrl,
    category,
    purpose,
    pageCount,
    templateId,
    JSON.stringify(data),
    JSON.stringify(customization),
    now,
    now
  );
  return getBrochureById(brochureId);
}

export function deleteBrochureById(id, userId = null) {
  const existing = getBrochureById(id);
  if (!existing) return false;
  if (existing.userId && userId && existing.userId !== userId) {
    throw new Error('Unauthorized to delete this brochure.');
  }
  db.prepare('DELETE FROM brochures WHERE id = ?').run(id);
  return true;
}

export function recordBrochureDownload(brochureId, { userId = null, format = 'pdf', pageCount, templateId } = {}) {
  const existing = getBrochureById(brochureId);
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare('UPDATE brochures SET download_count = download_count + 1, updated_at = ? WHERE id = ?').run(
    now,
    brochureId
  );
  db.prepare(
    'INSERT INTO download_history (id, brochure_id, user_id, format, page_count, template_id, downloaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    `dl_${crypto.randomUUID()}`,
    brochureId,
    userId,
    format,
    pageCount || existing.pageCount,
    templateId || existing.templateId,
    now
  );
  return getBrochureById(brochureId);
}

export function getDownloadHistory(userId = null) {
  const rows = userId
    ? db
        .prepare(
          `SELECT dh.*, b.title, b.source_url
           FROM download_history dh
           JOIN brochures b ON b.id = dh.brochure_id
           WHERE dh.user_id = ? OR dh.user_id IS NULL
           ORDER BY dh.downloaded_at DESC
           LIMIT 50`
        )
        .all(userId)
    : db
        .prepare(
          `SELECT dh.*, b.title, b.source_url
           FROM download_history dh
           JOIN brochures b ON b.id = dh.brochure_id
           WHERE dh.user_id IS NULL
           ORDER BY dh.downloaded_at DESC
           LIMIT 50`
        )
        .all();
  return rows;
}

function hydrateBrochureRow(row) {
  let data = {};
  let customization = {};
  try {
    data = JSON.parse(row.data_json);
  } catch {
    data = {};
  }
  try {
    customization = JSON.parse(row.customization_json || '{}');
  } catch {
    customization = {};
  }
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    sourceUrl: row.source_url,
    category: row.category,
    purpose: row.purpose,
    pageCount: row.page_count,
    templateId: row.template_id,
    data,
    customization,
    downloadCount: row.download_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
