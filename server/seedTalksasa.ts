import 'dotenv/config';
import { initAndSeedTalkSasaDb } from './talksasaDb.ts';

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('[TalkSasa Seed] Missing DATABASE_URL in environment variables.');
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
