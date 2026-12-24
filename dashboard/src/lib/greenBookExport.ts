// ============================================================================
// RAUMOPS ERP — ADIM 10D: YEŞİL DEFTER EXCEL (.XLSX) / CSV / PDF ÇIKTI MOTORU
// Ekranla birebir aynı icmal, mahal ve ihzarat satırlarını üretir.
// ============================================================================

import * as XLSX from 'xlsx';
import type { GreenBookPeriod, GreenBookSummaryResult } from './greenBookEngine';

export interface GreenBookExportContext {
  projectName: string;
  contractNo: string;
  contractName: string;
  period: GreenBookPeriod;
  summary: GreenBookSummaryResult;
}

function fmtNumTR(value: number, decimals: number): string {
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(value) ? value : 0);
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function csvCell(val: string | number): string {
  const s = String(val ?? '');
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export function buildGreenBookXlsxBuffer(ctx: GreenBookExportContext): Uint8Array {
  const wb = XLSX.utils.book_new();

  const pozRows = ctx.summary.rows.map((r) => ({
    'Poz Kodu': r.poz_code,
    'Tanım': r.description,
    'Birim': r.unit,
    'Sözleşme Miktarı': r.contract_qty,
    'Önceki Toplam': r.prev_qty,
    'Bu Dönem': r.current_qty,
    'Genel Toplam': r.cumulative_qty,
    'Kalan': r.remaining_qty,
    'Gerçekleşme (%)': r.completion_pct,
    'İhzarat Gelen': r.ihzarat.gelen,
    'İhzarat Ödenen': r.ihzarat.odenen,
    'İhzarat İşe Giren': r.ihzarat.ise_giren,
    'İhzarat Kalan': r.ihzarat.kalan,
    'Uyarı': r.warnings.join('; '),
  }));

  const wsPoz = XLSX.utils.json_to_sheet(
    pozRows.length > 0
      ? pozRows
      : [{ 'Poz Kodu': 'Kayıt yok', 'Tanım': '', 'Birim': '', 'Sözleşme Miktarı': 0 }]
  );
  XLSX.utils.book_append_sheet(wb, wsPoz, 'Poz Icmali');

  const mahalRows = ctx.summary.space_rows.map((s) => ({
    'Mahal': s.space_name,
    'Poz Kodu': s.poz_code,
    'Birim': s.unit,
    'Önceki': s.prev_qty,
    'Bu Dönem': s.current_qty,
    'Toplam': s.cumulative_qty,
    'Hareket Sayısı': s.movement_count,
  }));
  const wsMahal = XLSX.utils.json_to_sheet(
    mahalRows.length > 0 ? mahalRows : [{ 'Mahal': 'Kayıt yok', 'Poz Kodu': '' }]
  );
  XLSX.utils.book_append_sheet(wb, wsMahal, 'Mahal Icmali');

  const ihzRows = ctx.summary.ihzarat_rows.map((i) => ({
    'Poz Kodu': i.poz_code,
    'Tanım': i.description,
    'Birim': i.unit,
    'Gelen': i.gelen,
    'Ödenen': i.odenen,
    'İşe Giren': i.ise_giren,
    'Kalan': i.kalan,
    'Ödenebilir Kalan': i.odenebilir_kalan,
    'Uyarı': i.warnings.join('; '),
  }));
  const wsIhz = XLSX.utils.json_to_sheet(
    ihzRows.length > 0 ? ihzRows : [{ 'Poz Kodu': 'Kayıt yok', 'Tanım': '' }]
  );
  XLSX.utils.book_append_sheet(wb, wsIhz, 'Ihzarat');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Uint8Array(out);
}

export function buildGreenBookCsv(ctx: GreenBookExportContext): string {
  const header = [
    'Poz Kodu',
    'Tanım',
    'Birim',
    'Sözleşme',
    'Önceki',
    'Bu Dönem',
    'Toplam',
    'Kalan',
    '%',
    'Uyarı',
  ].join(';');

  const lines = ctx.summary.rows.map((r) =>
    [
      csvCell(r.poz_code),
      csvCell(r.description),
      csvCell(r.unit),
      csvCell(fmtNumTR(r.contract_qty, r.decimals)),
      csvCell(fmtNumTR(r.prev_qty, r.decimals)),
      csvCell(fmtNumTR(r.current_qty, r.decimals)),
      csvCell(fmtNumTR(r.cumulative_qty, r.decimals)),
      csvCell(fmtNumTR(r.remaining_qty, r.decimals)),
      csvCell(fmtNumTR(r.completion_pct, 1)),
      csvCell(r.warnings.join(' | ')),
    ].join(';')
  );

  return '\uFEFF' + [header, ...lines].join('\r\n');
}

export function buildGreenBookPrintHtml(ctx: GreenBookExportContext): string {
  const dirLabel = ctx.period.ledger_direction === 'taseron' ? 'TAŞERON YEŞİL DEFTERİ' : 'İŞVEREN YEŞİL DEFTERİ';
  const rowsHtml = ctx.summary.rows
    .map(
      (r) => `
      <tr>
        <td style="font-family:monospace">${escapeHtml(r.poz_code)}</td>
        <td>${escapeHtml(r.description)}</td>
        <td style="text-align:center">${escapeHtml(r.unit)}</td>
        <td style="text-align:right">${fmtNumTR(r.contract_qty, r.decimals)}</td>
        <td style="text-align:right">${fmtNumTR(r.prev_qty, r.decimals)}</td>
        <td style="text-align:right;font-weight:600">${fmtNumTR(r.current_qty, r.decimals)}</td>
        <td style="text-align:right;font-weight:700">${fmtNumTR(r.cumulative_qty, r.decimals)}</td>
        <td style="text-align:right">${fmtNumTR(r.remaining_qty, r.decimals)}</td>
        <td style="text-align:right">%${fmtNumTR(r.completion_pct, 1)}</td>
        <td>${escapeHtml(r.warnings.join(', ') || '—')}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>Yeşil Defter — ${escapeHtml(ctx.contractNo)} — Dönem ${ctx.period.period_no}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111; margin: 24px; font-size: 11px; }
    h1 { font-size: 16px; margin: 0 0 6px 0; }
    .meta { display: flex; justify-content: space-between; border-bottom: 2px solid #222; padding-bottom: 8px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #bbb; padding: 5px 6px; }
    th { background: #f2f2f2; text-align: left; font-weight: 700; }
    .sigs { display: flex; justify-content: space-between; margin-top: 36px; }
    .sig { width: 30%; text-align: center; border-top: 1px solid #333; padding-top: 6px; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="meta">
    <div>
      <h1>${dirLabel}</h1>
      <div><strong>Proje:</strong> ${escapeHtml(ctx.projectName)}</div>
      <div><strong>Sözleşme:</strong> ${escapeHtml(ctx.contractNo)} — ${escapeHtml(ctx.contractName)}</div>
    </div>
    <div style="text-align:right">
      <div><strong>Dönem:</strong> #${ctx.period.period_no} (${escapeHtml(ctx.period.period_label)})</div>
      <div><strong>Durum:</strong> ${escapeHtml(ctx.period.status.toUpperCase())}</div>
      <div><strong>Poz Sayısı:</strong> ${ctx.summary.totals.position_count} · <strong>Aşım:</strong> ${ctx.summary.totals.overrun_count}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Poz</th><th>Tanım</th><th>Birim</th><th>Sözleşme</th><th>Önceki</th>
        <th>Bu Dönem</th><th>Toplam</th><th>Kalan</th><th>%</th><th>Uyarı</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sigs">
    <div class="sig">Hazırlayan (Saha / Hakediş)</div>
    <div class="sig">Kontrol Eden (Teknik Ofis)</div>
    <div class="sig">Onaylayan (Proje Müdürü / İdare)</div>
  </div>
</body>
</html>`;
}
