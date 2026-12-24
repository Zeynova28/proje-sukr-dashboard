import { NextResponse } from 'next/server';
import { requireServerAuth } from '@/lib/serverGuard';
import { searchPozDetective, type DetectiveCandidate } from '@/lib/pozCustomAndAnalysis';

export async function POST(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'position',
    action: 'view',
    entityType: 'poz_detective',
  });
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as { query?: string; unit?: string };
  const queryText = (body.query || '').trim();
  if (queryText.length < 2) {
    return NextResponse.json({ ok: false, error: 'Arama metni en az 2 karakter olmalıdır.' }, { status: 400 });
  }

  const { data, error } = await auth.adminClient
    .from('position_library')
    .select('id, poz_no, name, unit, technical_spec, unit_price, source_institution, source_year')
    .eq('is_archived', false)
    .limit(500);

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  const matches = searchPozDetective(queryText, (data ?? []) as DetectiveCandidate[], body.unit);
  return NextResponse.json({ ok: true, matches });
}
