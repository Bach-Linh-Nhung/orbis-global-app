import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.resolve(process.cwd(), 'apps/api/data/orbis.sqlite');

if (!fs.existsSync(dbPath)) {
  console.error(`[ORBIS Backup] Database not found at ${dbPath}`);
  process.exit(1);
}

const backupDir = path.resolve(path.dirname(dbPath), 'backups');
fs.mkdirSync(backupDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.join(backupDir, `orbis-backup-${stamp}.sqlite`);

const db = new DatabaseSync(dbPath);
db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
db.close();

const sizeKb = (fs.statSync(target).size / 1024).toFixed(1);
console.log(`[ORBIS Backup] Snapshot saved successfully: ${target} (${sizeKb} KB)`);
