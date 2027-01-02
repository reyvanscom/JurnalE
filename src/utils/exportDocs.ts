import { dataUrlToUint8Array, isSafeImageDataUrl, neutralizeFormula } from './security';

export type ExportFitMode = 'one-page' | 'standard';

export interface PdfLayoutFit {
  fitMode: ExportFitMode;
  fontSize: number;
  headFontSize: number;
  cellPadding: number;
  marginMm: number;
  headerStartY: number;
  kopSchoolPt: number;
  kopTitlePt: number;
  kopMetaPt: number;
  logoMm: number;
  lineY1: number;
  lineY2: number;
  sigGapMm: number;
  sigFontPt: number;
  sigLineOffsetMm: number;
  sigBlockHeightMm: number;
  pageCount: number;
  fitsOnePage: boolean;
  tooSmall: boolean;
}

export interface ExportTablePayload {
  title: string;
  subtitle?: string;
  schoolName: string;
  teacherName: string;
  teacherNip?: string;
  principalName?: string;
  principalNip?: string;
  logoDataUrl?: string;
  periodLabel: string;
  headers: string[];
  rows: (string | number)[][];
  filenameBase: string;
  paperSize?: 'A4' | 'F4';
  orientation?: 'portrait' | 'landscape';
  fitMode?: ExportFitMode;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

function detectDocxImageType(dataUrl: string): 'png' | 'jpg' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'jpg';
  return 'png';
}

