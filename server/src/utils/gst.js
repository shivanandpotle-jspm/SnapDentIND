export const INDIAN_STATES = [
  { name: 'Andhra Pradesh', code: '37' },
  { name: 'Arunachal Pradesh', code: '12' },
  { name: 'Assam', code: '18' },
  { name: 'Bihar', code: '10' },
  { name: 'Chhattisgarh', code: '22' },
  { name: 'Delhi', code: '07' },
  { name: 'Goa', code: '30' },
  { name: 'Gujarat', code: '24' },
  { name: 'Haryana', code: '06' },
  { name: 'Himachal Pradesh', code: '02' },
  { name: 'Jammu and Kashmir', code: '01' },
  { name: 'Jharkhand', code: '20' },
  { name: 'Karnataka', code: '29' },
  { name: 'Kerala', code: '32' },
  { name: 'Ladakh', code: '38' },
  { name: 'Madhya Pradesh', code: '23' },
  { name: 'Maharashtra', code: '27' },
  { name: 'Manipur', code: '14' },
  { name: 'Meghalaya', code: '17' },
  { name: 'Mizoram', code: '15' },
  { name: 'Nagaland', code: '13' },
  { name: 'Odisha', code: '21' },
  { name: 'Puducherry', code: '34' },
  { name: 'Punjab', code: '03' },
  { name: 'Rajasthan', code: '08' },
  { name: 'Sikkim', code: '11' },
  { name: 'Tamil Nadu', code: '33' },
  { name: 'Telangana', code: '36' },
  { name: 'Tripura', code: '16' },
  { name: 'Uttar Pradesh', code: '09' },
  { name: 'Uttarakhand', code: '05' },
  { name: 'West Bengal', code: '19' },
  { name: 'Andaman and Nicobar Islands', code: '35' },
  { name: 'Chandigarh', code: '04' },
  { name: 'Dadra and Nagar Haveli and Daman and Diu', code: '26' },
  { name: 'Lakshadweep', code: '31' },
];

export const SELLER_STATE = 'Maharashtra';
export const SELLER_STATE_CODE = '27';

export const round2 = (num) => Math.round((Number(num || 0) + Number.EPSILON) * 100) / 100;

export const getStateCode = (stateName) => {
  const normalized = String(stateName || '').trim().toLowerCase();
  const match = INDIAN_STATES.find((s) => s.name.toLowerCase() === normalized);
  return match ? match.code : '';
};

/**
 * Compute GST-exclusive line-item CGST / SGST (intra-state) or IGST (inter-state).
 */
export const calculateOrderTax = ({
  items = [],
  customerState = SELLER_STATE,
  discountAmount = 0,
  sellerState = SELLER_STATE,
}) => {
  const buyerCode = getStateCode(customerState);
  const sellerCode = getStateCode(sellerState) || SELLER_STATE_CODE;
  const isIntraState = buyerCode
    ? buyerCode === sellerCode
    : String(customerState || '').trim().toLowerCase() === String(sellerState || SELLER_STATE).trim().toLowerCase();

  const rawAmounts = items.map((item) => round2((Number(item.price) || 0) * (Number(item.qty) || 1)));
  const subtotal = round2(rawAmounts.reduce((sum, a) => sum + a, 0));
  const cappedDiscount = Math.min(subtotal, Math.max(0, round2(discountAmount)));

  let allocatedDiscount = 0;
  const computedItems = items.map((item, idx) => {
    const qty = Math.max(1, Number(item.qty) || 1);
    const price = Number(item.price) || 0;
    const lineAmount = rawAmounts[idx];

    let lineDiscount = 0;
    if (cappedDiscount > 0 && subtotal > 0) {
      if (idx === items.length - 1) {
        lineDiscount = round2(cappedDiscount - allocatedDiscount);
      } else {
        lineDiscount = round2((lineAmount / subtotal) * cappedDiscount);
        allocatedDiscount = round2(allocatedDiscount + lineDiscount);
      }
    }

    const taxableAmount = round2(Math.max(0, lineAmount - lineDiscount));
    const gstRate = Math.max(0, Number(item.gstRate) || 0);

    const cgstRate = isIntraState ? round2(gstRate / 2) : 0;
    const sgstRate = isIntraState ? round2(gstRate / 2) : 0;
    const igstRate = isIntraState ? 0 : gstRate;

    const cgstAmount = isIntraState ? round2((taxableAmount * cgstRate) / 100) : 0;
    const sgstAmount = isIntraState ? round2((taxableAmount * sgstRate) / 100) : 0;
    const igstAmount = isIntraState ? 0 : round2((taxableAmount * igstRate) / 100);
    const itemTotal = round2(taxableAmount + cgstAmount + sgstAmount + igstAmount);

    return {
      ...item,
      hsnCode: String(item.hsnCode || '').trim().toUpperCase(),
      gstRate,
      lineAmount,
      discountAmount: lineDiscount,
      taxableAmount,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      itemTotal,
    };
  });

  const taxableTotal = round2(computedItems.reduce((s, i) => s + i.taxableAmount, 0));
  const cgstTotal = round2(computedItems.reduce((s, i) => s + i.cgstAmount, 0));
  const sgstTotal = round2(computedItems.reduce((s, i) => s + i.sgstAmount, 0));
  const igstTotal = round2(computedItems.reduce((s, i) => s + i.igstAmount, 0));
  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);

  return {
    isIntraState,
    sellerState,
    sellerStateCode: sellerCode,
    buyerStateCode: buyerCode,
    subtotal,
    discount: cappedDiscount,
    taxableTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    taxTotal,
    items: computedItems,
  };
};

export const calculateGatewayFee = ({
  amountBeforeFee = 0,
  paymentMethod = 'cod',
  customerPaysGatewayFee = true,
  gatewayFeePercent = 2.36,
}) => {
  const isOnline = Boolean(paymentMethod && paymentMethod !== 'cod');
  const rate = Math.max(0, Number(gatewayFeePercent) || 0);
  if (!isOnline || !customerPaysGatewayFee || rate <= 0 || amountBeforeFee <= 0) {
    return { gatewayFeePercent: 0, gatewayFee: 0 };
  }
  const gatewayFee = round2((Number(amountBeforeFee) * rate) / 100);
  return { gatewayFeePercent: round2(rate), gatewayFee };
};

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

const twoDigits = (n) => {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`.trim();
};

const threeDigits = (n) => {
  if (n < 100) return twoDigits(n);
  return `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ' ' + twoDigits(n % 100) : ''}`.trim();
};

export const amountInWordsINR = (amount) => {
  const num = round2(Math.max(0, Number(amount) || 0));
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);

  if (rupees === 0 && paise === 0) return 'Zero Only.';

  const parts = [];
  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor((rupees % 10000000) / 100000);
  const thousand = Math.floor((rupees % 100000) / 1000);
  const remainder = rupees % 1000;

  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (remainder) parts.push(threeDigits(remainder));

  const rupeeWords = parts.join(' ').trim() || 'Zero';
  if (paise > 0) {
    return `${rupeeWords} and ${twoDigits(paise)} Paise Only.`;
  }
  return `${rupeeWords} Only.`;
};
