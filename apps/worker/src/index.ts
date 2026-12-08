import 'dotenv/config';
import { runScraperJob } from './jobs/scraper.job.js';

async function main() {
  const doc = process.env.NEOENERGIA_DOC;
  const pass = process.env.NEOENERGIA_PASS;
  const state = process.env.NEOENERGIA_STATE || 'Bahia';
  const headless = process.env.HEADLESS !== 'false';

  if (!doc || !pass) {
    console.error('Missing NEOENERGIA_DOC or NEOENERGIA_PASS in .env');
    process.exit(1);
  }

  console.log(`Starting Neoenergia scraper (headless=${headless}, state=${state})...`);
  const result = await runScraperJob({ doc, pass, state, headless });
  console.log('Scraper finished:', JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('Scraper failed:', err);
  process.exit(1);
});