/** Ekspor Excel (.xlsx) aman dari formula injection (dimuat dinamis agar bundle awal ringan) */
export async function exportToExcel(data: ExportTablePayload): Promise<void> {
  const XLSX = await import('xlsx');
  const teacherNipLine = data.teacherNip ? ` (NIP. ${neutralizeFormula(data.teacherNip)})` : '';
  const principalLine = data.principalName
    ? `Kepala Sekolah: ${neutralizeFormula(data.principalName)}${
        data.principalNip ? ` (NIP. ${neutralizeFormula(data.principalNip)})` : ''
      }`
    : '';

  const aoa: (string | number)[][] = [
    [neutralizeFormula(data.schoolName || 'Sekolah')],
    [neutralizeFormula(data.title)],
    [
      `Guru: ${neutralizeFormula(data.teacherName || '-')}${teacherNipLine} | Periode: ${neutralizeFormula(data.periodLabel)}`,
    ],
    ...(principalLine ? [[principalLine]] : []),
    [],
    data.headers.map((h) => neutralizeFormula(h)),
    ...data.rows.map((r) =>
      r.map((cell) => (typeof cell === 'number' ? cell : neutralizeFormula(String(cell ?? ''))))
    ),
    [],
    ['Mengetahui,', ...Array(Math.max(data.headers.length - 3, 1)).fill(''), 'Guru,'],
    ['Kepala Sekolah', ...Array(Math.max(data.headers.length - 3, 1)).fill(''), ''],
    [],
    [],
    [
      neutralizeFormula(data.principalName || '____________________'),
      ...Array(Math.max(data.headers.length - 3, 1)).fill(''),
      neutralizeFormula(data.teacherName || '____________________'),
    ],
    [
      `NIP. ${neutralizeFormula(data.principalNip || '-')}`,
      ...Array(Math.max(data.headers.length - 3, 1)).fill(''),
      `NIP. ${neutralizeFormula(data.teacherNip || '-')}`,
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = data.headers.map((h, ci) => {
    let maxLen = h.length;
    for (const r of data.rows) {
      const len = String(r[ci] ?? '').length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 42) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap');
  XLSX.writeFile(wb, `${data.filenameBase}.xlsx`);
}

type LayoutTier = Omit<PdfLayoutFit, 'fitMode' | 'pageCount' | 'fitsOnePage' | 'tooSmall'>;

const STANDARD_LAYOUT_TIER: LayoutTier = {
  fontSize: 8.5,
  headFontSize: 8.5,
  cellPadding: 2.2,
  marginMm: 14,
  headerStartY: 36,
  kopSchoolPt: 13,
  kopTitlePt: 11,
  kopMetaPt: 9,
  logoMm: 18,
  lineY1: 31,
  lineY2: 32,
  sigGapMm: 12,
  sigFontPt: 9,
  sigLineOffsetMm: 21,
  sigBlockHeightMm: 27,
};

const ONE_PAGE_TIERS: LayoutTier[] = [
  STANDARD_LAYOUT_TIER,
  {
    fontSize: 8.0,
    headFontSize: 8.0,
    cellPadding: 1.85,
    marginMm: 12,
    headerStartY: 33,
    kopSchoolPt: 12.5,
    kopTitlePt: 10.5,
    kopMetaPt: 8.5,
    logoMm: 16,
    lineY1: 28.5,
    lineY2: 29.5,
    sigGapMm: 10,
    sigFontPt: 8.5,
    sigLineOffsetMm: 19,
    sigBlockHeightMm: 25,
  },
  {
    fontSize: 7.5,
    headFontSize: 7.5,
    cellPadding: 1.5,
    marginMm: 11,
    headerStartY: 31,
    kopSchoolPt: 12,
    kopTitlePt: 10,
    kopMetaPt: 8,
    logoMm: 15,
    lineY1: 27,
    lineY2: 27.8,
    sigGapMm: 9,
    sigFontPt: 8,
    sigLineOffsetMm: 17,
    sigBlockHeightMm: 22.5,
  },
  {
    fontSize: 7.0,
    headFontSize: 7.0,
    cellPadding: 1.25,
    marginMm: 10,
    headerStartY: 29,
    kopSchoolPt: 11.5,
    kopTitlePt: 9.5,
    kopMetaPt: 7.8,
    logoMm: 14,
    lineY1: 25.5,
    lineY2: 26.3,
    sigGapMm: 8,
    sigFontPt: 7.8,
    sigLineOffsetMm: 15.5,
    sigBlockHeightMm: 20.5,
  },
  {
    fontSize: 6.5,
    headFontSize: 6.5,
    cellPadding: 1.0,
    marginMm: 9.5,
    headerStartY: 27.5,
    kopSchoolPt: 11,
    kopTitlePt: 9.2,
    kopMetaPt: 7.5,
    logoMm: 13,
    lineY1: 24.2,
    lineY2: 25,
    sigGapMm: 7,
    sigFontPt: 7.5,
    sigLineOffsetMm: 14.5,
    sigBlockHeightMm: 19,
  },
  {
    fontSize: 6.0,
    headFontSize: 6.0,
    cellPadding: 0.8,
    marginMm: 9,
    headerStartY: 26,
    kopSchoolPt: 10.5,
    kopTitlePt: 9,
    kopMetaPt: 7.2,
    logoMm: 12,
    lineY1: 23,
    lineY2: 23.7,
    sigGapMm: 6.5,
    sigFontPt: 7.2,
    sigLineOffsetMm: 13.5,
    sigBlockHeightMm: 18,
  },
  {
    fontSize: 5.5,
    headFontSize: 5.5,
    cellPadding: 0.65,
    marginMm: 8,
    headerStartY: 24.5,
    kopSchoolPt: 10,
    kopTitlePt: 8.5,
    kopMetaPt: 7,
    logoMm: 11.5,
    lineY1: 21.8,
    lineY2: 22.5,
    sigGapMm: 5.5,
    sigFontPt: 7,
    sigLineOffsetMm: 12.5,
    sigBlockHeightMm: 16.5,
  },
  {
    fontSize: 5.0,
    headFontSize: 5.0,
    cellPadding: 0.5,
    marginMm: 7.5,
    headerStartY: 23.5,
    kopSchoolPt: 9.5,
    kopTitlePt: 8.2,
    kopMetaPt: 6.8,
    logoMm: 11,
    lineY1: 20.8,
    lineY2: 21.5,
    sigGapMm: 5,
    sigFontPt: 6.8,
    sigLineOffsetMm: 11.5,
    sigBlockHeightMm: 15.5,
  },
  {
    fontSize: 4.5,
    headFontSize: 4.5,
    cellPadding: 0.4,
    marginMm: 7,
    headerStartY: 22.5,
    kopSchoolPt: 9,
    kopTitlePt: 8,
    kopMetaPt: 6.5,
    logoMm: 10.5,
    lineY1: 20,
    lineY2: 20.6,
    sigGapMm: 4.5,
    sigFontPt: 6.5,
    sigLineOffsetMm: 11,
    sigBlockHeightMm: 14.5,
  },
];

/** Estimasi cepat sinkron tanpa memuat library PDF (untuk render awal instan) */
export function computePdfLayoutFit(
  data: Pick<ExportTablePayload, 'headers' | 'rows' | 'paperSize' | 'orientation' | 'fitMode'>
): PdfLayoutFit {
  const fitMode: ExportFitMode = data.fitMode || 'standard';
  const paper = data.paperSize || 'A4';
  const orientation = data.orientation || 'portrait';
  const rawW = paper === 'F4' ? 215 : 210;
  const rawH = paper === 'F4' ? 330 : 297;
  const pageHeight = orientation === 'landscape' ? rawW : rawH;
  const pageWidth = orientation === 'landscape' ? rawH : rawW;

  const estimate = (tier: LayoutTier) => {
    const colCount = Math.max(1, data.headers.length);
    const colWidthMm = (pageWidth - tier.marginMm * 2) / colCount;
    const charsPerLine = Math.max(6, Math.floor((colWidthMm - tier.cellPadding * 2) / (tier.fontSize * 0.22)));
    const lineHeightMm = tier.fontSize * 0.42;
    let totalRowsHeight = lineHeightMm + tier.cellPadding * 2 + 2;
    for (const r of data.rows) {
      let maxLines = 1;
      for (const c of r) {
        const len = String(c ?? '').length;
        maxLines = Math.max(maxLines, Math.ceil(len / charsPerLine));
      }
      totalRowsHeight += maxLines * lineHeightMm + tier.cellPadding * 2;
    }
    const usableHeight = pageHeight - tier.marginMm * 2;
    const endY = tier.headerStartY + totalRowsHeight;
    const pageCount = Math.max(1, Math.ceil((endY - tier.marginMm) / usableHeight));
    const lastPageUsed = endY - (pageCount - 1) * usableHeight;
    const needsExtraSigPage =
      lastPageUsed + tier.sigGapMm + tier.sigBlockHeightMm > pageHeight - tier.marginMm;
    return {
      pageCount: needsExtraSigPage ? pageCount + 1 : pageCount,
      finalY: endY,
    };
  };

  if (fitMode === 'standard') {
    const res = estimate(STANDARD_LAYOUT_TIER);
    return {
      ...STANDARD_LAYOUT_TIER,
      fitMode,
      pageCount: res.pageCount,
      fitsOnePage: res.pageCount === 1,
      tooSmall: false,
    };
  }

  for (const tier of ONE_PAGE_TIERS) {
    const res = estimate(tier);
    if (res.pageCount === 1) {
      return {
        ...tier,
        fitMode,
        pageCount: 1,
        fitsOnePage: true,
        tooSmall: tier.fontSize <= 5.5,
      };
    }
  }

  const fallback = ONE_PAGE_TIERS[ONE_PAGE_TIERS.length - 1];
  const res = estimate(fallback);
  return {
    ...fallback,
    fitMode,
    pageCount: res.pageCount,
    fitsOnePage: res.pageCount === 1,
    tooSmall: true,
  };
}

async function measureTableWithTierExact(
  data: Pick<ExportTablePayload, 'headers' | 'rows' | 'paperSize' | 'orientation'>,
  tier: LayoutTier
): Promise<{ pageCount: number; finalY: number; pageHeight: number }> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const paper = data.paperSize || 'A4';
  const orientation = data.orientation || 'portrait';
  const format: 'a4' | [number, number] = paper === 'F4' ? [215, 330] : 'a4';

  const probe = new jsPDF({ orientation, unit: 'mm', format });
  const pageHeight = probe.internal.pageSize.getHeight();
  const body = data.rows.map((r) => r.map((c) => String(c ?? '')));

  autoTable(probe, {
    startY: tier.headerStartY,
    head: [data.headers],
    body,
    styles: {
      fontSize: tier.fontSize,
      cellPadding: tier.cellPadding,
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
    },
    headStyles: {
      fontSize: tier.headFontSize,
      fillColor: [2, 132, 199],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    margin: {
      left: tier.marginMm,
      right: tier.marginMm,
      top: tier.marginMm,
      bottom: tier.marginMm,
    },
  });

  const lastY =
    (probe as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ||
    tier.headerStartY + 12;

  return {
    pageCount: probe.getNumberOfPages(),
    finalY: lastY,
    pageHeight,
  };
}

/** Hitung skala huruf & jarak baris akurat memakai jsPDF secara dinamis */
export async function computePdfLayoutFitAsync(
  data: Pick<ExportTablePayload, 'headers' | 'rows' | 'paperSize' | 'orientation' | 'fitMode'>
): Promise<PdfLayoutFit> {
  const fitMode: ExportFitMode = data.fitMode || 'standard';

  if (fitMode === 'standard') {
    const res = await measureTableWithTierExact(data, STANDARD_LAYOUT_TIER);
    const totalPages =
      res.finalY + STANDARD_LAYOUT_TIER.sigGapMm + STANDARD_LAYOUT_TIER.sigBlockHeightMm >
      res.pageHeight - STANDARD_LAYOUT_TIER.marginMm
        ? res.pageCount + 1
        : res.pageCount;

    return {
      ...STANDARD_LAYOUT_TIER,
      fitMode,
      pageCount: totalPages,
      fitsOnePage: totalPages === 1,
      tooSmall: false,
    };
  }

  for (const tier of ONE_PAGE_TIERS) {
    const res = await measureTableWithTierExact(data, tier);
    const fitsWithSig =
      res.pageCount === 1 &&
      res.finalY + tier.sigGapMm + tier.sigBlockHeightMm <= res.pageHeight - tier.marginMm;
    if (fitsWithSig) {
      return {
        ...tier,
        fitMode,
        pageCount: 1,
        fitsOnePage: true,
        tooSmall: tier.fontSize <= 5.5,
      };
    }
  }

  const fallback = ONE_PAGE_TIERS[ONE_PAGE_TIERS.length - 1];
  const res = await measureTableWithTierExact(data, fallback);
  const totalPages =
    res.finalY + fallback.sigGapMm + fallback.sigBlockHeightMm >
    res.pageHeight - fallback.marginMm
      ? res.pageCount + 1
      : res.pageCount;

  return {
    ...fallback,
    fitMode,
    pageCount: totalPages,
    fitsOnePage: totalPages === 1,
    tooSmall: true,
  };
}

/** Ekspor PDF (.pdf) dengan ukuran A4/F4, penyesuaian 1 halaman otomatis/standar, logo sekolah di kop, dan TTD */
export async function exportToPdf(data: ExportTablePayload): Promise<void> {
  const [{ jsPDF }, { default: autoTable }, fit] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    computePdfLayoutFitAsync(data),
  ]);
  const paper = data.paperSize || 'A4';
  const orientation = data.orientation || 'portrait';
  const format: 'a4' | [number, number] = paper === 'F4' ? [215, 330] : 'a4';

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const hasLogo = Boolean(data.logoDataUrl && isSafeImageDataUrl(data.logoDataUrl));

  if (hasLogo && data.logoDataUrl) {
    try {
      const logoTop = Math.max(6, fit.marginMm - 3);
      doc.addImage(
        data.logoDataUrl,
        detectImageFormat(data.logoDataUrl),
        fit.marginMm,
        logoTop,
        fit.logoMm,
        fit.logoMm
      );
    } catch {
      // Lanjutkan tanpa logo bila format tidak kompatibel
    }
  }

  const textCenterX = hasLogo ? (pageWidth + fit.marginMm) / 2 : pageWidth / 2;
  const schoolY = Math.max(10, fit.lineY1 - 13);
  const titleY = Math.max(14, fit.lineY1 - 7.5);
  const metaY = Math.max(17.5, fit.lineY1 - 3.2);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fit.kopSchoolPt);
  doc.text(data.schoolName || 'Sekolah', textCenterX, schoolY, { align: 'center' });

  doc.setFontSize(fit.kopTitlePt);
  doc.text(data.title, textCenterX, titleY, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fit.kopMetaPt);
  const metaLine = `Guru: ${data.teacherName || '-'}${
    data.teacherNip ? ` (NIP. ${data.teacherNip})` : ''
  }  ·  ${data.periodLabel}`;
  doc.text(metaLine, textCenterX, metaY, { align: 'center' });

  doc.setLineWidth(0.65);
  doc.line(fit.marginMm, fit.lineY1, pageWidth - fit.marginMm, fit.lineY1);
  doc.setLineWidth(0.2);
  doc.line(fit.marginMm, fit.lineY2, pageWidth - fit.marginMm, fit.lineY2);

  autoTable(doc, {
    startY: fit.headerStartY,
    head: [data.headers],
    body: data.rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: {
      fontSize: fit.fontSize,
      cellPadding: fit.cellPadding,
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
    },
    headStyles: {
      fontSize: fit.headFontSize,
      fillColor: [2, 132, 199],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: {
      left: fit.marginMm,
      right: fit.marginMm,
      top: fit.marginMm,
      bottom: fit.marginMm,
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ||
    fit.headerStartY + 12;
  let sigY = lastY + fit.sigGapMm;
  if (sigY + fit.sigBlockHeightMm > pageHeight - fit.marginMm) {
    doc.addPage();
    sigY = fit.marginMm + 6;
  }

  const leftX = fit.marginMm + 6;
  const rightX = pageWidth - fit.marginMm - 64;

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(fit.sigFontPt);
  doc.setFont('helvetica', 'normal');
  doc.text('Mengetahui,', leftX, sigY);
  doc.text('Kepala Sekolah', leftX, sigY + 4);
  doc.text('Guru,', rightX, sigY + 4);

  doc.setFont('helvetica', 'bold');
  doc.text(data.principalName || '____________________', leftX, sigY + fit.sigLineOffsetMm);
  doc.text(data.teacherName || '____________________', rightX, sigY + fit.sigLineOffsetMm);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(Math.max(6, fit.sigFontPt - 0.5));
  doc.text(`NIP. ${data.principalNip || '-'}`, leftX, sigY + fit.sigLineOffsetMm + 4);
  doc.text(`NIP. ${data.teacherNip || '-'}`, rightX, sigY + fit.sigLineOffsetMm + 4);

  doc.save(`${data.filenameBase}.pdf`);
}

/** Ekspor Word (.docx) dengan kop sekolah berlogo, penyesuaian ukuran 1 halaman/standar, dan tanda tangan KS & Guru */
export async function exportToWord(data: ExportTablePayload): Promise<void> {
  const [
    {
      AlignmentType,
      BorderStyle,
      Document,
      HeadingLevel,
      ImageRun,
      Packer,
      Paragraph,
      Table,
      TableCell,
      TableRow,
      TextRun,
      WidthType,
    },
    fit,
  ] = await Promise.all([import('docx'), computePdfLayoutFitAsync(data)]);

  const isLandscape = data.orientation === 'landscape';
  const paper = data.paperSize || 'A4';
  const wTwips = paper === 'F4' ? Math.round(215 * 56.69) : Math.round(210 * 56.69);
  const hTwips = paper === 'F4' ? Math.round(330 * 56.69) : Math.round(297 * 56.69);

  const isOnePage = fit.fitMode === 'one-page';
  const pageMarginTwips = isOnePage ? Math.max(360, Math.round(fit.marginMm * 52)) : 720;
  const halfPt = isOnePage ? Math.max(10, Math.round(fit.fontSize * 2)) : 18;
  const kopSchoolHalfPt = isOnePage ? Math.max(18, Math.round(fit.kopSchoolPt * 2)) : 28;
  const kopTitleHalfPt = isOnePage ? Math.max(16, Math.round(fit.kopTitlePt * 2)) : 22;
  const kopMetaHalfPt = isOnePage ? Math.max(13, Math.round(fit.kopMetaPt * 2)) : 18;
  const sigHalfPt = isOnePage ? Math.max(13, Math.round(fit.sigFontPt * 2)) : 18;
  const logoPx = isOnePage ? Math.max(34, Math.round(fit.logoMm * 3.1)) : 56;
  const cellPadYTwips = isOnePage ? Math.max(20, Math.round(fit.cellPadding * 38)) : 70;
  const cellPadXTwips = isOnePage ? Math.max(40, Math.round(fit.cellPadding * 52)) : 95;
  const sigBeforeTwips = isOnePage ? Math.max(300, Math.round(fit.sigLineOffsetMm * 24)) : 700;

  const cellBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: 'CBD5E1',
  };
  const borders = {
    top: cellBorder,
    bottom: cellBorder,
    left: cellBorder,
    right: cellBorder,
  };
  const noBorder = {
    style: BorderStyle.NONE,
    size: 0,
    color: 'FFFFFF',
  };
  const noBorders = {
    top: noBorder,
    bottom: noBorder,
    left: noBorder,
    right: noBorder,
  };

  const logoBytes =
    data.logoDataUrl && isSafeImageDataUrl(data.logoDataUrl)
      ? dataUrlToUint8Array(data.logoDataUrl)
      : null;

  const letterheadTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
      bottom: { style: BorderStyle.DOUBLE, size: 12, color: '0F172A' },
    },
    rows: [
      new TableRow({
        children: [
          ...(logoBytes
            ? [
                new TableCell({
                  width: { size: 14, type: WidthType.PERCENTAGE },
                  borders: noBorders,
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        new ImageRun({
                          data: logoBytes,
                          transformation: { width: logoPx, height: logoPx },
                          type: detectDocxImageType(data.logoDataUrl || ''),
                        }),
                      ],
                    }),
                  ],
                }),
              ]
            : []),
          new TableCell({
            width: { size: logoBytes ? 86 : 100, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                heading: HeadingLevel.HEADING_2,
                spacing: { before: 0, after: isOnePage ? 20 : 40 },
                children: [
                  new TextRun({ text: data.schoolName || 'Sekolah', bold: true, size: kopSchoolHalfPt }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: isOnePage ? 20 : 40 },
                children: [new TextRun({ text: data.title, bold: true, size: kopTitleHalfPt })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: isOnePage ? 60 : 120 },
                children: [
                  new TextRun({
                    text: `Guru: ${data.teacherName || '-'}${
                      data.teacherNip ? ` (NIP. ${data.teacherNip})` : ''
                    } · ${data.periodLabel}`,
                    size: kopMetaHalfPt,
                    color: '475569',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const headerRow = new TableRow({
    tableHeader: true,
    children: data.headers.map(
      (h) =>
        new TableCell({
          borders,
          shading: { fill: '0284C7' },
          children: [
            new Paragraph({
              spacing: { before: 0, after: 0 },
              children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size: halfPt })],
            }),
          ],
        })
    ),
  });

  const bodyRows = data.rows.map(
    (r) =>
      new TableRow({
        children: r.map(
          (val) =>
            new TableCell({
              borders,
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [new TextRun({ text: String(val ?? ''), size: halfPt })],
                }),
              ],
            })
        ),
      })
  );

  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: noBorder,
      bottom: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [new TextRun({ text: 'Mengetahui,', size: sigHalfPt })],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [new TextRun({ text: 'Kepala Sekolah', size: sigHalfPt })],
              }),
              new Paragraph({
                spacing: { before: sigBeforeTwips, after: 0 },
                children: [
                  new TextRun({
                    text: data.principalName || '____________________',
                    bold: true,
                    size: sigHalfPt,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `NIP. ${data.principalNip || '-'}`,
                    size: Math.max(12, sigHalfPt - 1),
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [new TextRun({ text: ' ', size: sigHalfPt })],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [new TextRun({ text: 'Guru,', size: sigHalfPt })],
              }),
              new Paragraph({
                spacing: { before: sigBeforeTwips, after: 0 },
                children: [
                  new TextRun({
                    text: data.teacherName || '____________________',
                    bold: true,
                    size: sigHalfPt,
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children: [
                  new TextRun({
                    text: `NIP. ${data.teacherNip || '-'}`,
                    size: Math.max(12, sigHalfPt - 1),
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: isLandscape ? hTwips : wTwips,
              height: isLandscape ? wTwips : hTwips,
              orientation: isLandscape ? 'landscape' : 'portrait',
            },
            margin: {
              top: pageMarginTwips,
              right: pageMarginTwips,
              bottom: pageMarginTwips,
              left: pageMarginTwips,
            },
          },
        },
        children: [
          letterheadTable,
          new Paragraph({ spacing: { before: isOnePage ? 80 : 160, after: 0 }, children: [] }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            margins: {
              marginUnitType: WidthType.DXA,
              top: cellPadYTwips,
              bottom: cellPadYTwips,
              left: cellPadXTwips,
              right: cellPadXTwips,
            },
            rows: [headerRow, ...bodyRows],
          }),
          new Paragraph({ spacing: { before: isOnePage ? 120 : 320, after: 0 }, children: [] }),
          signatureTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `${data.filenameBase}.docx`);
}

export interface DenahVisualPdfPayload {
  kelasName: string;
  schoolName: string;
  teacherName: string;
  teacherNip?: string;
  principalName?: string;
  principalNip?: string;
  logoDataUrl?: string;
  periodLabel: string;
  rows: number;
  cols: number;
  seats: Record<string, string>;
  filenameBase: string;
}

/** Ekspor PDF visual denah tempat duduk kelas (1 halaman A4 landscape) */
export async function exportDenahVisualPdf(data: DenahVisualPdfPayload): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const hasLogo = Boolean(data.logoDataUrl && isSafeImageDataUrl(data.logoDataUrl));

  if (hasLogo && data.logoDataUrl) {
    try {
      doc.addImage(data.logoDataUrl, detectImageFormat(data.logoDataUrl), marginX, 10, 17, 17);
    } catch {
      // Lanjutkan tanpa logo bila format tidak didukung
    }
  }

  const centerX = hasLogo ? (pageWidth + marginX) / 2 : pageWidth / 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(data.schoolName || 'Sekolah', centerX, 15, { align: 'center' });

  doc.setFontSize(11);
  doc.text(`DENAH TEMPAT DUDUK KELAS ${data.kelasName.toUpperCase()}`, centerX, 21, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(data.periodLabel, centerX, 26, { align: 'center' });

  doc.setLineWidth(0.7);
  doc.line(marginX, 29.5, pageWidth - marginX, 29.5);
  doc.setLineWidth(0.2);
  doc.line(marginX, 30.5, pageWidth - marginX, 30.5);

  const boardW = 92;
  const boardH = 9.5;
  const boardX = (pageWidth - boardW) / 2;
  const boardY = 35;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.roundedRect(boardX, boardY, boardW, boardH, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('MEJA GURU / PAPAN TULIS', pageWidth / 2, boardY + 6, { align: 'center' });

  const gridTop = 50;
  const sigAreaH = 34;
  const gridBottom = pageHeight - sigAreaH - 6;
  const availW = pageWidth - marginX * 2;
  const availH = Math.max(40, gridBottom - gridTop);
  const gapX = 3.5;
  const gapY = 3.5;

  const cols = Math.max(1, data.cols);
  const rows = Math.max(1, data.rows);
  const cellW = (availW - gapX * (cols - 1)) / cols;
  const cellH = Math.min(26, (availH - gapY * (rows - 1)) / rows);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = marginX + c * (cellW + gapX);
      const y = gridTop + r * (cellH + gapY);
      const occupant = (data.seats[`${r}-${c}`] || '').trim();

      if (occupant) {
        doc.setFillColor(240, 249, 255);
        doc.setDrawColor(2, 132, 199);
        doc.setLineWidth(0.35);
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.25);
      }
      doc.roundedRect(x, y, cellW, cellH, 1.8, 1.8, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`B${r + 1}·K${c + 1}`, x + 2, y + 3.8);

      const fontSize = cols >= 7 ? 7 : cols >= 6 ? 7.8 : 8.5;
      doc.setFont('helvetica', occupant ? 'bold' : 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(occupant ? 15 : 148, occupant ? 23 : 163, occupant ? 42 : 184);

      const labelText = occupant || '(kosong)';
      const lines = doc.splitTextToSize(labelText, cellW - 4).slice(0, 2);
      const textStartY = y + Math.max(8, cellH / 2 + (lines.length === 1 ? 1.5 : -0.5));
      doc.text(lines, x + cellW / 2, textStartY, { align: 'center' });
    }
  }

  doc.setTextColor(15, 23, 42);
  const sigY = pageHeight - 30;
  const leftX = 22;
  const rightX = pageWidth - 78;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Mengetahui,', leftX, sigY);
  doc.text('Kepala Sekolah', leftX, sigY + 4.5);
  doc.text('Wali Kelas,', rightX, sigY + 4.5);

  doc.setFont('helvetica', 'bold');
  doc.text(data.principalName || '____________________', leftX, sigY + 20);
  doc.text(data.teacherName || '____________________', rightX, sigY + 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NIP. ${data.principalNip || '-'}`, leftX, sigY + 24.5);
  doc.text(`NIP. ${data.teacherNip || '-'}`, rightX, sigY + 24.5);

  doc.save(`${data.filenameBase}.pdf`);
}

export interface MonthlyBundlePayload {
  schoolName: string;
  teacherName: string;
  teacherNip?: string;
  principalName?: string;
  principalNip?: string;
  periodLabel: string;
  kelasName: string;
  semester: 'Ganjil' | 'Genap';
  tahunAjaran: string;
  filenameBase: string;
  summaryStats: {
    totalStudents: number;
    absensiCount: number;
    jurnalCount: number;
    nilaiCount: number;
  };
  absensi: { headers: string[]; rows: (string | number)[][] };
  jurnal: { headers: string[]; rows: (string | number)[][] };
  nilai: { headers: string[]; rows: (string | number)[][] };
}

/** Ekspor bundel Excel 4 sheet (Ringkasan, Absensi, Jurnal Mengajar, Daftar Nilai) dalam satu klik */
export async function exportMonthlyBundleExcel(data: MonthlyBundlePayload): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const sanitizeCell = (cell: string | number) =>
    typeof cell === 'number' ? cell : neutralizeFormula(String(cell ?? ''));

  const buildSheet = (title: string, headers: string[], rows: (string | number)[][]) => {
    const teacherNipLine = data.teacherNip ? ` (NIP. ${neutralizeFormula(data.teacherNip)})` : '';
    const principalLine = data.principalName
      ? `Kepala Sekolah: ${neutralizeFormula(data.principalName)}${
          data.principalNip ? ` (NIP. ${neutralizeFormula(data.principalNip)})` : ''
        }`
      : '';
    const aoa: (string | number)[][] = [
      [neutralizeFormula(data.schoolName || 'Sekolah')],
      [neutralizeFormula(title)],
      [
        `Guru: ${neutralizeFormula(data.teacherName || '-')}${teacherNipLine} | Periode: ${neutralizeFormula(data.periodLabel)}`,
      ],
      ...(principalLine ? [[principalLine]] : []),
      [],
      headers.map((h) => neutralizeFormula(h)),
      ...rows.map((r) => r.map(sanitizeCell)),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = headers.map((h, ci) => {
      let maxLen = h.length;
      for (const r of rows) {
        const len = String(r[ci] ?? '').length;
        if (len > maxLen) maxLen = len;
      }
      return { wch: Math.min(Math.max(maxLen + 3, 12), 42) };
    });
    return ws;
  };

  const summaryAoa: (string | number)[][] = [
    [neutralizeFormula(data.schoolName || 'Sekolah')],
    ['BUNDEL LAPORAN ADMINISTRASI GURU'],
    [`Kelas: ${neutralizeFormula(data.kelasName)} | Semester ${data.semester} · TA ${neutralizeFormula(data.tahunAjaran)}`],
    [`Periode Absensi & Jurnal: ${neutralizeFormula(data.periodLabel)}`],
    [],
    ['Keterangan', 'Nilai / Jumlah'],
    ['Nama Guru', neutralizeFormula(data.teacherName || '-')],
    ['NIP Guru', neutralizeFormula(data.teacherNip || '-')],
    ['Kepala Sekolah', neutralizeFormula(data.principalName || '-')],
    ['NIP Kepala Sekolah', neutralizeFormula(data.principalNip || '-')],
    ['Jumlah Siswa Aktif', data.summaryStats.totalStudents],
    ['Catatan Absensi (Periode)', data.summaryStats.absensiCount],
    ['Entri Jurnal Mengajar (Periode)', data.summaryStats.jurnalCount],
    ['Entri Nilai (Semester)', data.summaryStats.nilaiCount],
  ];
  const summaryWs = XLSX.utils.aoa_to_sheet(summaryAoa);
  summaryWs['!cols'] = [{ wch: 30 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(wb, summaryWs, 'Ringkasan');

  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(`Rekap Absensi - ${data.kelasName}`, data.absensi.headers, data.absensi.rows),
    'Absensi'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(`Jurnal Mengajar - ${data.kelasName}`, data.jurnal.headers, data.jurnal.rows),
    'Jurnal Mengajar'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSheet(`Daftar Nilai - ${data.kelasName}`, data.nilai.headers, data.nilai.rows),
    'Daftar Nilai'
  );

  XLSX.writeFile(wb, `${data.filenameBase}.xlsx`);
}

