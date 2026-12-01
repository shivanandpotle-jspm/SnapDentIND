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
