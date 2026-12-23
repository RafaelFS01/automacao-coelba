import 'dotenv/config';
import { decrypt } from '@neoenergia/shared';
import { runScraperJob } from './jobs/scraper.job.js';
import { getSupabaseClient } from './lib/supabase.js';

async function resolveCredentials(): Promise<{ doc: string; pass: string; state: string }> {
  const supabase = getSupabaseClient();
  const encryptionKey = process.env.ENCRYPTION_KEY;
  const fallbackState = process.env.NEOENERGIA_STATE || 'Bahia';

  if (supabase && encryptionKey) {
    const { data, error } = await supabase
      .from('configuracoes_sistema')
      .select('neoenergia_documento_enc, neoenergia_senha_enc, estado_padrao')
      .eq('id', 1)
      .maybeSingle();

    if (!error && data?.neoenergia_documento_enc && data?.neoenergia_senha_enc) {
      return {
        doc: decrypt(data.neoenergia_documento_enc, encryptionKey),
        pass: decrypt(data.neoenergia_senha_enc, encryptionKey),
        state: data.estado_padrao || fallbackState,
      };
    }
  }

  const doc = process.env.NEOENERGIA_DOC;
  const pass = process.env.NEOENERGIA_PASS;

  if (!doc || !pass) {
    throw new Error('Missing Neoenergia credentials in configuracoes_sistema and .env');
  }

  return { doc, pass, state: fallbackState };
}

async function main() {
  const headless = process.env.HEADLESS !== 'false';
  const { doc, pass, state } = await resolveCredentials();

  console.log(`Starting Neoenergia scraper (headless=${headless}, state=${state})...`);
  const result = await runScraperJob({ doc, pass, state, headless });
  console.log('Scraper finished:', JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error('Scraper failed:', err);
  process.exit(1);
});
