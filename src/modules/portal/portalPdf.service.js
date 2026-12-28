import PDFDocument from 'pdfkit';
import { resolveCostDistribution, sortOfficialPayslipItems } from './portalPayslipOrder.utils.js';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function formatMoney(value) {
  const num = Number(value || 0);
  return (Number.isFinite(num) ? num : 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateIsoShort(value) {
  if (!value) return '-';
  const s = typeof value === 'string' ? value : new Date(value).toISOString();
  return s.includes('T') ? s.split('T')[0] : s;
}

function formatDateAr(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

function formatDateTimeAr(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(d);
}

function formatCuit(raw) {
  const clean = String(raw || '').replace(/\D/g, '');
  if (clean.length !== 11) return String(raw || '—');
  return `${clean.slice(0, 2)}-${clean.slice(2, 10)}-${clean.slice(10)}`;
}

function renderPdfBuffer(buildFn) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 28,
      info: { Creator: 'Nómina Activa — Recibo Oficial de Haberes' },
    });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    try {
      buildFn(doc);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Dibuja un gráfico de torta vectorial idéntico al SVG del módulo de Haberes.
 */
function drawCostPieChart(doc, cx, cy, radius, slices) {
  const active = slices.filter((s) => Number(s.percentage) > 0);
  if (active.length === 0) {
    doc.save();
    doc.circle(cx, cy, radius).fillAndStroke('#f1f5f9', '#cbd5e1');
    doc.restore();
    return;
  }

  let currentAngle = -Math.PI / 2;
  for (const slice of active) {
    const pct = Math.min(100, Math.max(0, Number(slice.percentage)));
    if (pct >= 99.9) {
      doc.save();
      doc.circle(cx, cy, radius).fillAndStroke(slice.color, '#ffffff');
      doc.restore();
      return;
    }
    const sweep = (pct / 100) * Math.PI * 2;
    const endAngle = currentAngle + sweep;
    const steps = Math.max(8, Math.ceil((sweep / (Math.PI * 2)) * 48));

    doc.save();
    doc.moveTo(cx, cy);
    for (let i = 0; i <= steps; i++) {
      const a = currentAngle + (sweep * i) / steps;
      doc.lineTo(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
    }
    doc.closePath();
    doc.fillAndStroke(slice.color, '#ffffff');
    doc.restore();

    currentAngle = endAngle;
  }
}

function drawHaberesBoxHeader(doc, x, y, width, leftTitle, rightTitle = '') {
  doc.save();
  doc.rect(x, y, width, 16).fill('#2b3a8c');
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.3).text(leftTitle, x + 7, y + 4.8, {
    width: width - 130,
    lineBreak: false,
  });
  if (rightTitle) {
    doc.text(rightTitle, x + width - 180, y + 4.8, {
      width: 173,
      align: 'right',
      lineBreak: false,
    });
  }
  doc.restore();
}

/**
 * Genera el PDF A4 oficial del recibo digital replicando 1:1 el diseño del módulo de Haberes
 * (6 bloques, colores #2b3a8c / #2e7d32, subtotales, Contribuciones + torta 100% y Firmas SHA-256).
 */
export async function generatePortalPayslipPdf(snapshot, publication) {
  return renderPdfBuffer((doc) => {
    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;
    const emp = snapshot.employer || {};
    const worker = snapshot.employee || {};
    const period = snapshot.period || {};
    const totals = snapshot.totals || {};
    const contrib = snapshot.employerContributions || {};
    const dist = resolveCostDistribution(snapshot);
    const items = sortOfficialPayslipItems(snapshot.items);

    const monthIdx = Math.max(0, Math.min(11, (Number(period.month) || 1) - 1));
    const periodLabel = `${MONTH_NAMES[monthIdx]} ${period.year || ''}`.trim();

    let y = 26;

    // -----------------------------------------------------------------------
    // BLOQUE 1: ENCABEZADO OFICIAL LEY 27.802 & DECRETO 407/2026
    // -----------------------------------------------------------------------
    const b1Height = 104;
    doc.save();
    doc.roundedRect(left, y, width, b1Height, 3).lineWidth(1).stroke('#2b3a8c');
    drawHaberesBoxHeader(
      doc,
      left,
      y,
      width,
      'RECIBO OFICIAL DE HABERES (LEY N° 20.744, LEY N° 27.802 Y DECRETO N° 407/2026)',
      'ORIGINAL / COPIA'
    );

    // Fila superior (Empleador | Período)
    const b1TopY = y + 22;
    const colSplitX = left + Math.round(width * 0.58);
    doc.fillColor('#2b3a8c').font('Helvetica-Bold').fontSize(10.5).text(emp.legalName || 'EMPLEADOR', left + 8, b1TopY, {
      width: colSplitX - left - 16,
      lineBreak: false,
    });
    doc.fillColor('#0f172a').fontSize(7.6);
    doc.font('Helvetica-Bold').text('CUIT: ', left + 8, b1TopY + 14, { continued: true })
      .font('Helvetica').text(`${formatCuit(emp.cuit)}  •  `, { continued: true })
      .font('Helvetica-Bold').text('Cond. IVA: ', { continued: true })
      .font('Helvetica').text(emp.taxCondition || 'Resp. Inscripto');
    const addrText = emp.address || 'Domicilio Legal Registrado';
    doc.font('Helvetica-Bold').text('Domicilio: ', left + 8, b1TopY + 25, { continued: true })
      .font('Helvetica').text(addrText, { width: colSplitX - left - 18, ellipsis: true, lineBreak: false });
    doc.font('Helvetica-Bold').text('ART: ', left + 8, b1TopY + 36, { continued: true })
      .font('Helvetica').text(emp.artName || 'Prevención ART', { width: colSplitX - left - 18, lineBreak: false });

    doc.moveTo(colSplitX, b1TopY - 2).lineTo(colSplitX, b1TopY + 46).lineWidth(0.75).stroke('#cbd5e1');

    const rX = colSplitX + 10;
    const rW = left + width - rX - 8;
    doc.font('Helvetica-Bold').text('Período Liquidado: ', rX, b1TopY + 1, { continued: true })
      .font('Helvetica').text(periodLabel, { width: rW, lineBreak: false });
    doc.font('Helvetica-Bold').text('Tipo Liquidación: ', rX, b1TopY + 12.5, { continued: true })
      .font('Helvetica').text(period.settlementName || 'Mensual Ordinario', { width: rW, lineBreak: false });
    doc.font('Helvetica-Bold').text('Fecha de Pago: ', rX, b1TopY + 24, { continued: true })
      .font('Helvetica').text(period.paymentDate ? formatDateIsoShort(period.paymentDate) : 'Al cobro', { width: rW, lineBreak: false });
    doc.font('Helvetica-Bold').text('Banco / Cuenta: ', rX, b1TopY + 35.5, { continued: true })
      .font('Helvetica').text(totals.bankName || 'Acreditación Bancaria', { width: rW, lineBreak: false });

    // Divisor horizontal y datos del trabajador
    const divY = y + 70;
    doc.moveTo(left + 8, divY).lineTo(left + width - 8, divY).lineWidth(0.75).stroke('#cbd5e1');
    const wY1 = divY + 6;
    const wY2 = divY + 19;
    const wCol2 = left + Math.round(width * 0.25);
    const wCol3 = left + Math.round(width * 0.67);

    doc.fillColor('#0f172a').fontSize(7.6);
    doc.font('Helvetica-Bold').text('Legajo: ', left + 8, wY1, { continued: true }).font('Helvetica').text(worker.fileNumber || '-');
    doc.font('Helvetica-Bold').text('Trabajador: ', wCol2, wY1, { continued: true }).font('Helvetica').text(worker.fullName || '-', { width: wCol3 - wCol2 - 6, lineBreak: false });
    doc.font('Helvetica-Bold').text('CUIL: ', wCol3, wY1, { continued: true }).font('Helvetica').text(formatCuit(worker.cuil));

    doc.font('Helvetica-Bold').text('Ingreso: ', left + 8, wY2, { continued: true }).font('Helvetica').text(formatDateIsoShort(worker.hireDate));
    const catStr = worker.category ? ` — ${worker.category}` : '';
    doc.font('Helvetica-Bold').text('Puesto / Categoría: ', wCol2, wY2, { continued: true })
      .font('Helvetica').text(`${worker.jobPosition || '-'}${catStr}`, { width: wCol3 - wCol2 - 6, lineBreak: false });
    doc.font('Helvetica-Bold').text('CBU: ', wCol3, wY2, { continued: true })
      .font('Helvetica').fontSize(6.9).text(totals.cbu && String(totals.cbu).trim() ? String(totals.cbu) : 'Sin CBU informado');
    doc.restore();

    y += b1Height + 7;

    // -----------------------------------------------------------------------
    // BLOQUE 2: DETALLE DE HABERES Y DEDUCCIONES (ORDEN CRECIENTE CANÓNICO)
    // -----------------------------------------------------------------------
    const colCodeW = 46;
    const colUnitsW = 40;
    const colRemW = 84;
    const colNonRemW = 88;
    const colDedW = 88;
    const colNameW = width - (colCodeW + colUnitsW + colRemW + colNonRemW + colDedW);
    const xCode = left;
    const xName = xCode + colCodeW;
    const xUnits = xName + colNameW;
    const xRem = xUnits + colUnitsW;
    const xNonRem = xRem + colRemW;
    const xDed = xNonRem + colNonRemW;

    const rowH = 15;
    const minBodyRows = 12;
    const drawItemsTableHeader = (topY) => {
      drawHaberesBoxHeader(
        doc,
        left,
        topY,
        width,
        'DETALLE DE HABERES Y DEDUCCIONES',
        `DÍAS TRABAJADOS (REG 02): ${totals.workedDays !== undefined && totals.workedDays !== null ? totals.workedDays : 30}`
      );
      const thY = topY + 16;
      doc.save();
      doc.rect(left, thY, width, 16).fill('#f1f3f9');
      doc.moveTo(left, thY + 16).lineTo(left + width, thY + 16).lineWidth(1.2).stroke('#2b3a8c');
      doc.fillColor('#2b3a8c').font('Helvetica-Bold').fontSize(7.1);
      doc.text('CÓD.', xCode + 4, thY + 5, { width: colCodeW - 6, align: 'center', lineBreak: false });
      doc.text('CONCEPTO', xName + 4, thY + 5, { width: colNameW - 8, lineBreak: false });
      doc.text('UNID.', xUnits, thY + 5, { width: colUnitsW, align: 'center', lineBreak: false });
      doc.text('REMUNERATIVOS', xRem, thY + 5, { width: colRemW - 4, align: 'right', lineBreak: false });
      doc.text('NO REMUNERATIVOS', xNonRem, thY + 5, { width: colNonRemW - 4, align: 'right', lineBreak: false });
      doc.text('RETENCIONES', xDed, thY + 5, { width: colDedW - 8, align: 'right', lineBreak: false });
      doc.restore();
      return thY + 17;
    };

    const tableTopY = y;
    const rowsCount = Math.max(items.length, minBodyRows);
    const maxItemsFirstPage = 24;
    const isMultiPage = items.length > maxItemsFirstPage;

    if (!isMultiPage) {
      const boxH = 33 + rowsCount * rowH + 4;
      doc.save();
      doc.roundedRect(left, tableTopY, width, boxH, 3).lineWidth(1).stroke('#2b3a8c');
      doc.restore();
      let ry = drawItemsTableHeader(tableTopY);

      doc.font('Helvetica').fontSize(7.8).fillColor('#0f172a');
      items.forEach((it, idx) => {
        const isRem = it.type === 'REMUNERATIVE';
        const isNonRem = it.type === 'NON_REMUNERATIVE';
        const isDed = it.type === 'DEDUCTION';
        const unitsVal = it.units !== null && it.units !== undefined && Number(it.units) !== 0 ? String(Number(it.units)) : '-';

        doc.font('Courier').fontSize(7.4).fillColor('#334155').text(it.conceptCode || '', xCode + 4, ry + 3.5, {
          width: colCodeW - 6,
          align: 'center',
          lineBreak: false,
        });
        doc.font('Helvetica').fontSize(7.8).fillColor('#0f172a').text(it.conceptName || '', xName + 4, ry + 3.5, {
          width: colNameW - 8,
          ellipsis: true,
          lineBreak: false,
        });
        doc.font('Courier').fontSize(7.4).fillColor('#334155').text(unitsVal, xUnits, ry + 3.5, {
          width: colUnitsW,
          align: 'center',
          lineBreak: false,
        });
        if (isRem) {
          doc.text(`$ ${formatMoney(it.amount)}`, xRem, ry + 3.5, { width: colRemW - 4, align: 'right', lineBreak: false });
        }
        if (isNonRem) {
          doc.text(`$ ${formatMoney(it.amount)}`, xNonRem, ry + 3.5, { width: colNonRemW - 4, align: 'right', lineBreak: false });
        }
        if (isDed) {
          doc.text(`$ ${formatMoney(it.amount)}`, xDed, ry + 3.5, { width: colDedW - 8, align: 'right', lineBreak: false });
        }
        if (idx < items.length - 1 || idx < rowsCount - 1) {
          doc.save();
          doc.moveTo(left + 1, ry + rowH).lineTo(left + width - 1, ry + rowH).lineWidth(0.5).stroke('#e9ecef');
          doc.restore();
        }
        ry += rowH;
      });
      y = tableTopY + boxH + 7;
    } else {
      let ry = drawItemsTableHeader(tableTopY);
      items.forEach((it) => {
        if (ry > doc.page.height - 80) {
          doc.addPage();
          ry = drawItemsTableHeader(28);
        }
        const isRem = it.type === 'REMUNERATIVE';
        const isNonRem = it.type === 'NON_REMUNERATIVE';
        const isDed = it.type === 'DEDUCTION';
        const unitsVal = it.units !== null && it.units !== undefined && Number(it.units) !== 0 ? String(Number(it.units)) : '-';
        doc.font('Courier').fontSize(7.4).fillColor('#334155').text(it.conceptCode || '', xCode + 4, ry + 3.5, { width: colCodeW - 6, align: 'center', lineBreak: false });
        doc.font('Helvetica').fontSize(7.8).fillColor('#0f172a').text(it.conceptName || '', xName + 4, ry + 3.5, { width: colNameW - 8, ellipsis: true, lineBreak: false });
        doc.font('Courier').fontSize(7.4).fillColor('#334155').text(unitsVal, xUnits, ry + 3.5, { width: colUnitsW, align: 'center', lineBreak: false });
        if (isRem) doc.text(`$ ${formatMoney(it.amount)}`, xRem, ry + 3.5, { width: colRemW - 4, align: 'right', lineBreak: false });
        if (isNonRem) doc.text(`$ ${formatMoney(it.amount)}`, xNonRem, ry + 3.5, { width: colNonRemW - 4, align: 'right', lineBreak: false });
        if (isDed) doc.text(`$ ${formatMoney(it.amount)}`, xDed, ry + 3.5, { width: colDedW - 8, align: 'right', lineBreak: false });
        doc.save();
        doc.moveTo(left, ry + rowH).lineTo(left + width, ry + rowH).lineWidth(0.5).stroke('#e9ecef');
        doc.restore();
        ry += rowH;
      });
      y = ry + 10;
      if (y > doc.page.height - 290) {
        doc.addPage();
        y = 30;
      }
    }

    // -----------------------------------------------------------------------
    // BLOQUE 3: 3 TARJETAS SUBTOTALES + CAJA VERDE SUELDO NETO A COBRAR
    // -----------------------------------------------------------------------
    const cardGap = 6;
    const cardW = (width - cardGap * 2) / 3;
    const subCards = [
      { label: 'TOTAL REMUNERATIVO', value: `$${formatMoney(totals.remunerativeSalary)}`, color: '#0f172a' },
      { label: 'TOTAL NO REMUNERATIVO', value: `$${formatMoney(totals.nonRemunerative)}`, color: '#0f172a' },
      { label: 'TOTAL RETENCIONES', value: `-$${formatMoney(totals.totalDeductions)}`, color: '#d63939' },
    ];
    subCards.forEach((sc, idx) => {
      const cx = left + idx * (cardW + cardGap);
      doc.save();
      doc.roundedRect(cx, y, cardW, 34, 3).lineWidth(1).stroke('#2b3a8c');
      doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6.8).text(sc.label, cx + 4, y + 6, { width: cardW - 8, align: 'center', lineBreak: false });
      doc.fillColor(sc.color).font('Courier-Bold').fontSize(10.5).text(sc.value, cx + 4, y + 17, { width: cardW - 8, align: 'center', lineBreak: false });
      doc.restore();
    });
    y += 40;

    // Caja verde Neto a Cobrar (idéntica a .payslip-net-box)
    doc.save();
    doc.roundedRect(left, y, width, 40, 5).lineWidth(1.8).fillAndStroke('#e8f5e9', '#2e7d32');
    doc.fillColor('#1b5e20').font('Helvetica-Bold').fontSize(7.8).text('SUELDO NETO A COBRAR (EN PESOS)', left + 10, y + 7, { width: width - 190, lineBreak: false });
    doc.fillColor('#2e7d32').font('Helvetica-Oblique').fontSize(7.4).text(`SON: ${totals.netSalaryWords || '—'}`, left + 10, y + 19, {
      width: width - 190,
    });
    doc.fillColor('#1b5e20').font('Courier-Bold').fontSize(15.5).text(`$${formatMoney(totals.netSalary)}`, left + width - 180, y + 12, {
      width: 170,
      align: 'right',
      lineBreak: false,
    });
    doc.restore();
    y += 48;

    // -----------------------------------------------------------------------
    // BLOQUE 4 y 5: CONTRIBUCIONES PATRONALES Y GRÁFICO DE TORTA = 100%
    // -----------------------------------------------------------------------
    const b4Height = 104;
    doc.save();
    doc.roundedRect(left, y, width, b4Height, 3).lineWidth(1).stroke('#2b3a8c');
    drawHaberesBoxHeader(
      doc,
      left,
      y,
      width,
      'CONTRIBUCIONES PATRONALES Y DISTRIBUCIÓN DEL COSTO LABORAL TOTAL (100%)',
      'LEY N° 27.802 • DECRETO N° 407/2026'
    );

    const cStartY = y + 23;
    const cSplitX = left + Math.round(width * 0.58);
    const cColW = (cSplitX - left - 18) / 2;
    const cLeftX = left + 8;
    const cRightX = cLeftX + cColW + 6;
    const artScvo = Number(contrib.artContrib || 0) + Number(contrib.scvoContrib || 0);

    doc.fillColor('#0f172a').fontSize(7.4);
    const contribPairs = [
      ['SIPA Jubilación:', contrib.sipaContrib, 'INSSJyP (PAMI):', contrib.inssjypContrib],
      ['Obra Social Patronal:', contrib.osContrib, 'FNE / Empleo:', contrib.fneContrib],
      ['Asig. Familiares:', contrib.aaffContrib, 'ART / SCVO:', artScvo],
    ];
    contribPairs.forEach(([l1, v1, l2, v2], i) => {
      const py = cStartY + i * 14;
      doc.font('Helvetica-Bold').text(`${l1} `, cLeftX, py, { continued: true }).font('Helvetica').text(`$${formatMoney(v1)}`);
      doc.font('Helvetica-Bold').text(`${l2} `, cRightX, py, { continued: true }).font('Helvetica').text(`$${formatMoney(v2)}`);
    });

    const ctLineY = cStartY + 46;
    doc.moveTo(left + 8, ctLineY).lineTo(cSplitX - 8, ctLineY).lineWidth(0.7).stroke('#cbd5e1');
    doc.fontSize(7.7).fillColor('#0f172a')
      .font('Helvetica-Bold').text('Total Contribuciones: ', left + 8, ctLineY + 7, { continued: true })
      .font('Helvetica').text(`$${formatMoney(contrib.totalEmployerContrib)}`);
    doc.fontSize(7.8).fillColor('#2b3a8c')
      .font('Helvetica-Bold').text(`COSTO LABORAL TOTAL: $${formatMoney(contrib.totalLaborCost)}`, left + 8, ctLineY + 20);

    // Separador y gráfico de torta vectorial
    doc.moveTo(cSplitX, cStartY - 3).lineTo(cSplitX, y + b4Height - 8).lineWidth(0.75).stroke('#cbd5e1');
    const pieSlices = [
      { percentage: dist.pctNetSalary, color: '#2fb344', label: 'Neto de Bolsillo' },
      { percentage: dist.pctEmployeeDeductions, color: '#f59f00', label: 'Retenciones' },
      { percentage: dist.pctSocialSecurityContrib, color: '#4263eb', label: 'Seguridad Social' },
      { percentage: dist.pctHealthContrib, color: '#206bc4', label: 'Obra Social' },
      { percentage: dist.pctArtAndInsurance, color: '#d63939', label: 'ART / Seguros' },
    ];
    drawCostPieChart(doc, cSplitX + 44, y + 60, 31, pieSlices);

    const legX = cSplitX + 86;
    pieSlices.forEach((sl, idx) => {
      const ly = y + 32 + idx * 12;
      doc.rect(legX, ly + 1.5, 6.5, 6.5).fill(sl.color);
      doc.fillColor('#0f172a').fontSize(6.9)
        .font('Helvetica-Bold').text(`${sl.percentage}% `, legX + 10, ly, { continued: true })
        .font('Helvetica').text(sl.label, { lineBreak: false });
    });
    doc.restore();
    y += b4Height + 12;

    // -----------------------------------------------------------------------
    // BLOQUE 6: FIRMAS LADO A LADO + CONSTANCIA ELECTRÓNICA & HASH SHA-256
    // -----------------------------------------------------------------------
    const sigBoxW = (width - 18) / 2;
    const isSigned = Boolean(publication?.signedAt);
    const sigRightX = left + sigBoxW + 18;

    // Firma del Empleador (izquierda)
    const sigH = isSigned ? 68 : 54;
    doc.save();
    doc.moveTo(left, y + 30).lineTo(left + sigBoxW, y + 30).lineWidth(0.9).stroke('#334155');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.6).text('Firma del Empleador / Responsable Legal', left, y + 34, { width: sigBoxW, align: 'center' });
    doc.fillColor('#64748b').font('Helvetica').fontSize(6.8).text('Recibo Oficial emitido conforme Ley 20.744', left, y + 45, { width: sigBoxW, align: 'center' });

    // Firma Electrónica del Trabajador (derecha)
    const sigBg = isSigned ? (publication.signatureConformity ? '#ecfdf5' : '#fef3c7') : '#f8fafc';
    const sigBorder = isSigned ? (publication.signatureConformity ? '#2e7d32' : '#d97706') : '#94a3b8';
    const sigColor = isSigned ? (publication.signatureConformity ? '#1b5e20' : '#92400e') : '#334155';
    doc.roundedRect(sigRightX, y, sigBoxW, sigH, 4).lineWidth(0.9).fillAndStroke(sigBg, sigBorder);

    if (isSigned) {
      const label = publication.signatureConformity
        ? 'FIRMA ELECTRÓNICA — EN CONFORMIDAD'
        : 'FIRMA ELECTRÓNICA — EN DISCONFORMIDAD';
      doc.fillColor(sigColor).font('Helvetica-Bold').fontSize(7.3).text(label, sigRightX + 6, y + 7, { width: sigBoxW - 12, align: 'center' });
      doc.fillColor('#0f172a').font('Helvetica').fontSize(6.5).text(
        `Fecha/Hora (AR): ${formatDateTimeAr(publication.signedAt)}  |  Método: ${publication.signatureVerificationMethod || 'PASSWORD'}`,
        sigRightX + 6,
        y + 19,
        { width: sigBoxW - 12, align: 'center' }
      );
      doc.text(`IP: ${publication.signerIp || '—'}  |  CUIL: ${formatCuit(worker.cuil)}`, sigRightX + 6, y + 29, {
        width: sigBoxW - 12,
        align: 'center',
      });
      if (publication.employeeObservation) {
        doc.font('Helvetica-Bold').text('Obs.: ', sigRightX + 6, y + 40, { continued: true, width: sigBoxW - 12 })
          .font('Helvetica').text(String(publication.employeeObservation).slice(0, 120), { width: sigBoxW - 12 });
      }
    } else {
      doc.fillColor('#334155').font('Helvetica-Bold').fontSize(7.5).text('Firma del Trabajador / Conforme', sigRightX + 6, y + 14, { width: sigBoxW - 12, align: 'center' });
      doc.fillColor('#64748b').font('Helvetica').fontSize(6.7).text('Pendiente de firma electrónica en el Portal del Personal', sigRightX + 6, y + 27, { width: sigBoxW - 12, align: 'center' });
    }
    doc.restore();
    y += sigH + 8;

    // Pie de Integridad SHA-256 + Leyenda Legal Anti-Renuncia
    const docHash = publication?.documentHashSha256 || 'SEC-VALID-PAYROLL-HASH';
    const sigHashPart = isSigned && publication.signatureHashSha256 ? `  •  HASH FIRMA: ${publication.signatureHashSha256}` : '';
    doc.fillColor('#64748b').font('Courier').fontSize(6.2).text(
      `HASH DE INTEGRIDAD (SHA-256): ${docHash}${sigHashPart}`,
      left,
      y,
      { width, align: 'center' }
    );
    y += 11;
    doc.fillColor('#64748b').font('Helvetica').fontSize(6.3).text(
      snapshot.legalNotice ||
        'La firma electrónica acredita la entrega y recepción del recibo digital conforme Arts. 138 a 140 LCT (Ley N° 27.802 / Dec. N° 407/2026) y Res. MTEySS N° 346/2019, sin implicar renuncia a derechos laborales (Arts. 12 y 145 LCT). Conservar por 10 años (Art. 143 LCT).',
      left,
      y,
      { width, align: 'center' }
    );
  });
}

