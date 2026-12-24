// ============================================================================
// RAUMOPS ERP — ADIM 11D: HAKEDİŞ EXCEL (.XLSX) / CSV / PDF ÇIKTI MOTORU
// Ekranla birebir aynı Arka Kapak (A-G), Çarşaf, İcmal, İhzarat ve Kesintiler.
// Terimler docs/SOZLUK.md ile %100 uyumludur.
// ============================================================================

import * as XLSX from 'xlsx';

export interface HakedisExportReport {
  period_no: number;
  ledger_direction: 'isveren' | 'taseron';
  contract_type: string;
  currency: string;
  status: string;
  amount_a1_imalat: number;
  amount_a2_ihzarat: number;
  amount_a: number;
  amount_b: number;
  amount_c: number;
  amount_d: number;
  amount_e: number;
  amount_f: number;
  amount_g: number;
  total_deductions: number;
  net_payable: number;
  is_deductions_draft: boolean;
  reconciliation_ok: boolean;
  reservation_note: string;
}

export interface HakedisExportLine {
  poz_code: string;
  description: string;
  work_group: string;
  unit: string;
  contract_qty: number;
  prev_qty: number;
  current_qty: number;
  cumulative_qty: number;
  unit_price: number;
  prev_amount: number;
  current_amount: number;
  cumulative_amount: number;
  ihzarat_gelen: number;
  ihzarat_odenen: number;
  ihzarat_ise_giren: number;
  ihzarat_kalan: number;
}

export interface HakedisExportIcmal {
  work_group: string;
  count: number;
  prev: number;
  curr: number;
  cum: number;
  share_pct: number;
}

export interface HakedisExportDeduction {
  sort_order: number;
  label: string;
  base_amount: number;
  rate: number;
  amount: number;
  legal_basis: string;
  param_version: string;
  is_draft: boolean;
}

export interface HakedisExportContext {
  projectName: string;
  contractNo: string;
  contractName: string;
  report: HakedisExportReport;
  lines: HakedisExportLine[];
  icmal: HakedisExportIcmal[];
  deductions: HakedisExportDeduction[];
}

function fmtMoneyTR(val: number, currency = 'TRY'): string {
  const s = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(val) ? val : 0);
  const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : 'TL';
  return `${s} ${sym}`;
}

function fmtQtyTR(val: number): string {
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(Number.isFinite(val) ? val : 0);
}

