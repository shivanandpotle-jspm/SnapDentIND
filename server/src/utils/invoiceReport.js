import PDFDocument from 'pdfkit';
import Settings from '../models/Settings.js';

const fmt = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Generates an A4 Monthly or Yearly GST Tax Invoice Summary Report PDF.
 */
export const generateInvoiceReportPDF = async (report) => {
  const storeSettings = await Settings.getStoreSettings();
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 36, size: 'A4' });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      const left = 36;
      const right = 559;
      const width = right - left; // 523
      const sellerGstin = (
        report.sellerGstin ||
        storeSettings?.gstin ||
        process.env.SELLER_GSTIN ||
        '27AAAFJ2952L1Z7'
      ).trim().toUpperCase();

      // Header
      doc.fillColor('#E31E24').font('Helvetica-Bold').fontSize(20).text('SnapDent India', left, 36);
      doc.fillColor('#475569').font('Helvetica').fontSize(9)
         .text('Khush-Dent Dental System · Nashik, Maharashtra', left, 60)
         .text(`Seller GSTIN: ${sellerGstin}`, left, 72);

      const title = report.period === 'yearly'
        ? `YEARLY INVOICE REPORT (${report.label})`
        : `MONTHLY INVOICE REPORT (${report.label})`;

      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14)
         .text(title, left, 36, { align: 'right', width });
      doc.font('Helvetica').fontSize(8.5).fillColor('#64748b')
         .text(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`, left, 56, { align: 'right', width })
         .text(`Filter: ${report.statusLabel || 'Active Invoices'}`, left, 68, { align: 'right', width });

      doc.moveTo(left, 90).lineTo(right, 90).strokeColor('#cbd5e1').lineWidth(0.8).stroke();

      // Summary Box
      const s = report.summary || {};
      let y = 102;
      doc.rect(left, y, width, 68).fillAndStroke('#f8fafc', '#cbd5e1');

      const colW = width / 4;
      const metrics = [
        { label: 'Total Invoices', value: String(s.totalInvoices || 0) },
        { label: 'Taxable Value', value: `Rs ${fmt(s.taxableTotal)}` },
        { label: 'Total GST (CGST+SGST+IGST)', value: `Rs ${fmt(s.taxTotal)}` },
        { label: 'Grand Invoice Total', value: `Rs ${fmt(s.grossSales)}` },
      ];

      metrics.forEach((m, i) => {
        const mx = left + 12 + i * colW;
        doc.font('Helvetica').fontSize(8).fillColor('#64748b').text(m.label, mx, y + 10, { width: colW - 16 });
        doc.font('Helvetica-Bold').fontSize(11.5).fillColor(i === 3 ? '#E31E24' : '#0f172a')
           .text(m.value, mx, y + 23, { width: colW - 16 });
      });

      doc.font('Helvetica').fontSize(8).fillColor('#334155')
         .text(
           `Paid: ${s.paidInvoices || 0}  |  Pending: ${s.pendingInvoices || 0}  |  Cancelled (excluded/listed): ${s.cancelledInvoices || 0}  |  CGST: Rs ${fmt(s.cgstTotal)}  |  SGST: Rs ${fmt(s.sgstTotal)}  |  IGST: Rs ${fmt(s.igstTotal)}  |  Shipping: Rs ${fmt(s.shippingTotal)}`,
           left + 12,
           y + 48,
           { width: width - 24 }
         );

      y += 84;

      // Yearly Monthly Breakdown Table
      if (report.period === 'yearly' && Array.isArray(report.monthlyBreakdown)) {
        doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#1A3673').text('Month-by-Month Summary', left, y);
        y += 16;

        doc.rect(left, y, width, 18).fill('#f1f5f9');
        const mCols = [
          { x: left + 6, w: 72, label: 'Month', align: 'left' },
          { x: left + 80, w: 46, label: 'Count', align: 'right' },
          { x: left + 130, w: 80, label: 'Taxable', align: 'right' },
          { x: left + 214, w: 66, label: 'CGST', align: 'right' },
          { x: left + 284, w: 66, label: 'SGST', align: 'right' },
          { x: left + 354, w: 66, label: 'IGST', align: 'right' },
          { x: left + 424, w: 92, label: 'Grand Total', align: 'right' },
        ];
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#334155');
        mCols.forEach(c => doc.text(c.label, c.x, y + 5, { width: c.w, align: c.align }));
        y += 18;

        for (const row of report.monthlyBreakdown) {
          doc.font('Helvetica').fontSize(8).fillColor('#0f172a');
          doc.text(row.monthName, mCols[0].x, y + 4, { width: mCols[0].w, align: 'left' });
          doc.text(String(row.invoiceCount), mCols[1].x, y + 4, { width: mCols[1].w, align: 'right' });
          doc.text(fmt(row.taxableTotal), mCols[2].x, y + 4, { width: mCols[2].w, align: 'right' });
          doc.text(fmt(row.cgstTotal), mCols[3].x, y + 4, { width: mCols[3].w, align: 'right' });
          doc.text(fmt(row.sgstTotal), mCols[4].x, y + 4, { width: mCols[4].w, align: 'right' });
          doc.text(fmt(row.igstTotal), mCols[5].x, y + 4, { width: mCols[5].w, align: 'right' });
          doc.font('Helvetica-Bold').text(fmt(row.grossSales), mCols[6].x, y + 4, { width: mCols[6].w, align: 'right' });
          y += 16;
          doc.moveTo(left, y).lineTo(right, y).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
        }
        y += 16;
      }

      // Invoice Register Header
      const drawRegisterHeader = (topY) => {
        doc.rect(left, topY, width, 18).fill('#1A3673');
        const cols = [
          { x: left + 6, w: 72, label: 'Invoice #', align: 'left' },
          { x: left + 80, w: 58, label: 'Date', align: 'left' },
          { x: left + 140, w: 126, label: 'Buyer / GSTIN', align: 'left' },
          { x: left + 268, w: 62, label: 'Status', align: 'left' },
          { x: left + 332, w: 62, label: 'Taxable', align: 'right' },
          { x: left + 396, w: 52, label: 'GST', align: 'right' },
          { x: left + 450, w: 67, label: 'Total (Rs)', align: 'right' },
        ];
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff');
        cols.forEach(c => doc.text(c.label, c.x, topY + 5, { width: c.w, align: c.align }));
        return { nextY: topY + 18, cols };
      };

      if (y > 700) {
        doc.addPage();
        y = 40;
      }
      doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#1A3673').text(`Invoice Register (${report.invoices?.length || 0})`, left, y);
      y += 16;

      let reg = drawRegisterHeader(y);
      y = reg.nextY;

      const invoices = report.invoices || [];
      if (invoices.length === 0) {
        doc.font('Helvetica').fontSize(9).fillColor('#64748b').text('No invoices recorded for this period.', left + 8, y + 10);
      } else {
        for (const inv of invoices) {
          if (y > 760) {
            doc.addPage();
            reg = drawRegisterHeader(40);
            y = reg.nextY;
          }
          const buyerLabel = inv.companyName
            ? `${inv.companyName}${inv.buyerGstin ? ` (${inv.buyerGstin})` : ''}`
            : inv.customerName;
          const dateLabel = new Date(inv.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });

          doc.font('Helvetica').fontSize(7.8).fillColor('#0f172a');
          doc.text(inv.orderId || '', reg.cols[0].x, y + 4, { width: reg.cols[0].w, ellipsis: true });
          doc.text(dateLabel, reg.cols[1].x, y + 4, { width: reg.cols[1].w });
          doc.text(buyerLabel || 'Customer', reg.cols[2].x, y + 4, { width: reg.cols[2].w, ellipsis: true });
          doc.text(`${inv.paymentStatus || 'pending'} / ${inv.status || ''}`, reg.cols[3].x, y + 4, { width: reg.cols[3].w, ellipsis: true });
          doc.text(fmt(inv.taxableAmount), reg.cols[4].x, y + 4, { width: reg.cols[4].w, align: 'right' });
          doc.text(fmt(inv.tax), reg.cols[5].x, y + 4, { width: reg.cols[5].w, align: 'right' });
          doc.font('Helvetica-Bold').text(fmt(inv.total), reg.cols[6].x, y + 4, { width: reg.cols[6].w, align: 'right' });

          y += 16;
          doc.moveTo(left, y).lineTo(right, y).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
        }
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};
