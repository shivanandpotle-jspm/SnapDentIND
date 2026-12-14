import { useState, useEffect, useMemo, useCallback } from 'react';
import Papa from 'papaparse';
import { getInvoiceReport, downloadInvoiceReportPDF, downloadInvoice } from '../api/orders';
import { formatINR } from '../utils/format';

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

export default function AdminInvoiceReports() {
  const now = new Date();
  const [period, setPeriod] = useState('monthly');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [statusFilter, setStatusFilter] = useState('exclude_cancelled');
  const [search, setSearch] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams({
      period,
      year: String(year),
      statusFilter,
    });
    if (period === 'monthly') {
      params.set('month', String(month));
    }
    return params.toString();
  }, [period, year, month, statusFilter]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getInvoiceReport(buildQueryString());
      setReport(res.report);
    } catch (err) {
      showToast(err.message || 'Failed to load invoice report', 'error');
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const filteredInvoices = useMemo(() => {
    const list = report?.invoices || [];
    if (!search.trim()) return list;
    const q = search.trim().toLowerCase();
    return list.filter((inv) =>
      (inv.orderId || '').toLowerCase().includes(q) ||
      (inv.customerName || '').toLowerCase().includes(q) ||
      (inv.companyName || '').toLowerCase().includes(q) ||
      (inv.buyerGstin || '').toLowerCase().includes(q)
    );
  }, [report, search]);

  const handleExportCSV = () => {
    const rows = filteredInvoices.map((inv) => ({
      'Invoice / Order ID': inv.orderId,
      Date: new Date(inv.createdAt).toLocaleDateString('en-IN'),
      'Customer / Contact': inv.customerName,
      Email: inv.customerEmail,
      'Clinic / Company': inv.companyName || '',
      'Buyer GSTIN': inv.buyerGstin || '',
      'Place of Supply': inv.placeOfSupply || '',
      'Payment Method': (inv.paymentMethod || '').toUpperCase(),
      'Payment Status': inv.paymentStatus || 'pending',
      'Order Status': inv.status || 'pending',
      Items: inv.itemsCount,
      'Subtotal (INR)': inv.subtotal.toFixed(2),
      'Discount (INR)': inv.discount.toFixed(2),
      'Taxable Value (INR)': inv.taxableAmount.toFixed(2),
      'CGST (INR)': inv.cgstTotal.toFixed(2),
      'SGST (INR)': inv.sgstTotal.toFixed(2),
      'IGST (INR)': inv.igstTotal.toFixed(2),
      'Total GST (INR)': inv.tax.toFixed(2),
      'Shipping (INR)': inv.shipping.toFixed(2),
      'Gateway Fee (INR)': inv.gatewayFee.toFixed(2),
      'Grand Total (INR)': inv.total.toFixed(2),
    }));

    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const suffix = period === 'yearly' ? `${year}` : `${year}-${String(month).padStart(2, '0')}`;
    a.href = url;
    a.download = `snapdent-invoices-${period}-${suffix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Invoice CSV report exported');
  };

  const handleDownloadSummaryPDF = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const blob = await downloadInvoiceReportPDF(buildQueryString());
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const suffix = period === 'yearly' ? `${year}` : `${year}-${String(month).padStart(2, '0')}`;
      a.href = url;
      a.download = `SnapDent-Invoice-Report-${suffix}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('PDF summary report downloaded');
    } catch (err) {
      showToast(err.message || 'Failed to generate PDF report', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSingleInvoicePDF = async (inv) => {
    setDownloadingId(inv._id);
    try {
      const blob = await downloadInvoice(inv._id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Invoice-${inv.orderId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err.message || 'Failed to download invoice PDF', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const s = report?.summary || {};
  const yearOptions = report?.availableYears?.length
    ? report.availableYears
    : [now.getFullYear(), now.getFullYear() - 1, now.getFullYear() - 2];

  return (
    <>
      <div className="admin-page-header">
        <div>
          <h1>Invoice Reports</h1>
          <p>Monthly and yearly GST tax invoice register, revenue totals, and accounting exports</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="admin-btn admin-btn--secondary"
            onClick={handleExportCSV}
            disabled={loading || filteredInvoices.length === 0}
          >
            <span className="material-symbols-outlined">table_view</span>
            Export CSV
          </button>
          <button
            type="button"
            className="admin-btn admin-btn--primary"
            onClick={handleDownloadSummaryPDF}
            disabled={loading || downloadingPdf}
          >
            <span className="material-symbols-outlined">{downloadingPdf ? 'sync' : 'picture_as_pdf'}</span>
            {downloadingPdf ? 'Generating PDF...' : 'Download PDF Report'}
          </button>
        </div>
      </div>

      {/* Report Mode & Period Controls */}
      <div className="admin-form-card" style={{ padding: '18px 22px', marginBottom: 24 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <div className="admin-tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`admin-tab ${period === 'monthly' ? 'admin-tab--active' : ''}`}
              onClick={() => setPeriod('monthly')}
            >
              Monthly Report
            </button>
            <button
              type="button"
              className={`admin-tab ${period === 'yearly' ? 'admin-tab--active' : ''}`}
              onClick={() => setPeriod('yearly')}
            >
              Yearly Report
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
            {period === 'monthly' && (
              <div>
                <label className="admin-form-label" style={{ fontSize: 11, marginBottom: 4 }}>Month</label>
                <select
                  className="admin-form-select"
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  style={{ height: 38, minWidth: 140 }}
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="admin-form-label" style={{ fontSize: 11, marginBottom: 4 }}>Year</label>
              <select
                className="admin-form-select"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                style={{ height: 38, minWidth: 100 }}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="admin-form-label" style={{ fontSize: 11, marginBottom: 4 }}>Invoice Filter</label>
              <select
                className="admin-form-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ height: 38, minWidth: 195 }}
              >
                <option value="exclude_cancelled">Active (Excl. Cancelled)</option>
                <option value="paid">Paid Invoices Only</option>
                <option value="delivered">Delivered Only</option>
                <option value="all">All Orders (Incl. Cancelled)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
          Loading {period === 'yearly' ? `Yearly (${year})` : `${MONTHS[month - 1]?.label} ${year}`} invoice report...
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="admin-stats-grid" style={{ marginBottom: 20 }}>
            <div className="admin-stat-card">
              <div className="admin-stat-card__icon admin-stat-card__icon--blue">
                <span className="material-symbols-outlined">receipt_long</span>
              </div>
              <div className="admin-stat-card__info">
                <div className="admin-stat-card__label">Invoices ({report?.label})</div>
                <div className="admin-stat-card__value">{s.totalInvoices || 0}</div>
              </div>
            </div>

            <div className="admin-stat-card">
              <div className="admin-stat-card__icon admin-stat-card__icon--info">
                <span className="material-symbols-outlined">payments</span>
              </div>
              <div className="admin-stat-card__info">
                <div className="admin-stat-card__label">Taxable Value</div>
                <div className="admin-stat-card__value">{formatINR(s.taxableTotal || 0)}</div>
              </div>
            </div>

            <div className="admin-stat-card">
              <div className="admin-stat-card__icon admin-stat-card__icon--warning">
                <span className="material-symbols-outlined">account_balance</span>
              </div>
              <div className="admin-stat-card__info">
                <div className="admin-stat-card__label">Total GST Collected</div>
                <div className="admin-stat-card__value">{formatINR(s.taxTotal || 0)}</div>
              </div>
            </div>

            <div className="admin-stat-card">
              <div className="admin-stat-card__icon admin-stat-card__icon--primary">
                <span className="material-symbols-outlined">trending_up</span>
              </div>
              <div className="admin-stat-card__info">
                <div className="admin-stat-card__label">Grand Invoice Total</div>
                <div className="admin-stat-card__value">{formatINR(s.grossSales || 0)}</div>
              </div>
            </div>
          </div>

          {/* GST & Fee Breakdown Strip */}
          <div
            className="admin-form-card"
            style={{
              padding: '14px 20px',
              marginBottom: 24,
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px 28px',
              fontSize: 13,
              color: '#334155',
            }}
          >
            <span>Paid: <strong style={{ color: '#15803d' }}>{s.paidInvoices || 0}</strong></span>
            <span>Pending: <strong style={{ color: '#b45309' }}>{s.pendingInvoices || 0}</strong></span>
            <span>Cancelled: <strong style={{ color: '#b91c1c' }}>{s.cancelledInvoices || 0}</strong></span>
            <span>CGST: <strong>{formatINR(s.cgstTotal || 0)}</strong></span>
            <span>SGST: <strong>{formatINR(s.sgstTotal || 0)}</strong></span>
            <span>IGST: <strong>{formatINR(s.igstTotal || 0)}</strong></span>
            <span>Shipping: <strong>{formatINR(s.shippingTotal || 0)}</strong></span>
            <span>Gateway Charges: <strong>{formatINR(s.gatewayFeeTotal || 0)}</strong></span>
          </div>

          {/* Yearly Month-by-Month Breakdown Table */}
          {period === 'yearly' && Array.isArray(report?.monthlyBreakdown) && (
            <div className="admin-table-wrap" style={{ marginBottom: 24 }}>
              <div className="admin-table-toolbar">
                <strong style={{ fontSize: 15, color: '#0f172a' }}>
                  {year} — Month-by-Month Summary
                </strong>
                <span style={{ fontSize: 12, color: '#64748b' }}>
                  Click any month to view its detailed invoice list
                </span>
              </div>
              <div className="admin-table-container">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Month</th>
                      <th style={{ textAlign: 'right' }}>Invoices</th>
                      <th style={{ textAlign: 'right' }}>Taxable</th>
                      <th style={{ textAlign: 'right' }}>CGST</th>
                      <th style={{ textAlign: 'right' }}>SGST</th>
                      <th style={{ textAlign: 'right' }}>IGST</th>
                      <th style={{ textAlign: 'right' }}>Shipping</th>
                      <th style={{ textAlign: 'right' }}>Grand Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.monthlyBreakdown.map((m) => (
                      <tr
                        key={m.month}
                        onClick={() => {
                          setMonth(m.month);
                          setPeriod('monthly');
                        }}
                        style={{ cursor: 'pointer' }}
                        title={`Inspect ${m.monthName} ${year} invoices`}
                      >
                        <td style={{ fontWeight: 600, color: '#1A3673' }}>{m.monthName}</td>
                        <td style={{ textAlign: 'right' }}>{m.invoiceCount}</td>
                        <td style={{ textAlign: 'right' }}>{formatINR(m.taxableTotal)}</td>
                        <td style={{ textAlign: 'right' }}>{formatINR(m.cgstTotal)}</td>
                        <td style={{ textAlign: 'right' }}>{formatINR(m.sgstTotal)}</td>
                        <td style={{ textAlign: 'right' }}>{formatINR(m.igstTotal)}</td>
                        <td style={{ textAlign: 'right' }}>{formatINR(m.shippingTotal)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatINR(m.grossSales)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Individual Invoice Register */}
          <div className="admin-table-wrap">
            <div className="admin-table-toolbar">
              <div className="admin-table-search">
                <span className="material-symbols-outlined">search</span>
                <input
                  placeholder="Search by invoice #, buyer, clinic, or GSTIN..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <span style={{ fontSize: 13, color: '#64748b' }}>
                {filteredInvoices.length} {filteredInvoices.length === 1 ? 'invoice' : 'invoices'}
              </span>
            </div>

            <div className="admin-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Invoice / Order</th>
                    <th>Date</th>
                    <th>Buyer / Clinic &amp; GSTIN</th>
                    <th>State</th>
                    <th>Payment</th>
                    <th style={{ textAlign: 'right' }}>Taxable</th>
                    <th style={{ textAlign: 'right' }}>GST</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                    <th style={{ textAlign: 'right' }}>PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={9}>
                        <div className="admin-empty-state">
                          <span className="material-symbols-outlined">receipt_long</span>
                          <h3>No invoices in {report?.label}</h3>
                          <p>Try selecting a different month, year, or invoice filter.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv._id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{inv.orderId}</div>
                          <div style={{ fontSize: 11, color: '#64748b', textTransform: 'capitalize' }}>
                            {inv.status} · {inv.itemsCount} items
                          </div>
                        </td>
                        <td style={{ fontSize: 13, color: '#475569', whiteSpace: 'nowrap' }}>
                          {new Date(inv.createdAt).toLocaleDateString('en-IN')}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{inv.companyName || inv.customerName}</div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            {inv.companyName ? `${inv.customerName} · ` : ''}
                            {inv.buyerGstin ? `GSTIN: ${inv.buyerGstin}` : inv.customerEmail}
                          </div>
                        </td>
                        <td style={{ fontSize: 12, color: '#475569' }}>{inv.placeOfSupply || '—'}</td>
                        <td>
                          <span
                            className={`admin-badge ${
                              inv.paymentStatus === 'paid'
                                ? 'admin-badge--active'
                                : inv.paymentStatus === 'failed'
                                  ? 'admin-badge--danger'
                                  : 'admin-badge--warning'
                            }`}
                          >
                            {(inv.paymentMethod || '').toUpperCase()} · {inv.paymentStatus}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>{formatINR(inv.taxableAmount)}</td>
                        <td style={{ textAlign: 'right', fontSize: 12 }}>
                          <div>{formatINR(inv.tax)}</div>
                          {inv.igstTotal > 0 ? (
                            <div style={{ fontSize: 10, color: '#64748b' }}>IGST</div>
                          ) : inv.cgstTotal > 0 || inv.sgstTotal > 0 ? (
                            <div style={{ fontSize: 10, color: '#64748b' }}>CGST+SGST</div>
                          ) : null}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatINR(inv.total)}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="admin-btn admin-btn--secondary admin-btn--sm"
                            onClick={() => handleSingleInvoicePDF(inv)}
                            disabled={downloadingId === inv._id}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                              {downloadingId === inv._id ? 'sync' : 'download'}
                            </span>
                            PDF
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {toast && (
        <div className={`admin-toast admin-toast--${toast.type}`}>
          <span className="material-symbols-outlined">
            {toast.type === 'error' ? 'error' : 'check_circle'}
          </span>
          {toast.msg}
        </div>
      )}
    </>
  );
}
