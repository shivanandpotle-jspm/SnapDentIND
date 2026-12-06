import { formatINR } from '../utils/format';

export default function GstSummaryRows({ taxSummary }) {
  if (!taxSummary || taxSummary.taxTotal <= 0) return null;

  return (
    <>
      {taxSummary.isIntraState ? (
        <>
          <div className="summary-row">
            <span className="summary-label">CGST</span>
            <span className="summary-value">{formatINR(taxSummary.cgstTotal)}</span>
          </div>
          <div className="summary-row">
            <span className="summary-label">SGST</span>
            <span className="summary-value">{formatINR(taxSummary.sgstTotal)}</span>
          </div>
        </>
      ) : (
        <div className="summary-row">
          <span className="summary-label">IGST</span>
          <span className="summary-value">{formatINR(taxSummary.igstTotal)}</span>
        </div>
      )}
    </>
  );
}
