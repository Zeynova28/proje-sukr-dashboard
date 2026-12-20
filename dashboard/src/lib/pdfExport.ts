/**
 * Sıfır bağımlılıklı gerçek PDF 1.4 üreticisi (RaumOps).
 * Tarayıcıda doğrudan `application/pdf` Blob olarak indirilebilir.
 */

export interface PdfTableColumn {
  header: string;
  widthRatio: number; // Toplam ~1.0
  align?: 'left' | 'right';
}

export interface PdfReportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  meta?: Array<{ label: string; value: string }>;
  columns: PdfTableColumn[];
  rows: string[][];
  summary?: Array<{ label: string; value: string; bold?: boolean }>;
  orientation?: 'portrait' | 'landscape';
}

/** Standart Helvetica (WinAnsi) için güvenli karakter dönüşümü */
export function toPdfSafeText(input: unknown): string {
  const s = String(input ?? '');
  return s
    .replace(/Ğ/g, 'G')
    .replace(/ğ/g, 'g')
    .replace(/Ş/g, 'S')
    .replace(/ş/g, 's')
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .replace(/Ö/g, 'O')
    .replace(/ö/g, 'o')
    .replace(/Ü/g, 'U')
    .replace(/ü/g, 'u')
    .replace(/Ç/g, 'C')
    .replace(/ç/g, 'c')
    .replace(/₺/g, 'TL ')
    .replace(/€/g, 'EUR ')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(text: string): string {
  return toPdfSafeText(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function truncateText(text: string, maxChars: number): string {
  const safe = toPdfSafeText(text);
  if (safe.length <= maxChars) return safe;
  return `${safe.slice(0, Math.max(0, maxChars - 2))}..`;
}

export function buildPdfBytes(opts: PdfReportOptions): Uint8Array {
  const landscape = opts.orientation === 'landscape';
  const pageW = landscape ? 842 : 595;
  const pageH = landscape ? 595 : 842;
  const marginX = 36;
  const marginTop = 42;
  const marginBottom = 42;
  const contentW = pageW - marginX * 2;
  const rowH = 18;

  const totalRatio = opts.columns.reduce((a, c) => a + c.widthRatio, 0) || 1;
  const colWidths = opts.columns.map((c) => (c.widthRatio / totalRatio) * contentW);

  const pageStreams: string[] = [];
  let cmds: string[] = [];
  let y = pageH - marginTop;

  const drawText = (x: number, yPos: number, text: string, size = 9, bold = false, rgb = '0.1 0.1 0.12') => {
    const fontKey = bold ? 'F2' : 'F1';
    cmds.push(`${rgb} rg BT /${fontKey} ${size} Tf 1 0 0 1 ${x.toFixed(1)} ${yPos.toFixed(1)} Tm (${escapePdfString(text)}) Tj ET`);
  };

  const drawRect = (x: number, yPos: number, w: number, h: number, fillRgb: string) => {
    cmds.push(`${fillRgb} rg ${x.toFixed(1)} ${yPos.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
  };

  const drawLine = (x1: number, y1: number, x2: number, y2: number, rgb = '0.82 0.84 0.87') => {
    cmds.push(`${rgb} RG 0.5 w ${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S`);
  };

  const drawHeaderBar = (isFirstPage: boolean) => {
    y = pageH - marginTop;
    drawRect(marginX, y - 4, contentW, 24, '0.09 0.11 0.14');
    drawText(marginX + 10, y + 4, opts.title, 12, true, '0.96 0.62 0.04');
    drawText(pageW - marginX - 75, y + 5, 'RaumOps ERP', 8, true, '0.85 0.87 0.90');
    y -= 20;

    if (isFirstPage) {
      if (opts.subtitle) {
        drawText(marginX, y, opts.subtitle, 9, false, '0.35 0.38 0.42');
        y -= 14;
      }
      if (opts.meta && opts.meta.length > 0) {
        const perRow = landscape ? 3 : 2;
        const cellW = contentW / perRow;
        for (let i = 0; i < opts.meta.length; i++) {
          const colIdx = i % perRow;
          const xPos = marginX + colIdx * cellW;
          const item = opts.meta[i];
          drawText(xPos, y, `${item.label}: ${item.value}`, 8, false, '0.2 0.22 0.25');
          if (colIdx === perRow - 1 || i === opts.meta.length - 1) {
            y -= 12;
          }
        }
        y -= 6;
      }
    } else {
      y -= 6;
    }

    // Tablo başlık satırı
    drawRect(marginX, y - rowH + 4, contentW, rowH, '0.93 0.94 0.96');
    let cx = marginX;
    opts.columns.forEach((col, idx) => {
      const cw = colWidths[idx];
      const maxChars = Math.max(4, Math.floor((cw - 8) / 4.6));
      const label = truncateText(col.header, maxChars);
      const tx = col.align === 'right' ? cx + cw - 4 - label.length * 4.4 : cx + 4;
      drawText(Math.max(cx + 2, tx), y - 8, label, 7.5, true, '0.18 0.2 0.24');
      cx += cw;
    });
    y -= rowH;
    drawLine(marginX, y + 4, pageW - marginX, y + 4, '0.7 0.72 0.76');
  };

  drawHeaderBar(true);

  opts.rows.forEach((row, rIdx) => {
    if (y - rowH < marginBottom + 24) {
      pageStreams.push(cmds.join('\n'));
      cmds = [];
      drawHeaderBar(false);
    }

    if (rIdx % 2 === 1) {
      drawRect(marginX, y - rowH + 4, contentW, rowH, '0.98 0.98 0.99');
    }

    let cx = marginX;
    opts.columns.forEach((col, cIdx) => {
      const cw = colWidths[cIdx];
      const maxChars = Math.max(4, Math.floor((cw - 8) / 4.2));
      const val = truncateText(row[cIdx] ?? '', maxChars);
      const tx = col.align === 'right' ? cx + cw - 4 - val.length * 4.1 : cx + 4;
      drawText(Math.max(cx + 2, tx), y - 8, val, 7.5, false, '0.12 0.14 0.18');
      cx += cw;
    });

    y -= rowH;
    drawLine(marginX, y + 4, pageW - marginX, y + 4, '0.9 0.91 0.93');
  });

  if (opts.summary && opts.summary.length > 0) {
    const needed = opts.summary.length * 14 + 20;
    if (y - needed < marginBottom) {
      pageStreams.push(cmds.join('\n'));
      cmds = [];
      y = pageH - marginTop;
    }
    y -= 10;
    opts.summary.forEach((s) => {
      const boxW = Math.min(280, contentW);
      const sx = pageW - marginX - boxW;
      if (s.bold) {
        drawRect(sx, y - 4, boxW, 15, '0.95 0.91 0.80');
      }
      drawText(sx + 6, y, s.label, s.bold ? 8.5 : 8, Boolean(s.bold), '0.12 0.14 0.18');
      const vStr = toPdfSafeText(s.value);
      drawText(Math.max(sx + 130, pageW - marginX - 6 - vStr.length * 4.5), y, vStr, s.bold ? 8.5 : 8, Boolean(s.bold), '0.12 0.14 0.18');
      y -= 14;
    });
  }

  pageStreams.push(cmds.join('\n'));

  // Sayfa alt bilgisi (numaralandırma)
  const nowStr = new Date().toLocaleString('tr-TR');
  const totalPages = pageStreams.length;
  const finalizedStreams = pageStreams.map((stream, i) => {
    const footer = [
      `0.5 0.52 0.56 rg BT /F1 7 Tf 1 0 0 1 ${marginX} 22 Tm (${escapePdfString(`Olusturulma: ${nowStr}`)}) Tj ET`,
      `0.5 0.52 0.56 rg BT /F1 7 Tf 1 0 0 1 ${pageW - marginX - 62} 22 Tm (Sayfa ${i + 1} / ${totalPages}) Tj ET`,
    ].join('\n');
    return `${stream}\n${footer}`;
  });

  // PDF nesne tablosu
  const objects: string[] = [];
  const pushObj = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = pushObj(''); // 1
  const pagesId = pushObj('');   // 2
  const fontRegularId = pushObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); // 3
  const fontBoldId = pushObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'); // 4

  const pageIds: number[] = [];
  for (const stream of finalizedStreams) {
    const contentId = pushObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = pushObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
        `/Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

export function downloadPdfReport(opts: PdfReportOptions): void {
  const bytes = buildPdfBytes(opts);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = opts.filename.endsWith('.pdf') ? opts.filename : `${opts.filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
