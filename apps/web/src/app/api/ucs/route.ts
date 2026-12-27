import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const MAX_PAGE_SIZE = 50;

export async function GET(request: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const rawPageSize = Number.parseInt(searchParams.get('pageSize') || '10', 10);
  const search = (searchParams.get('search') || '').trim();

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.min(rawPageSize, MAX_PAGE_SIZE)
      : 10;

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from('unidades_consumidoras')
    .select('*', { count: 'exact' })
    .order('numero_uc', { ascending: true });

  if (search) {
    // Strip characters that can break PostgREST `.or()` filter syntax
    const sanitized = search.replace(/[(),%]/g, ' ').trim();
    if (sanitized) {
      const pattern = `%${sanitized}%`;
      query = query.or(
        `numero_uc.ilike.${pattern},endereco.ilike.${pattern},responsavel_nome.ilike.${pattern},responsavel_email.ilike.${pattern}`
      );
    }
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return NextResponse.json({
    data: data ?? [],
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
    },
  });
}
