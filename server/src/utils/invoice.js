import PDFDocument from 'pdfkit';
import Settings from '../models/Settings.js';
import { amountInWordsINR, getStateCode, round2, SELLER_STATE, SELLER_STATE_CODE } from './gst.js';

const fmt = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const generateInvoicePDF = async (order) => {
  const storeSettings = await Settings.getStoreSettings();
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      const left = 40;
      const right = 555;
      const width = right - left; // 515

      const addr = order.shippingAddress || {};
      const buyerState = addr.state || '';
      const buyerStateCode = addr.stateCode || getStateCode(buyerState);
      const sellerState = order.sellerState || SELLER_STATE;
      const sellerStateCode = order.sellerStateCode || SELLER_STATE_CODE;
      const sellerGstin = (
        order.sellerGstin ||
        storeSettings?.gstin ||
        process.env.SELLER_GSTIN ||
        '27AAAFJ2952L1Z7'
      ).trim().toUpperCase();

      // Header (Left: Brand, Right: Invoice Metadata)
      doc.fillColor('#E31E24')
         .font('Helvetica-Bold')
         .fontSize(22)
         .text('SnapDent India', left, 40);

      doc.fillColor('#475569')
         .font('Helvetica')
         .fontSize(9.5)
         .text('Precision Engineered Dental Components', left, 66);

      doc.fillColor('#1e293b')
         .font('Helvetica-Bold')
         .fontSize(19)
         .text('TAX INVOICE', left, 40, { align: 'right', width });

      doc.font('Helvetica')
         .fontSize(9)
         .fillColor('#334155')
         .text(`Order Number: ${order.orderId}`, left, 66, { align: 'right', width })
         .text(`Date: ${new Date(order.createdAt || Date.now()).toLocaleDateString('en-IN')}`, left, 79, { align: 'right', width })
         .text(`GSTIN: ${sellerGstin}`, left, 92, { align: 'right', width })
         .text(`Place of Supply: ${order.placeOfSupply || buyerState || sellerState} (${buyerStateCode || sellerStateCode})`, left, 105, { align: 'right', width });

      // Addresses (Clean Two-Column Layout like original invoice)
      const addrTop = 132;
      const receiverName = addr.companyName
        ? `${addr.companyName} (${addr.firstName || ''} ${addr.lastName || ''})`.trim()
        : `${addr.firstName || ''} ${addr.lastName || ''}`.trim() || 'Customer';

      doc.font('Helvetica').fontSize(9).fillColor('#64748b').text('Bill To:', left, addrTop);
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text(receiverName, left, addrTop + 14, { width: 245 });
      doc.font('Helvetica').fontSize(9).fillColor('#334155');
      let billY = addrTop + 28;
      if (addr.street) {
        doc.text(addr.street, left, billY, { width: 245 });
        billY += doc.heightOfString(addr.street, { width: 245 }) + 2;
      }
      doc.text(`${addr.city || ''}${buyerState ? `, ${buyerState}` : ''}${addr.postalCode ? ` - ${addr.postalCode}` : ''}`, left, billY, { width: 245 });
      billY += 13;
      if (addr.phone) {
        doc.text(`Phone: ${addr.phone}`, left, billY, { width: 245 });
        billY += 13;
      }
      if (addr.gstin) {
        doc.text(`Buyer GSTIN: ${addr.gstin}${buyerStateCode ? ` (Code: ${buyerStateCode})` : ''}`, left, billY, { width: 245 });
        billY += 13;
      }

      const fromX = 315;
      doc.font('Helvetica').fontSize(9).fillColor('#64748b').text('From:', fromX, addrTop);
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('Khush-Dent Dental System (SnapDent India)', fromX, addrTop + 14, { width: 240 });
      doc.font('Helvetica').fontSize(8.8).fillColor('#334155')
         .text('Shop No-1, 2 & 4, Godavari Chambers,', fromX, addrTop + 28, { width: 240 })
         .text('Near Kannamwar Bridge, Takle Nagar,', fromX, addrTop + 40, { width: 240 })
         .text('Opp. Panchvati Dental College, Mumbai Agra Road,', fromX, addrTop + 52, { width: 240 })
         .text('Nashik - 422001, Maharashtra, India', fromX, addrTop + 64, { width: 240 })
         .text(`State: ${sellerState} (Code: ${sellerStateCode}) | support@snapdent.in`, fromX, addrTop + 76, { width: 240 });

      // Table Header (strictly inside x: 40..555, width = 515)
      let y = Math.max(billY + 18, addrTop + 102);
      const cols = {
        item:    { x: left,       w: 145 },
        hsn:     { x: left + 145, w: 48 },
        qty:     { x: left + 193, w: 26 },
        rate:    { x: left + 219, w: 50 },
        taxable: { x: left + 269, w: 54 },
        cgst:    { x: left + 323, w: 48 },
        sgst:    { x: left + 371, w: 48 },
        igst:    { x: left + 419, w: 44 },
        total:   { x: left + 463, w: 52 }, // 463 + 52 = 515 -> right = 555
      };

      const drawTableHeader = (topY) => {
        doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#0f172a');
        doc.text('Item', cols.item.x, topY, { width: cols.item.w });
        doc.text('HSN', cols.hsn.x, topY, { width: cols.hsn.w });
        doc.text('Qty', cols.qty.x, topY, { width: cols.qty.w, align: 'right' });
        doc.text('Rate', cols.rate.x, topY, { width: cols.rate.w, align: 'right' });
        doc.text('Taxable', cols.taxable.x, topY, { width: cols.taxable.w, align: 'right' });
        doc.text('CGST', cols.cgst.x, topY, { width: cols.cgst.w, align: 'right' });
        doc.text('SGST', cols.sgst.x, topY, { width: cols.sgst.w, align: 'right' });
        doc.text('IGST', cols.igst.x, topY, { width: cols.igst.w, align: 'right' });
        doc.text('Total', cols.total.x, topY, { width: cols.total.w, align: 'right' });
        doc.moveTo(left, topY + 14).lineTo(right, topY + 14).strokeColor('#1e293b').lineWidth(0.8).stroke();
        return topY + 22;
      };

      y = drawTableHeader(y);

      const items = order.items || [];
      items.forEach((item) => {
        const qty = Number(item.qty) || 1;
        const rate = Number(item.price) || 0;
        const lineAmount = round2(rate * qty);
        const lineDiscount = Number(item.discountAmount) || 0;
        // Fallback for older orders saved before taxableAmount/itemTotal existed (Mongoose defaults them to 0)
        const hasStoredTaxable = Number(item.taxableAmount) > 0;
        const taxable = hasStoredTaxable ? Number(item.taxableAmount) : round2(Math.max(0, lineAmount - lineDiscount));
        const cgstAmt = Number(item.cgstAmount) || 0;
        const sgstAmt = Number(item.sgstAmount) || 0;
        const igstAmt = Number(item.igstAmount) || 0;
        const hasStoredTotal = Number(item.itemTotal) > 0;
        const lineTotal = hasStoredTotal ? Number(item.itemTotal) : round2(taxable + cgstAmt + sgstAmt + igstAmt);

        const details = [];
        if (item.variant) details.push(`Option: ${item.variant}`);
        if (item.note) details.push(`Note: ${item.note}`);
        const detailText = details.join(' | ');

        const nameHeight = doc.font('Helvetica').fontSize(8.5).heightOfString(item.name || '', { width: cols.item.w - 4 });
        const detailHeight = detailText ? doc.fontSize(7.5).heightOfString(detailText, { width: cols.item.w - 4 }) + 2 : 0;
        const rowHeight = Math.max(18, nameHeight + detailHeight + (cgstAmt > 0 || sgstAmt > 0 || igstAmt > 0 ? 6 : 2));

        if (y + rowHeight > 700) {
          doc.addPage();
          y = drawTableHeader(40);
        }

        doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b');
        doc.text(item.name || '', cols.item.x, y, { width: cols.item.w - 4 });
        if (detailText) {
          doc.fontSize(7.5).fillColor('#475569').text(detailText, cols.item.x, y + nameHeight + 2, { width: cols.item.w - 4 });
        }

        doc.font('Helvetica').fontSize(8.2).fillColor('#1e293b');
        doc.text(item.hsnCode || '-', cols.hsn.x, y, { width: cols.hsn.w });
        doc.text(String(qty), cols.qty.x, y, { width: cols.qty.w, align: 'right' });
        doc.text(fmt(rate), cols.rate.x, y, { width: cols.rate.w, align: 'right' });
        doc.text(fmt(taxable), cols.taxable.x, y, { width: cols.taxable.w, align: 'right' });
        doc.text(cgstAmt > 0 ? `${fmt(cgstAmt)}\n(${item.cgstRate || 0}%)` : '0.00', cols.cgst.x, y, { width: cols.cgst.w, align: 'right' });
        doc.text(sgstAmt > 0 ? `${fmt(sgstAmt)}\n(${item.sgstRate || 0}%)` : '0.00', cols.sgst.x, y, { width: cols.sgst.w, align: 'right' });
        doc.text(igstAmt > 0 ? `${fmt(igstAmt)}\n(${item.igstRate || 0}%)` : '0.00', cols.igst.x, y, { width: cols.igst.w, align: 'right' });
        doc.font('Helvetica-Bold').text(fmt(lineTotal), cols.total.x, y, { width: cols.total.w, align: 'right' });

        y += rowHeight + 6;
        doc.moveTo(left, y - 3).lineTo(right, y - 3).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
      });

      if (y > 620) {
        doc.addPage();
        y = 40;
      }

      doc.moveTo(left, y + 4).lineTo(right, y + 4).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
      y += 16;

      const subtotal = Number(order.subtotal) || 0;
      const discount = Number(order.discount) || 0;
      const cgstTotal = Number(order.cgstTotal) || 0;
      const sgstTotal = Number(order.sgstTotal) || 0;
      const igstTotal = Number(order.igstTotal) || 0;
      const shipping = Number(order.shipping) || 0;
      const gatewayFee = Number(order.gatewayFee) || 0;
      const grandTotal = Number(order.total) || 0;

      // Left: Total In Words & Payment Receipt Status
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#475569').text('Amount in Words (INR):', left, y);
      doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b').text(`Rupees ${amountInWordsINR(grandTotal)}`, left, y + 13, { width: 255 });

      const payMethod = String(order.paymentMethod || 'cod').toUpperCase();
      const payStatus = String(order.paymentStatus || 'pending').toLowerCase();
      const payText = payStatus === 'paid'
        ? `${payMethod} — Payment Received (Paid)`
        : payMethod === 'COD'
          ? 'Cash on Delivery — Pay on Delivery'
          : `${payMethod} — ${payStatus.toUpperCase()}`;
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#475569').text('Payment:', left, y + 36);
      doc.font('Helvetica').fontSize(8.5).fillColor(payStatus === 'paid' ? '#15803d' : '#1e293b').text(payText, left, y + 48, { width: 255 });
      if (order.razorpayPaymentId) {
        doc.fontSize(7.8).fillColor('#64748b').text(`Txn ID: ${order.razorpayPaymentId}`, left, y + 61, { width: 255 });
      }

      // Right: Totals (clean open layout like original invoice, strictly right-aligned to 555)
      let ty = y;
      const drawSummaryRow = (label, value, bold = false, accent = false) => {
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica')
           .fontSize(bold ? 12 : 9.5)
           .fillColor(accent ? '#E31E24' : '#1e293b');
        doc.text(label, 290, ty, { width: 160, align: 'right' });
        doc.text(`Rs ${fmt(value)}`, 455, ty, { width: 100, align: 'right' });
        ty += bold ? 20 : 16;
      };

      drawSummaryRow('Subtotal:', subtotal);
      if (discount > 0) drawSummaryRow('Discount:', -discount);
      drawSummaryRow('CGST:', cgstTotal);
      drawSummaryRow('SGST:', sgstTotal);
      drawSummaryRow('IGST:', igstTotal);
      drawSummaryRow('Shipping:', shipping);
      if (gatewayFee > 0) {
        drawSummaryRow(`Payment Gateway Charges (${order.gatewayFeePercent || 2.36}%):`, gatewayFee);
      }
      doc.moveTo(350, ty - 2).lineTo(right, ty - 2).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
      ty += 4;
      drawSummaryRow('Total:', grandTotal, true, true);

      // Footer
      doc.font('Helvetica').fontSize(9.5)
         .fillColor('#94a3b8')
         .text('Thank you for your business!', left, 760, { align: 'center', width });

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};
