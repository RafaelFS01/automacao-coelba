import { NextResponse } from 'next/server';
import { encrypt } from '@neoenergia/shared';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const { data, error } = await supabase
    .from('configuracoes_sistema')
    .select(
      'id, neoenergia_documento_enc, neoenergia_senha_enc, estado_padrao, valor_kwh_padrao, dia_envio_padrao, email_remetente, email_assunto_template, email_html_template, updated_at'
    )
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    id: 1,
    has_credentials: Boolean(data?.neoenergia_documento_enc && data?.neoenergia_senha_enc),
    estado_padrao: data?.estado_padrao ?? 'Bahia',
    valor_kwh_padrao: Number(data?.valor_kwh_padrao ?? 0),
    dia_envio_padrao: Number(data?.dia_envio_padrao ?? 10),
    email_remetente: data?.email_remetente ?? 'cobranca@seudominio.com.br',
    email_assunto_template:
      data?.email_assunto_template ?? 'Fatura de Energia - {{mes_referencia}} ({{uc_numero}})',
    email_html_template:
      data?.email_html_template ??
      '<p>Olá {{responsavel_nome}},</p><p>Sua fatura da UC {{uc_numero}} ({{mes_referencia}}) fechou em <strong>R$ {{valor_total}}</strong> ({{consumo_kwh}} kWh).</p>',
    updated_at: data?.updated_at ?? null,
  });
}

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const body = await request.json();
  const updates: Record<string, unknown> = {
    id: 1,
    updated_at: new Date().toISOString(),
  };

  if (typeof body.estado_padrao === 'string' && body.estado_padrao.trim()) {
    updates.estado_padrao = body.estado_padrao.trim();
  }
  if (body.valor_kwh_padrao !== undefined) {
    const val = Number(body.valor_kwh_padrao);
    if (!Number.isFinite(val) || val < 0) {
      return NextResponse.json({ error: 'valor_kwh_padrao inválido.' }, { status: 400 });
    }
    updates.valor_kwh_padrao = val;
  }
  if (body.dia_envio_padrao !== undefined) {
    const day = Number(body.dia_envio_padrao);
    if (!Number.isInteger(day) || day < 1 || day > 28) {
      return NextResponse.json(
        { error: 'dia_envio_padrao deve ser um inteiro entre 1 e 28.' },
        { status: 400 }
      );
    }
    updates.dia_envio_padrao = day;
  }
  if (typeof body.email_remetente === 'string' && body.email_remetente.trim()) {
    updates.email_remetente = body.email_remetente.trim();
  }
  if (typeof body.email_assunto_template === 'string') {
    updates.email_assunto_template = body.email_assunto_template;
  }
  if (typeof body.email_html_template === 'string') {
    updates.email_html_template = body.email_html_template;
  }

  const doc = typeof body.neoenergia_documento === 'string' ? body.neoenergia_documento.trim() : '';
  const pass = typeof body.neoenergia_senha === 'string' ? body.neoenergia_senha : '';

  if (doc || pass) {
    const encryptionKey = process.env.ENCRYPTION_KEY;
    if (!encryptionKey) {
      return NextResponse.json(
        { error: 'ENCRYPTION_KEY não configurada no servidor.' },
        { status: 500 }
      );
    }
    if (doc) updates.neoenergia_documento_enc = encrypt(doc, encryptionKey);
    if (pass) updates.neoenergia_senha_enc = encrypt(pass, encryptionKey);
  }

  const { error } = await supabase
    .from('configuracoes_sistema')
    .upsert(updates, { onConflict: 'id' });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
