import 'dotenv/config';
import { initAndSeedTalkSasaDb } from './talksasaDb.ts';

async function main() {
  if (!process.env.TALKSASA_DB_HOST || !process.env.TALKSASA_DB_NAME || !process.env.TALKSASA_DB_USER) {
    console.error(
      '[TalkSasa Seed] Missing TALKSASA_DB_HOST, TALKSASA_DB_NAME, or TALKSASA_DB_USER in environment variables.'
    );
    process.exit(1);
  }

  const status = await initAndSeedTalkSasaDb();
  console.log('[TalkSasa Seed] Complete:', JSON.stringify(status));
  process.exit(0);
}

main().catch((err) => {
  console.error('[TalkSasa Seed] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
