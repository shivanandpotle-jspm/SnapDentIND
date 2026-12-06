import PDFDocument from 'pdfkit';
import { amountInWordsINR, getStateCode, round2, SELLER_STATE, SELLER_STATE_CODE } from './gst.js';

const fmt = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const generateInvoicePDF = async (order) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 30, size: 'A4' });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      const left = 30;
      const right = 565;
      const width = right - left;

      const addr = order.shippingAddress || {};
      const buyerState = addr.state || '';
      const buyerStateCode = addr.stateCode || getStateCode(buyerState);
      const sellerState = order.sellerState || SELLER_STATE;
      const sellerStateCode = order.sellerStateCode || SELLER_STATE_CODE;
      const sellerGstin = process.env.SELLER_GSTIN || '27AAAFJ2952L1Z7';
      const defaultSellerAddress =
        'Khush-Dent Dental System, Shop No-1, 2 & 4, Godavari Chambers,\nNear Kannamwar Bridge, Takle Nagar, Opp. Panchvati Dental College,\nMumbai Agra Road, Nashik - 422001, Maharashtra, India';

      // Top Header
      doc.fillColor('#E31E24').font('Helvetica-Bold').fontSize(18).text('SNAPDENT INDIA', left, 28, { align: 'center', width });
      doc.fillColor('#334155').font('Helvetica').fontSize(8).text(
        process.env.SELLER_ADDRESS || defaultSellerAddress,
        left,
        49,
        { align: 'center', width, lineGap: 1.5 }
      );
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text(`GSTIN: ${sellerGstin}`, left, 83, { align: 'center', width });
      doc.font('Helvetica-Bold').fontSize(11).text('TAX INVOICE', left, 97, { align: 'center', width });
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748b').text('ORIGINAL FOR BUYER', left, 28, { align: 'right', width });

      // Meta & Supply Box
      let y = 114;
      doc.rect(left, y, width, 46).strokeColor('#cbd5e1').stroke();
      doc.moveTo(left + 275, y).lineTo(left + 275, y + 46).stroke();

      doc.fillColor('#0f172a').font('Helvetica').fontSize(8.5);
      doc.text(`Reverse Charge : No`, left + 6, y + 6);
      doc.text(`Invoice No     : ${order.orderId}`, left + 6, y + 18);
      doc.text(`Invoice Date   : ${new Date(order.createdAt || Date.now()).toLocaleDateString('en-IN')}`, left + 6, y + 30);

      doc.text(`Seller State   : ${sellerState} (Code: ${sellerStateCode})`, left + 282, y + 6);
      doc.text(`Place of Supply: ${order.placeOfSupply || buyerState || sellerState}`, left + 282, y + 18);
      doc.text(`Payment Method : ${String(order.paymentMethod || 'online').toUpperCase()}`, left + 282, y + 30);

      // Bill To / Shipped To Box
      y += 46;
      const boxHeight = 68;
      doc.rect(left, y, width, boxHeight).strokeColor('#cbd5e1').stroke();
      doc.moveTo(left + 275, y).lineTo(left + 275, y + boxHeight).stroke();

      const receiverName = addr.companyName
        ? `${addr.companyName} (${addr.firstName || ''} ${addr.lastName || ''})`
        : `${addr.firstName || ''} ${addr.lastName || ''}`.trim();

      const drawAddressBlock = (title, x) => {
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1e293b').text(title, x, y + 5);
        doc.font('Helvetica-Bold').fontSize(8.5).text(receiverName || 'Customer', x, y + 17, { width: 260 });
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(`${addr.street || ''}`, x, y + 29, { width: 260 });
        doc.text(`${addr.city || ''}${buyerState ? `, ${buyerState}` : ''} - ${addr.postalCode || ''}`, x, y + 40, { width: 260 });
        const gstLine = `Phone: ${addr.phone || ''}${addr.gstin ? ` | GSTIN: ${addr.gstin}` : ''}${buyerStateCode ? ` | Code: ${buyerStateCode}` : ''}`;
        doc.text(gstLine, x, y + 52, { width: 260 });
      };

      drawAddressBlock('Details of Receiver | Bill To:', left + 6);
      drawAddressBlock('Details of Consignee | Shipped To:', left + 282);

      // Item Table Columns
      y += boxHeight + 8;
      const cols = {
        sr: { x: left, w: 20 },
        name: { x: left + 20, w: 132 },
        hsn: { x: left + 152, w: 50 },
        qty: { x: left + 202, w: 28 },
        rate: { x: left + 230, w: 48 },
        disc: { x: left + 278, w: 38 },
        taxable: { x: left + 316, w: 54 },
        cgst: { x: left + 370, w: 48 },
        sgst: { x: left + 418, w: 48 },
        igst: { x: left + 466, w: 44 },
        total: { x: left + 510, w: 55 },
      };

      const drawTableHeader = (topY) => {
        doc.rect(left, topY, width, 24).fillAndStroke('#f1f5f9', '#cbd5e1');
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.2);
        doc.text('Sr', cols.sr.x + 2, topY + 8, { width: cols.sr.w - 2 });
        doc.text('Product / Service', cols.name.x + 2, topY + 8, { width: cols.name.w - 4 });
        doc.text('HSN/ACS', cols.hsn.x + 2, topY + 8, { width: cols.hsn.w - 4 });
        doc.text('Qty', cols.qty.x, topY + 8, { width: cols.qty.w - 2, align: 'right' });
        doc.text('Rate', cols.rate.x, topY + 8, { width: cols.rate.w - 2, align: 'right' });
        doc.text('Disc.', cols.disc.x, topY + 8, { width: cols.disc.w - 2, align: 'right' });
        doc.text('Taxable', cols.taxable.x, topY + 8, { width: cols.taxable.w - 2, align: 'right' });
        doc.text('CGST', cols.cgst.x, topY + 8, { width: cols.cgst.w - 2, align: 'right' });
        doc.text('SGST', cols.sgst.x, topY + 8, { width: cols.sgst.w - 2, align: 'right' });
        doc.text('IGST', cols.igst.x, topY + 8, { width: cols.igst.w - 2, align: 'right' });
        doc.text('Total', cols.total.x, topY + 8, { width: cols.total.w - 2, align: 'right' });
        return topY + 26;
      };

      y = drawTableHeader(y);

      const items = order.items || [];
      let totalQty = 0;

      items.forEach((item, idx) => {
        const qty = Number(item.qty) || 1;
        const rate = Number(item.price) || 0;
        const lineDiscount = Number(item.discountAmount) || 0;
        const taxable = item.taxableAmount !== undefined ? Number(item.taxableAmount) : round2(rate * qty - lineDiscount);
        const cgstAmt = Number(item.cgstAmount) || 0;
        const sgstAmt = Number(item.sgstAmount) || 0;
        const igstAmt = Number(item.igstAmount) || 0;
        const lineTotal = item.itemTotal !== undefined ? Number(item.itemTotal) : round2(taxable + cgstAmt + sgstAmt + igstAmt);
        totalQty += qty;

        const subLines = [];
        if (item.variant) subLines.push(`Opt: ${item.variant}`);
        if (item.note) subLines.push(`Note: ${item.note}`);
        const extraDesc = subLines.join(' | ');
        const rowHeight = extraDesc ? 30 : 20;

        if (y + rowHeight > 710) {
          doc.addPage();
          y = drawTableHeader(30);
        }

        doc.fillColor('#0f172a').font('Helvetica').fontSize(7.5);
        doc.text(String(idx + 1), cols.sr.x + 2, y + 2, { width: cols.sr.w - 2 });
        doc.font('Helvetica-Bold').text(item.name || '', cols.name.x + 2, y + 2, { width: cols.name.w - 4, ellipsis: true });
        if (extraDesc) {
          doc.font('Helvetica').fontSize(6.5).fillColor('#475569').text(extraDesc, cols.name.x + 2, y + 12, { width: cols.name.w - 4, ellipsis: true });
        }

        doc.fillColor('#0f172a').font('Helvetica').fontSize(7.5);
        doc.text(item.hsnCode || '-', cols.hsn.x + 2, y + 2, { width: cols.hsn.w - 4 });
        doc.text(String(qty), cols.qty.x, y + 2, { width: cols.qty.w - 2, align: 'right' });
        doc.text(fmt(rate), cols.rate.x, y + 2, { width: cols.rate.w - 2, align: 'right' });
        doc.text(lineDiscount > 0 ? fmt(lineDiscount) : '0.00', cols.disc.x, y + 2, { width: cols.disc.w - 2, align: 'right' });
        doc.text(fmt(taxable), cols.taxable.x, y + 2, { width: cols.taxable.w - 2, align: 'right' });

        doc.text(cgstAmt > 0 ? `${fmt(cgstAmt)}\n(${item.cgstRate || 0}%)` : '0.00', cols.cgst.x, y + 2, { width: cols.cgst.w - 2, align: 'right' });
        doc.text(sgstAmt > 0 ? `${fmt(sgstAmt)}\n(${item.sgstRate || 0}%)` : '0.00', cols.sgst.x, y + 2, { width: cols.sgst.w - 2, align: 'right' });
        doc.text(igstAmt > 0 ? `${fmt(igstAmt)}\n(${item.igstRate || 0}%)` : '0.00', cols.igst.x, y + 2, { width: cols.igst.w - 2, align: 'right' });
        doc.font('Helvetica-Bold').text(fmt(lineTotal), cols.total.x, y + 2, { width: cols.total.w - 2, align: 'right' });

        y += rowHeight;
        doc.moveTo(left, y).lineTo(right, y).strokeColor('#e2e8f0').stroke();
        y += 3;
      });

      if (y > 620) {
        doc.addPage();
        y = 40;
      }

      const taxableBeforeTax = round2(Math.max(0, (Number(order.subtotal) || 0) - (Number(order.discount) || 0)));
      const cgstTotal = Number(order.cgstTotal) || 0;
      const sgstTotal = Number(order.sgstTotal) || 0;
      const igstTotal = Number(order.igstTotal) || 0;
      const shipping = Number(order.shipping) || 0;
      const grandTotal = Number(order.total) || 0;

      // Summary Row & Bottom Split
      y += 8;
      doc.rect(left, y, width, 118).strokeColor('#cbd5e1').stroke();
      doc.moveTo(left + 335, y).lineTo(left + 335, y + 118).stroke();

      // Left: Words & Bank
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a').text('Total In Words (INR):', left + 8, y + 8);
      doc.font('Helvetica').fontSize(8).fillColor('#334155').text(`Rupees ${amountInWordsINR(grandTotal)}`, left + 8, y + 20, { width: 320 });

      doc.font('Helvetica-Bold').fontSize(8).fillColor('#0f172a').text('Summary Info:', left + 8, y + 50);
      doc.font('Helvetica').fontSize(7.8).fillColor('#475569');
      doc.text(`Total Units: ${totalQty}`, left + 8, y + 62);
      if (process.env.SELLER_BANK_NAME) {
        doc.text(`Bank: ${process.env.SELLER_BANK_NAME}`, left + 8, y + 74, { width: 320 });
      }
      if (process.env.SELLER_BANK_ACCOUNT) {
        doc.text(`A/C: ${process.env.SELLER_BANK_ACCOUNT}  IFSC: ${process.env.SELLER_BANK_IFSC || ''}`, left + 8, y + 86, { width: 320 });
      }
      doc.fontSize(7.5).text('Certified that the particulars given above are true and correct.', left + 8, y + 102);

      // Right: Totals
      let ty = y + 8;
      const drawTotalRow = (label, value, bold = false, accent = false) => {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 9.5 : 8).fillColor(accent ? '#E31E24' : '#0f172a');
        doc.text(label, left + 342, ty, { width: 120 });
        doc.text(`Rs ${fmt(value)}`, left + 462, ty, { width: 96, align: 'right' });
        ty += bold ? 16 : 13;
      };

      drawTotalRow('Total Amount Before Tax:', taxableBeforeTax);
      drawTotalRow('Add : CGST', cgstTotal);
      drawTotalRow('Add : SGST', sgstTotal);
      drawTotalRow('Add : IGST', igstTotal);
      drawTotalRow('Shipping:', shipping);
      doc.moveTo(left + 335, ty).lineTo(right, ty).strokeColor('#cbd5e1').stroke();
      ty += 5;
      drawTotalRow('Grand Total:', grandTotal, true, true);

      doc.font('Helvetica').fontSize(8).fillColor('#64748b').text('FOR SNAPDENT INDIA — Computer Generated Tax Invoice', left, y + 128, { align: 'center', width });

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};
