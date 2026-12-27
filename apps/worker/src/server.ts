import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import { resolveCredentials } from './lib/credentials.js';
import { runScraperJob } from './jobs/scraper.job.js';
import { runBillingJob, sendTestEmail } from './jobs/billing.job.js';

let isScraperRunning = false;

function verifySecret(req: Request, res: Response, next: NextFunction): void {
  const configuredSecret = process.env.WORKER_WEBHOOK_SECRET;
  if (!configuredSecret) {
    res.status(500).json({ error: 'WORKER_WEBHOOK_SECRET is not configured on worker.' });
    return;
  }

  const headerSecret = req.header('x-worker-secret');
  const authHeader = req.header('authorization');
  const bearerSecret = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const provided = headerSecret || bearerSecret || '';

  const a = Buffer.from(provided);
  const b = Buffer.from(configuredSecret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  next();
}

export async function triggerScraperSafely() {
  if (isScraperRunning) {
    return { alreadyRunning: true as const };
  }

  isScraperRunning = true;
  try {
    const headless = process.env.HEADLESS !== 'false';
    const { doc, pass, state } = await resolveCredentials();
    const result = await runScraperJob({ doc, pass, state, headless });
    return { alreadyRunning: false as const, result };
  } finally {
    isScraperRunning = false;
  }
}

export function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      scraperRunning: isScraperRunning,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/sync', verifySecret, async (req, res) => {
    if (isScraperRunning) {
      res.status(409).json({ error: 'Scraper já está em execução.' });
      return;
    }

    const runAsync = req.query.async === 'true';
    if (runAsync) {
      res.status(202).json({ status: 'STARTED' });
      triggerScraperSafely().catch((err) => {
        console.error('[server] Background scraper failed:', err);
      });
      return;
    }

    // Keep HTTP connection open until scraper completes so serverless hosts (Cloud Run)
    // do not throttle CPU mid-execution.
    try {
      const outcome = await triggerScraperSafely();
      if (outcome.alreadyRunning) {
        res.status(409).json({ error: 'Scraper já está em execução.' });
        return;
      }
      res.json({ status: 'SUCESSO', result: outcome.result });
    } catch (err) {
      console.error('[server] Scraper failed:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/billing/run', verifySecret, async (req, res) => {
    try {
      const ignoreDayCheck = Boolean(req.body?.ignoreDayCheck);
      const result = await runBillingJob({ ignoreDayCheck });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/billing/resend', verifySecret, async (req, res) => {
    try {
      const { ucId, mesReferencia } = req.body ?? {};
      if (!ucId || typeof ucId !== 'string') {
        res.status(400).json({ error: 'ucId é obrigatório.' });
        return;
      }
      const result = await runBillingJob({
        ucId,
        mesReferencia: typeof mesReferencia === 'string' ? mesReferencia : undefined,
        ignoreDayCheck: true,
        forceResend: true,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/billing/test', verifySecret, async (req, res) => {
    try {
      const { to, subjectTemplate, htmlTemplate, from } = req.body ?? {};
      if (!to || typeof to !== 'string') {
        res.status(400).json({ error: 'Campo "to" é obrigatório.' });
        return;
      }
      const result = await sendTestEmail({ to, subjectTemplate, htmlTemplate, from });
      res.json({ ok: true, id: result.id ?? null });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  const port = Number.parseInt(process.env.PORT || '3001', 10);
  app.listen(port, '0.0.0.0', () => {
    console.log(`[worker] HTTP server listening on port ${port}`);
  });
}