function esc(s: string): string {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function csvCell(v: string | number): string {
  const s = String(v ?? '');
  if (s.includes(';') || s.includes('"') || s.includes('\n')) return `"${s.replaceAll('"', '""')}"`;
  return s;
}

export function buildHakedisXlsxBuffer(ctx: HakedisExportContext): Uint8Array {
  const wb = XLSX.utils.book_new();
  const r = ctx.report;
  const draftTag = r.is_deductions_draft ? ' (TASLAK)' : '';

  const arkaKapakRows = [
    { Kod: 'A1', Kalem: 'Sözleşme Fiyatlarıyla Yapılan İmalat (Çarşaf = İcmal)', Tutar: Number(r.amount_a1_imalat) },
    { Kod: 'A2', Kalem: 'Net İhzarat (İşe Giren Düşülmüş)', Tutar: Number(r.amount_a2_ihzarat) },
    { Kod: 'A', Kalem: 'Sözleşme Fiyatlarıyla Yapılan İş Toplamı (A1 + A2)', Tutar: Number(r.amount_a) },
    { Kod: 'B', Kalem: 'Fiyat Farkı', Tutar: Number(r.amount_b) },
    { Kod: 'C', Kalem: 'Toplam (Kümülatif) Tutar (A + B)', Tutar: Number(r.amount_c) },
    { Kod: 'D', Kalem: 'Önceki Onaylı Hakedişler Toplamı', Tutar: Number(r.amount_d) },
    { Kod: 'E', Kalem: 'Bu Dönem Hakediş Tutarı (C - D)', Tutar: Number(r.amount_e) },
    { Kod: 'F', Kalem: 'KDV', Tutar: Number(r.amount_f) },
    { Kod: 'G', Kalem: 'Tahakkuk Tutarı (E + F)', Tutar: Number(r.amount_g) },
    { Kod: '-', Kalem: `Kesinti ve Mahsuplar Toplamı${draftTag}`, Tutar: Number(r.total_deductions) },
    { Kod: '=', Kalem: `Ödenecek (Net)${draftTag}`, Tutar: Number(r.net_payable) },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(arkaKapakRows), 'Arka Kapak');

  const carsafRows = ctx.lines.map((l) => ({
    'Poz': l.poz_code,
    'Tanım': l.description,
    'İş Grubu': l.work_group,
    'Birim': l.unit,
    'Sözleşme': Number(l.contract_qty),
    'Önceki': Number(l.prev_qty),
    'Bu Dönem': Number(l.current_qty),
    'Toplam': Number(l.cumulative_qty),
    'Birim Fiyat': Number(l.unit_price),
    'Önceki Tutar': Number(l.prev_amount),
    'Bu Dönem Tutar': Number(l.current_amount),
    'Toplam Tutar': Number(l.cumulative_amount),
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(carsafRows.length > 0 ? carsafRows : [{ Poz: 'Kayıt yok' }]),
    'Carsaf'
  );

  const icmalRows = ctx.icmal.map((g) => ({
    'İş Grubu': g.work_group,
    'Poz Sayısı': g.count,
    'Önceki': Number(g.prev),
    'Bu Dönem': Number(g.curr),
    'Toplam': Number(g.cum),
    'Pay (%)': Number(g.share_pct),
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(icmalRows.length > 0 ? icmalRows : [{ 'İş Grubu': 'Kayıt yok' }]),
    'Icmal'
  );

  const ihzRows = ctx.lines
    .filter((l) => Number(l.ihzarat_gelen) !== 0 || Number(l.ihzarat_odenen) !== 0 || Number(l.ihzarat_ise_giren) !== 0)
    .map((l) => ({
      'Poz': l.poz_code,
      'Tanım': l.description,
      'Birim': l.unit,
      'Gelen': Number(l.ihzarat_gelen),
      'Ödenen': Number(l.ihzarat_odenen),
      'İşe Giren': Number(l.ihzarat_ise_giren),
      'Kalan': Number(l.ihzarat_kalan),
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(ihzRows.length > 0 ? ihzRows : [{ Poz: 'İhzarat yok' }]),
    'Ihzarat'
  );

  const dedRows = ctx.deductions.map((d) => ({
    'Sıra': d.sort_order,
    'Kesinti': d.label,
    'Matrah': Number(d.base_amount),
    'Oran (%)': Number((Number(d.rate) * 100).toFixed(4)),
    'Tutar': Number(d.amount),
    'Dayanak': d.legal_basis,
    'Sürüm': d.param_version,
    'Durum': d.is_draft ? 'TASLAK' : 'ONAYLI',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(dedRows.length > 0 ? dedRows : [{ Kesinti: 'Kesinti yok' }]),
    'Kesintiler'
  );

  const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Uint8Array(arr);
}

export function buildHakedisCsv(ctx: HakedisExportContext): string {
  const header = [
    'Poz',
    'Tanım',
    'İş Grubu',
    'Birim',
    'Sözleşme',
    'Önceki',
    'Bu Dönem',
    'Toplam',
    'Birim Fiyat',
    'Önceki Tutar',
    'Bu Dönem Tutar',
    'Toplam Tutar',
  ].join(';');

  const lines = ctx.lines.map((l) =>
    [
      csvCell(l.poz_code),
      csvCell(l.description),
      csvCell(l.work_group),
      csvCell(l.unit),
      csvCell(fmtQtyTR(Number(l.contract_qty))),
      csvCell(fmtQtyTR(Number(l.prev_qty))),
      csvCell(fmtQtyTR(Number(l.current_qty))),
      csvCell(fmtQtyTR(Number(l.cumulative_qty))),
      csvCell(fmtMoneyTR(Number(l.unit_price), ctx.report.currency)),
      csvCell(fmtMoneyTR(Number(l.prev_amount), ctx.report.currency)),
      csvCell(fmtMoneyTR(Number(l.current_amount), ctx.report.currency)),
      csvCell(fmtMoneyTR(Number(l.cumulative_amount), ctx.report.currency)),
    ].join(';')
  );
  return '\uFEFF' + [header, ...lines].join('\r\n');
}

export function buildHakedisPrintHtml(ctx: HakedisExportContext): string {
  const r = ctx.report;
  const cur = r.currency || 'TRY';
  const dirLabel = r.ledger_direction === 'taseron' ? 'TAŞERON HAKEDİŞ RAPORU' : 'İŞVEREN HAKEDİŞ RAPORU';
  const draftTag = r.is_deductions_draft ? ' [NET TUTAR: TASLAK]' : '';

  const carsafHtml = ctx.lines
    .map(
      (l) => `<tr>
      <td style="font-family:monospace">${esc(l.poz_code)}</td>
      <td>${esc(l.description)}</td>
      <td style="text-align:center">${esc(l.unit)}</td>
      <td style="text-align:right">${fmtQtyTR(Number(l.prev_qty))}</td>
      <td style="text-align:right">${fmtQtyTR(Number(l.current_qty))}</td>
      <td style="text-align:right;font-weight:700">${fmtQtyTR(Number(l.cumulative_qty))}</td>
      <td style="text-align:right">${fmtMoneyTR(Number(l.unit_price), cur)}</td>
      <td style="text-align:right">${fmtMoneyTR(Number(l.current_amount), cur)}</td>
      <td style="text-align:right;font-weight:700">${fmtMoneyTR(Number(l.cumulative_amount), cur)}</td>
    </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>Hakediş #${r.period_no} — ${esc(ctx.contractNo)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111; margin: 22px; font-size: 11px; }
    h1 { font-size: 15px; margin: 0 0 4px 0; }
    h2 { font-size: 13px; margin: 16px 0 6px 0; border-bottom: 1px solid #333; padding-bottom: 3px; }
    .meta { display: flex; justify-content: space-between; border-bottom: 2px solid #222; padding-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th, td { border: 1px solid #bbb; padding: 4px 6px; }
    th { background: #f2f2f2; text-align: left; }
    .bold { font-weight: 700; background: #f9f9f9; }
    .sigs { display: flex; justify-content: space-between; margin-top: 32px; }
    .sig { width: 30%; text-align: center; border-top: 1px solid #333; padding-top: 6px; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <div class="meta">
    <div>
      <h1>${dirLabel} — HAKEDİŞ #${r.period_no}${draftTag}</h1>
      <div><strong>Proje:</strong> ${esc(ctx.projectName)}</div>
      <div><strong>Sözleşme:</strong> ${esc(ctx.contractNo)} — ${esc(ctx.contractName)}</div>
    </div>
    <div style="text-align:right">
      <div><strong>Durum:</strong> ${esc(r.status.toUpperCase())}</div>
      <div><strong>Mutabakat:</strong> ${r.reconciliation_ok ? '4/4 TUTUYOR' : 'SAPMA VAR'}</div>
    </div>
  </div>

  <h2>Arka Kapak (A–G)</h2>
  <table>
    <tbody>
      <tr><td>A1</td><td>Sözleşme Fiyatlarıyla İmalat (Çarşaf = İcmal)</td><td style="text-align:right">${fmtMoneyTR(Number(r.amount_a1_imalat), cur)}</td></tr>
      <tr><td>A2</td><td>Net İhzarat (İşe Giren Düşülmüş)</td><td style="text-align:right">${fmtMoneyTR(Number(r.amount_a2_ihzarat), cur)}</td></tr>
      <tr class="bold"><td>A</td><td>Sözleşme Fiyatlarıyla Yapılan İş Toplamı</td><td style="text-align:right">${fmtMoneyTR(Number(r.amount_a), cur)}</td></tr>
      <tr><td>B</td><td>Fiyat Farkı</td><td style="text-align:right">${fmtMoneyTR(Number(r.amount_b), cur)}</td></tr>
      <tr class="bold"><td>C</td><td>Toplam (Kümülatif) Tutar (A + B)</td><td style="text-align:right">${fmtMoneyTR(Number(r.amount_c), cur)}</td></tr>
      <tr><td>D</td><td>Önceki Onaylı Hakedişler Toplamı</td><td style="text-align:right">${fmtMoneyTR(Number(r.amount_d), cur)}</td></tr>
      <tr class="bold"><td>E</td><td>Bu Dönem Hakediş Tutarı (C − D)</td><td style="text-align:right">${fmtMoneyTR(Number(r.amount_e), cur)}</td></tr>
      <tr><td>F</td><td>KDV</td><td style="text-align:right">${fmtMoneyTR(Number(r.amount_f), cur)}</td></tr>
      <tr class="bold"><td>G</td><td>Tahakkuk Tutarı (E + F)</td><td style="text-align:right">${fmtMoneyTR(Number(r.amount_g), cur)}</td></tr>
      <tr><td>−</td><td>Kesinti ve Mahsuplar Toplamı${draftTag}</td><td style="text-align:right">−${fmtMoneyTR(Number(r.total_deductions), cur)}</td></tr>
      <tr class="bold"><td>=</td><td>Ödenecek (Net)${draftTag}</td><td style="text-align:right">${fmtMoneyTR(Number(r.net_payable), cur)}</td></tr>
    </tbody>
  </table>
  ${r.reservation_note ? `<p><strong>İhtirazi Kayıt:</strong> ${esc(r.reservation_note)}</p>` : ''}

  <h2>Yapılan İşler Listesi (Çarşaf)</h2>
  <table>
    <thead>
      <tr>
        <th>Poz</th><th>Tanım</th><th>Birim</th><th>Önceki</th><th>Bu Dönem</th>
        <th>Toplam</th><th>Birim Fiyat</th><th>Bu Dönem Tutar</th><th>Toplam Tutar</th>
      </tr>
    </thead>
    <tbody>${carsafHtml}</tbody>
  </table>

  <div class="sigs">
    <div class="sig">Hazırlayan (Hakediş Sorumlusu)</div>
    <div class="sig">Kontrol / Teknik Onay (Proje Müdürü)</div>
    <div class="sig">Finansal Tahakkuk / Onay (Muhasebe / Patron)</div>
  </div>
</body>
</html>`;
}
