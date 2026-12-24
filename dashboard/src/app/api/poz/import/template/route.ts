import { NextResponse } from 'next/server';
import { generatePozImportTemplateBuffer } from '@/lib/pozImportPipeline';
import { requireServerAuth } from '@/lib/serverGuard';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'position',
    action: 'export',
    entityType: 'position_template',
  });
  if (!auth.ok) return auth.response;

  const buf = generatePozImportTemplateBuffer();
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="RaumOps_Poz_Aktarim_Sablonu.xlsx"',
      'Cache-Control': 'no-store',
    },
  });
}
