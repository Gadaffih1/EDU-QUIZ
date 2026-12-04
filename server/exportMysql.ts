import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbExportMysqlDump, initAndSeedTalkSasaDb } from './talksasaDb.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_DIR = path.resolve(__dirname, '..', 'database');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'eduquiz_talksasa_export.sql');

async function main() {
  const status = await initAndSeedTalkSasaDb();
  const { sql, tableCounts } = await dbExportMysqlDump();
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  await fs.writeFile(OUTPUT_FILE, sql, 'utf8');
  const totalRows = Object.values(tableCounts).reduce((sum, n) => sum + n, 0);
  console.log(
    `[EduQuiz MySQL Export] Wrote ${OUTPUT_FILE} (${totalRows} rows across ${Object.keys(tableCounts).length} tables; source mode: ${status.mode}).`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('[EduQuiz MySQL Export] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
