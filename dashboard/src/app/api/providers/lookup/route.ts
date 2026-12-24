import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import { lookupProvider, type ProviderId } from '@/lib/dataProviders';
import { canRevealSensitiveCardField } from '@/lib/masterCards';

const VALID_PROVIDERS = new Set<ProviderId>([
  'tcmb_evds',
  'gib_efatura',
  'taxpayer_detail',
  'tr_provinces',
  'osm_nominatim',
]);

export async function POST(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'external_provider',
  });
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as {
    action?: 'lookup' | 'reveal_sensitive';
    provider?: ProviderId;
    query?: Record<string, string>;
    entity_id?: string;
    field?: 'tax_no' | 'iban';
  };

  // Maskeli TCKN/IBAN yetkili açma + zorunlu denetim kaydı
  if (body.action === 'reveal_sensitive') {
    if (!canRevealSensitiveCardField(auth.role)) {
      await recordAuditLog(auth.adminClient, {
        company_id: auth.companyId,
        actor_id: auth.userId,
        actor_email: auth.email,
        actor_role: auth.role,
        entity_type: 'parties',
        entity_id: body.entity_id || 'unknown',
        action: `sensitive_reveal:${body.field || 'unknown'}`,
        outcome: 'denied',
        reason: 'TCKN/IBAN maske açma yetkisi yok.',
      });
      return NextResponse.json({ ok: false, error: 'Bu hassas alanı görüntüleme yetkiniz yok.' }, { status: 403 });
    }

    await recordAuditLog(auth.adminClient, {
      company_id: auth.companyId,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'parties',
      entity_id: body.entity_id || 'unknown',
      action: `sensitive_reveal:${body.field || 'unknown'}`,
      outcome: 'allowed',
      reason: 'Yetkili kullanıcı maskeli alanı görüntüledi',
    });
    return NextResponse.json({ ok: true, allowed: true });
  }

  if (!body.provider || !VALID_PROVIDERS.has(body.provider)) {
    return NextResponse.json({ ok: false, error: 'Geçersiz veri sağlayıcı kodu.' }, { status: 400 });
  }

  const result = await lookupProvider(body.provider, body.query || {});
  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
