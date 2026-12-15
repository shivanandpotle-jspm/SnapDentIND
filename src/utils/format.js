/**
 * Format a numeric amount in Indian Rupee notation (e.g. ₹2,20,000 or ₹1,512.50).
 */
export const formatINR = (amount) => {
  const num = Number(amount) || 0;
  const hasDecimals = Math.abs(num % 1) > 0.001;
  return (
    '₹' +
    num.toLocaleString('en-IN', {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
};

/**
 * Returns consistent human-readable payment method, receipt status, and badge colors.
 */
export const formatPaymentInfo = (order) => {
  const method = String(order?.paymentMethod || 'cod').toLowerCase();
  const status = String(order?.paymentStatus || 'pending').toLowerCase();

  const methodLabels = {
    cod: 'Cash on Delivery (COD)',
    upi: 'UPI (Razorpay)',
    card: 'Card (Razorpay)',
    netbanking: 'Net Banking (Razorpay)',
  };
  const shortMethodLabels = {
    cod: 'COD',
    upi: 'UPI',
    card: 'Card',
    netbanking: 'NetBanking',
  };

  let statusLabel = 'Payment Pending';
  let badgeClass = 'admin-badge--warning';
  let pillStyle = { background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' };

  if (status === 'paid') {
    statusLabel = 'Paid';
    badgeClass = 'admin-badge--active';
    pillStyle = { background: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0' };
  } else if (status === 'refunded') {
    statusLabel = 'Refunded';
    badgeClass = 'admin-badge--info';
    pillStyle = { background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' };
  } else if (status === 'failed') {
    statusLabel = 'Failed';
    badgeClass = 'admin-badge--danger';
    pillStyle = { background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' };
  } else if (method === 'cod') {
    statusLabel = 'Pay on Delivery';
    badgeClass = 'admin-badge--info';
    pillStyle = { background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' };
  }

  return {
    method,
    status,
    methodLabel: methodLabels[method] || method.toUpperCase(),
    shortMethod: shortMethodLabels[method] || method.toUpperCase(),
    statusLabel,
    badgeClass,
    pillStyle,
    isPaid: status === 'paid',
    isCod: method === 'cod',
  };
};
