import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '../..');
const projectRoot = path.resolve(serverRoot, '..');

for (const candidate of [
  path.join(projectRoot, '.env'),
  path.join(serverRoot, '.env'),
]) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate });
  }
}

export const env = {
  PORT: Number(process.env.PORT || 5000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET || 'webbrochure-dev-secret-change-me',
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || '').trim(),
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  OPENAI_API_KEY: (process.env.OPENAI_API_KEY || '').trim(),
  OPENAI_MODEL: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  CRAWL_MAX_PAGES: Math.min(Math.max(Number(process.env.CRAWL_MAX_PAGES || 6), 1), 12),
  CRAWL_TIMEOUT_MS: Math.min(Math.max(Number(process.env.CRAWL_TIMEOUT_MS || 12000), 3000), 30000),
  PLAYWRIGHT_HEADLESS: process.env.PLAYWRIGHT_HEADLESS !== 'false',
  PROJECT_ROOT: projectRoot,
  SERVER_ROOT: serverRoot,
};
