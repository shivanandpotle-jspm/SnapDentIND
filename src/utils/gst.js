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

    return {
      ...item,
      gstRate,
      taxableAmount,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
    };
  });

  const taxableTotal = round2(computedItems.reduce((s, i) => s + i.taxableAmount, 0));
  const cgstTotal = round2(computedItems.reduce((s, i) => s + i.cgstAmount, 0));
  const sgstTotal = round2(computedItems.reduce((s, i) => s + i.sgstAmount, 0));
  const igstTotal = round2(computedItems.reduce((s, i) => s + i.igstAmount, 0));
  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);

  return {
    isIntraState,
    buyerStateCode: buyerCode,
    sellerStateCode: sellerCode,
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

export const enrichCartWithGst = (cartItems = [], storeProducts = []) => {
  return cartItems.map((item) => {
    const matched = storeProducts.find((p) => String(p.id) === String(item.id));
    return {
      ...item,
      hsnCode: item.hsnCode || matched?.hsnCode || '',
      gstRate: item.gstRate !== undefined ? Number(item.gstRate) || 0 : Number(matched?.gstRate) || 0,
    };
  });
};

export const getSavedShippingState = () => {
  try {
    const saved = localStorage.getItem('snapdent_shipping');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed?.state) return parsed.state;
    }
  } catch (e) {}
  return SELLER_STATE;
};

export const computeCheckoutSummary = ({
  cartItems = [],
  storeProducts = [],
  appliedDiscount = null,
  customerState = SELLER_STATE,
  freeShippingThreshold = 500,
  flatShippingFee = 50,
}) => {
  const enriched = enrichCartWithGst(cartItems, storeProducts);
  const subtotal = round2(enriched.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 1), 0));
  const threshold = Math.max(0, Number(freeShippingThreshold ?? 500));
  const flatFee = Math.max(0, Number(flatShippingFee ?? 50));
  const shipping = enriched.length === 0 ? 0 : (subtotal > threshold ? 0 : flatFee);

  let discountAmount = 0;
  if (appliedDiscount) {
    if (appliedDiscount.type === 'percentage') {
      discountAmount = round2(subtotal * (appliedDiscount.value / 100));
    } else {
      discountAmount = round2(appliedDiscount.value);
    }
  }

  const taxSummary = calculateOrderTax({
    items: enriched,
    customerState,
    discountAmount,
    sellerState: SELLER_STATE,
  });

  const total = round2(taxSummary.taxableTotal + taxSummary.taxTotal + shipping);

  return {
    enrichedItems: taxSummary.items,
    subtotal: taxSummary.subtotal,
    discountAmount: taxSummary.discount,
    shipping,
    taxSummary,
    total,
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
