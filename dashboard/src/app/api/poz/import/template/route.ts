import { NextResponse } from 'next/server';
import { generatePozImportTemplateBuffer } from '@/lib/pozImportPipeline';

export async function GET() {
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
