import { decrypt } from '@neoenergia/shared';
import { getSupabaseClient } from './supabase.js';

export interface NeoenergiaCredentials {
  doc: string;
  pass: string;
  state: string;
}

export async function resolveCredentials(): Promise<NeoenergiaCredentials> {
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