const DOC_TYPE_LABELS = {
  MEDICAL_CERTIFICATE: 'Certificado Médico (Art. 209/210 LCT)',
  FAMILY_CERTIFICATE: 'Constancia de Carga de Familia',
  ADDRESS_PROOF: 'Comprobante de Domicilio',
  BANK_CBU: 'Constancia de CBU / Cuenta Bancaria',
  SIRADIG_SUPPORT: 'Respaldo Impositivo / SiRADIG',
  UNION_AFFILIATION: 'Afiliación / Baja Sindical',
  JOB_REQUIRED_DOCUMENT: 'Documentación Requerida por Puesto',
  OTHER: 'Otra Documentación Laboral',
};

function drawReceiptSectionHeader(doc, title, fillColor = '#5b260b') {
  const y = doc.y;
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  doc.save();
  doc.rect(doc.page.margins.left, y, width, 18).fill(fillColor);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5).text(title, doc.page.margins.left + 8, y + 5, {
    width: width - 16,
  });
  doc.restore();
  doc.y = y + 22;
}

/**
 * Genera la Constancia Fehaciente de Recepción de Documentación en PDF A4.
 */
export async function generateDocumentReceiptPdf({ companyProfile, employee, submission, files }) {
  return renderPdfBuffer((doc) => {
    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;

    doc.save();
    doc.rect(left, 36, width, 54).fill('#2c1508');
    doc.fillColor('#fed7aa').font('Helvetica-Bold').fontSize(8).text('CONSTANCIA FEHACIENTE DE RECEPCIÓN DE DOCUMENTACIÓN', left + 12, 46);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(14).text(companyProfile?.legalName || 'EMPLEADOR', left + 12, 58, { width: width - 170 });
    doc.fillColor('#fed7aa').font('Helvetica-Bold').fontSize(10).text(submission.trackingCode, left + width - 165, 50, { width: 153, align: 'right' });
    doc.fillColor('#ffffff').font('Helvetica').fontSize(8).text(`CUIT: ${formatCuit(companyProfile?.cuit)}`, left + width - 165, 66, { width: 153, align: 'right' });
    doc.restore();
    doc.y = 104;

    drawReceiptSectionHeader(doc, 'DATOS DEL PRESENTANTE Y REGISTRO DE RECEPCIÓN');
    doc.fontSize(8.5).fillColor('#0f172a');
    doc.font('Helvetica-Bold').text('Colaborador: ', left, doc.y, { continued: true }).font('Helvetica').text(`${employee.lastName}, ${employee.firstName} (Leg. ${employee.fileNumber})`);
    doc.font('Helvetica-Bold').text('CUIL: ', left, doc.y + 3, { continued: true }).font('Helvetica').text(formatCuit(employee.cuil));
    doc.font('Helvetica-Bold').text('Tipo de Documentación: ', left, doc.y + 3, { continued: true }).font('Helvetica').text(DOC_TYPE_LABELS[submission.documentType] || submission.documentType);
    doc.font('Helvetica-Bold').text('Título / Asunto: ', left, doc.y + 3, { continued: true }).font('Helvetica').text(submission.title || '—');
    doc.font('Helvetica-Bold').text('Fecha y Hora de Recepción (AR): ', left, doc.y + 3, { continued: true }).font('Helvetica').text(formatDateTimeAr(submission.submittedAt));
    doc.font('Helvetica-Bold').text('IP Origen: ', left, doc.y + 3, { continued: true }).font('Helvetica').text(submission.submitterIp || '—');
    doc.font('Helvetica-Bold').text('Estado Actual: ', left, doc.y + 3, { continued: true }).font('Helvetica').text(submission.status);
    if (submission.notes) {
      doc.font('Helvetica-Bold').text('Observaciones declaradas: ', left, doc.y + 5, { continued: true }).font('Helvetica').text(submission.notes, { width });
    }

    const meta = submission.metadataJson || {};
    if (meta.absenceFrom || meta.absenceTo || meta.isPaperContingency) {
      doc.y += 8;
      drawReceiptSectionHeader(doc, 'DETALLE ADICIONAL (ART. 209 / 210 LCT)', '#334155');
      doc.fontSize(8).fillColor('#0f172a');
      doc.font('Helvetica-Bold').text('Período declarado de reposo/ausencia: ', left, doc.y, { continued: true })
        .font('Helvetica').text(`${formatDateAr(meta.absenceFrom)} al ${formatDateAr(meta.absenceTo)}`);
      doc.font('Helvetica-Bold').text('Contingencia papel (Res. MSAL 1959/2024): ', left, doc.y + 3, { continued: true })
        .font('Helvetica').text(meta.isPaperContingency ? 'Sí (declarado por falta de conectividad/sistema)' : 'No (certificado digital / electrónico)');
    }

    doc.y += 12;
    drawReceiptSectionHeader(doc, 'ARCHIVOS ADJUNTOS E INTEGRIDAD CRIPTOGRÁFICA (SHA-256)');
    doc.fontSize(7.5).fillColor('#0f172a');
    for (const f of files || []) {
      const fy = doc.y;
      const kb = (Number(f.sizeBytes || 0) / 1024).toFixed(1);
      doc.font('Helvetica-Bold').text(`${f.originalFileName}`, left + 4, fy, { width: 290 });
      doc.font('Helvetica').text(`${f.mimeType} — ${kb} KB`, left + 300, fy, { width: width - 304, align: 'right' });
      doc.font('Helvetica').fillColor('#475569').text(`SHA-256: ${f.fileHashSha256}`, left + 4, fy + 11, { width: width - 8 });
      doc.fillColor('#0f172a');
      doc.moveTo(left, fy + 24).lineTo(left + width, fy + 24).stroke('#e2e8f0');
      doc.y = fy + 28;
    }

    doc.y += 10;
    const hY = doc.y;
    doc.roundedRect(left, hY, width, 42, 6).fillAndStroke('#fff7ed', '#fdba74');
    doc.fillColor('#7c2d12').font('Helvetica-Bold').fontSize(8).text('HASH GLOBAL DE INTEGRIDAD DEL TRÁMITE (SHA-256)', left + 10, hY + 8);
    doc.fillColor('#0f172a').font('Helvetica').fontSize(7.5).text(submission.submissionHashSha256, left + 10, hY + 22, { width: width - 20 });
    doc.y = hY + 54;

    doc.font('Helvetica').fontSize(7).fillColor('#64748b').text(
      'Esta constancia acredita fehacientemente la fecha, hora y huella digital (SHA-256) de la presentación realizada a través del Portal del Personal. Para certificados médicos (Art. 210 LCT / Dec. N° 407/2026), subsiste la facultad patronal de control médico y el tratamiento confidencial conforme Ley N° 25.326.',
      left,
      doc.y,
      { width, align: 'justify' }
    );
  });
}
