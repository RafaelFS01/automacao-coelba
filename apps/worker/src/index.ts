import 'dotenv/config';
import cron from 'node-cron';
import { runBillingJob } from './jobs/billing.job.js';
import { startServer, triggerScraperSafely } from './server.js';

function registerCronJobs() {
  const enableCron = process.env.ENABLE_CRON !== 'false';
  if (!enableCron) {
    console.log('[cron] Disabled via ENABLE_CRON=false');
    return;
  }

  const timezone = process.env.CRON_TZ || 'America/Bahia';
  const scraperCron = process.env.SCRAPER_CRON || '0 6 * * *';
  const billingCron = process.env.BILLING_CRON || '0 8 * * *';

  if (cron.validate(scraperCron)) {
    cron.schedule(
      scraperCron,
      () => {
        console.log('[cron] Triggering scheduled scraper run...');
        triggerScraperSafely().catch((err) => {
          console.error('[cron] Scheduled scraper failed:', err);
        });
      },
      { timezone }
    );
    console.log(`[cron] Scraper scheduled: "${scraperCron}" (${timezone})`);
  } else {
    console.warn(`[cron] Invalid SCRAPER_CRON expression: ${scraperCron}`);
  }

  if (cron.validate(billingCron)) {
    cron.schedule(
      billingCron,
      () => {
        console.log('[cron] Triggering scheduled billing run...');
        runBillingJob()
          .then((res) => console.log('[cron] Billing finished:', JSON.stringify(res)))
          .catch((err) => console.error('[cron] Scheduled billing failed:', err));
      },
      { timezone }
    );
    console.log(`[cron] Billing scheduled: "${billingCron}" (${timezone})`);
  } else {
    console.warn(`[cron] Invalid BILLING_CRON expression: ${billingCron}`);
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));

  if (args.has('--scrape-only')) {
    const outcome = await triggerScraperSafely();
    console.log('Scraper finished:', JSON.stringify(outcome, null, 2));
    return;
  }

  if (args.has('--billing-only')) {
    const result = await runBillingJob({ ignoreDayCheck: args.has('--ignore-day') });
    console.log('Billing finished:', JSON.stringify(result, null, 2));
    return;
  }

  startServer();
  registerCronJobs();
}

main().catch((err) => {
  console.error('Worker failed:', err);
  process.exit(1);
});
