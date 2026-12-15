import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getAllOrders, updateOrderStatus as updateOrderStatusApi } from '../api/orders';
import { getBlob } from '../api/client';
import { formatINR, formatPaymentInfo } from '../utils/format';

const STATUS_OPTIONS = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [viewOrder, setViewOrder] = useState(null);
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchOrders();
  }, []);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const data = await getAllOrders();
      const mappedOrders = data.orders.map(o => ({
        id: o.orderId,
        _id: o._id,
        customer: o.user?.name || o.shippingAddress?.firstName + ' ' + o.shippingAddress?.lastName,
        email: o.user?.email || 'N/A',
        items: o.items,
        subtotal: o.subtotal,
        discount: o.discount || 0,
        shipping: o.shipping || 0,
        cgstTotal: o.cgstTotal || 0,
        sgstTotal: o.sgstTotal || 0,
        igstTotal: o.igstTotal || 0,
        tax: o.tax || 0,
        gatewayFee: o.gatewayFee || 0,
        gatewayFeePercent: o.gatewayFeePercent || 0,
        total: o.total,
        paymentMethod: o.paymentMethod || 'cod',
        paymentStatus: o.paymentStatus || 'pending',
        razorpayPaymentId: o.razorpayPaymentId || '',
        razorpayOrderId: o.razorpayOrderId || '',
        status: o.status,
        date: new Date(o.createdAt).toLocaleDateString(),
        companyName: o.shippingAddress?.companyName || '',
        buyerGstin: o.shippingAddress?.gstin || '',
        placeOfSupply: o.placeOfSupply || o.shippingAddress?.state || '',
        address: o.shippingAddress ? `${o.shippingAddress.city}, ${o.shippingAddress.state}` : 'N/A'
      }));
      setOrders(mappedOrders);
    } catch (err) {
      showToast('Failed to load orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  const filtered = orders.filter(o => {
    const matchSearch = !search || o.id.toLowerCase().includes(search.toLowerCase()) || o.customer.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'All' || o.status === statusFilter.toLowerCase();
    return matchSearch && matchStatus;
  });

  const updateStatus = async (orderId, newStatus) => {
    try {
      const orderToUpdate = orders.find(o => o.id === orderId);
      await updateOrderStatusApi(orderToUpdate._id, newStatus.toLowerCase());
      
      const updatedOrders = orders.map(o => o.id === orderId ? { ...o, status: newStatus.toLowerCase() } : o);
      setOrders(updatedOrders);
      if (viewOrder?.id === orderId) setViewOrder(prev => ({ ...prev, status: newStatus.toLowerCase() }));
      showToast(`Order ${orderId} → ${newStatus}`, 'success');
    } catch (err) {
      showToast('Failed to update status', 'error');
    }
  };

  const showToast = (msg, type) => { setToast({ msg, type }); setTimeout(() => setToast(null), 3000); };

  const statusCls = (s) => {
    const m = { delivered: 'active', confirmed: 'confirmed', processing: 'info', shipped: 'primary', pending: 'warning', cancelled: 'danger' };
    return m[s] || 'inactive';
  };

  const getStatusStyle = (s) => {
    switch (s) {
      case 'pending': return { backgroundColor: '#fffbeb', color: '#b45309' }; // faint amber
      case 'confirmed': return { backgroundColor: '#ecfdf5', color: '#047857' }; // faint emerald
      case 'processing': return { backgroundColor: '#eff6ff', color: '#1d4ed8' }; // faint blue
      case 'shipped': return { backgroundColor: '#f5f3ff', color: '#6d28d9' }; // faint purple
      case 'delivered': return { backgroundColor: '#f0fdf4', color: '#15803d' }; // faint green
      case 'cancelled': return { backgroundColor: '#fef2f2', color: '#b91c1c' }; // faint red
      default: return { backgroundColor: '#f8fafc', color: '#334155' };
    }
  };

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center' }}>Loading orders...</div>;
  }

  // Order Detail View
  if (viewOrder) {
    return (
      <>
        <div className="admin-page-header">
          <div>
            <h1>Order {viewOrder.id}</h1>
            <p>Placed on {viewOrder.date} by {viewOrder.customer}</p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="admin-btn admin-btn--secondary"
              onClick={() => {
                getBlob(`/orders/${viewOrder._id}/invoice`)
                  .then((blob) => {
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `Invoice-${viewOrder.id}.pdf`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    window.URL.revokeObjectURL(url);
                  })
                  .catch(() => showToast('Failed to download invoice', 'error'));
              }}
            >
              <span className="material-symbols-outlined">download</span> Tax Invoice PDF
            </button>
            <button className="admin-btn admin-btn--secondary" onClick={() => setViewOrder(null)}>
              <span className="material-symbols-outlined">arrow_back</span> Back to Orders
            </button>
          </div>
        </div>

        <div className="admin-grid-layout" style={{ alignItems: 'start' }}>
          <div>
            <div className="admin-form-card">
              <h3>Order Items</h3>
              <div className="admin-table-container">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th style={{ textAlign: 'right' }}>Qty</th>
                      <th style={{ textAlign: 'right' }}>Price</th>
                      <th style={{ textAlign: 'right' }}>Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewOrder.items.map((item, i) => (
                      <tr key={i}>
                        <td>
                          <div className="admin-product-cell">
                            {item.image ? <img src={item.image} alt={item.name} className="admin-product-thumb" /> : <div className="admin-product-thumb" style={{ background: '#eee' }} />}
                            <div>
                              <div className="admin-product-cell__name">{item.name}</div>
                              {(item.hsnCode || item.gstRate > 0) && (
                                <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                                  {item.hsnCode ? `HSN: ${item.hsnCode}` : ''}{item.hsnCode && item.gstRate > 0 ? ' • ' : ''}{item.gstRate > 0 ? `GST: ${item.gstRate}%` : ''}
                                </div>
                              )}
                              {item.variant && <div style={{ fontSize: 12, color: 'var(--primary)', marginTop: 2, fontWeight: 600 }}>Option: {item.variant}</div>}
                              {item.note && (
                                <div style={{
                                  marginTop: 6, padding: '6px 10px', borderRadius: 6,
                                  background: '#eff6ff', border: '1px solid #bfdbfe',
                                  color: '#1e3a8a', fontSize: 12.5, lineHeight: 1.4, maxWidth: 360
                                }}>
                                  <strong>Customer Note:</strong> {item.note}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }}>{item.qty}</td>
                        <td style={{ textAlign: 'right' }}>{formatINR(item.price)}</td>
                        <td style={{ fontWeight: 700, textAlign: 'right' }}>{formatINR(item.price * item.qty)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ padding: '16px 24px 0', borderTop: '1px solid var(--admin-border-light)', marginTop: '16px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, fontSize: 14 }}>
                <div>Subtotal: <strong>{formatINR(viewOrder.subtotal ?? viewOrder.total)}</strong></div>
                {viewOrder.discount > 0 && <div style={{ color: 'var(--primary)' }}>Discount: <strong>-{formatINR(viewOrder.discount)}</strong></div>}
                {viewOrder.cgstTotal > 0 && <div>CGST: <strong>{formatINR(viewOrder.cgstTotal)}</strong></div>}
                {viewOrder.sgstTotal > 0 && <div>SGST: <strong>{formatINR(viewOrder.sgstTotal)}</strong></div>}
                {viewOrder.igstTotal > 0 && <div>IGST: <strong>{formatINR(viewOrder.igstTotal)}</strong></div>}
                {viewOrder.shipping > 0 && <div>Shipping: <strong>{formatINR(viewOrder.shipping)}</strong></div>}
                {viewOrder.gatewayFee > 0 && (
                  <div>Payment Gateway Charges ({viewOrder.gatewayFeePercent || 2.36}%): <strong>{formatINR(viewOrder.gatewayFee)}</strong></div>
                )}
                <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
                  Total: {formatINR(viewOrder.total)}
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="admin-form-card">
              <h3>Order Status</h3>
              <div style={{ marginBottom: 16 }}>
                <span className={`admin-badge admin-badge--${statusCls(viewOrder.status)}`} style={{ fontSize: 14, padding: '6px 14px', textTransform: 'capitalize' }}>
                  {viewOrder.status}
                </span>
              </div>
              <div className="admin-form-group">
                <label className="admin-form-label">Update Status</label>
                <select className="admin-form-select" value={viewOrder.status} onChange={e => updateStatus(viewOrder.id, e.target.value)} style={{ textTransform: 'capitalize', fontWeight: 600, ...getStatusStyle(viewOrder.status) }}>
                  {STATUS_OPTIONS.map(s => <option key={s} value={s} style={getStatusStyle(s)}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="admin-form-card">
              <h3>Customer</h3>
              <div style={{ fontSize: 14 }}>
                <p style={{ fontWeight: 600, margin: '0 0 4px' }}>{viewOrder.customer}</p>
                {viewOrder.companyName && <p style={{ color: '#0f172a', margin: '0 0 4px', fontSize: 13 }}>{viewOrder.companyName}</p>}
                {viewOrder.buyerGstin && <p style={{ color: '#475569', margin: '0 0 4px', fontSize: 12.5 }}>GSTIN: {viewOrder.buyerGstin}</p>}
                <p style={{ color: '#64748b', margin: '0 0 4px' }}>{viewOrder.email}</p>
                <p style={{ color: '#64748b', margin: 0 }}>{viewOrder.address}</p>
              </div>
            </div>

            <div className="admin-form-card">
              <h3>Payment Details</h3>
              {(() => {
                const pay = formatPaymentInfo(viewOrder);
                return (
                  <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: '#64748b' }}>Status</span>
                      <span
                        style={{
                          ...pay.pillStyle,
                          padding: '3px 10px',
                          borderRadius: 9999,
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        {pay.isPaid ? 'Payment Received (Paid)' : pay.isCod ? 'COD — Pay on Delivery' : pay.statusLabel}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>Method</span>
                      <strong>{pay.methodLabel}</strong>
                    </div>
                    {viewOrder.razorpayPaymentId && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ color: '#64748b' }}>Razorpay ID</span>
                        <code style={{ fontSize: 11.5, color: '#0f172a', background: '#f1f5f9', padding: '2px 6px', borderRadius: 4 }}>
                          {viewOrder.razorpayPaymentId}
                        </code>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="admin-form-card">
              <h3>Order Info</h3>
              <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Order ID</span><strong>{viewOrder.id}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Date</span><strong>{viewOrder.date}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Items</span><strong>{viewOrder.items.length}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: '#64748b' }}>Total</span><strong>{formatINR(viewOrder.total)}</strong></div>
              </div>
            </div>

            {viewOrder.items.some(i => i.note) && (
              <div className="admin-form-card">
                <h3>Customer Product Notes</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {viewOrder.items.filter(i => i.note).map((item, idx) => (
                    <div key={idx} style={{
                      padding: '10px 12px', borderRadius: 8,
                      background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: 13
                    }}>
                      <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>{item.name} (×{item.qty})</div>
                      <div style={{ color: '#1e3a8a', lineHeight: 1.4 }}>{item.note}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {toast && <div className={`admin-toast admin-toast--${toast.type}`}><span className="material-symbols-outlined">check_circle</span>{toast.msg}</div>}
      </>
    );
  }

  // Orders List View
  return (
    <>
      <div className="admin-page-header">
        <div>
          <h1>Orders</h1>
          <p>View and manage customer orders</p>
        </div>
        <Link to="/admin/reports" className="admin-btn admin-btn--secondary">
          <span className="material-symbols-outlined">summarize</span>
          Monthly &amp; Yearly Invoice Reports
        </Link>
      </div>

      <div className="admin-tabs">
        {['All', ...STATUS_OPTIONS].map(s => (
          <button key={s} className={`admin-tab ${statusFilter.toLowerCase() === s.toLowerCase() ? 'admin-tab--active' : ''}`} onClick={() => setStatusFilter(s)} style={{ textTransform: 'capitalize' }}>
            {s} {s !== 'All' && `(${orders.filter(o => o.status === s).length})`}
          </button>
        ))}
      </div>

      <div className="admin-table-wrap">
        <div className="admin-table-toolbar">
          <div className="admin-table-search">
            <span className="material-symbols-outlined">search</span>
            <input placeholder="Search orders..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <span style={{ fontSize: 13, color: '#64748b' }}>{filtered.length} orders</span>
        </div>
        <div className="admin-table-container">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Items</th>
                <th>Payment</th>
                <th>Total</th>
                <th>Date</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={8}>
                  <div className="admin-empty-state">
                    <span className="material-symbols-outlined">receipt_long</span>
                    <h3>No orders found</h3>
                    <p>Try a different search or filter</p>
                  </div>
                </td></tr>
              ) : filtered.map(o => (
                <tr key={o.id}>
                  <td style={{ fontWeight: 700 }}>{o.id}</td>
                  <td>
                    <div>{o.customer}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{o.email}</div>
                  </td>
                  <td>
                    <div>{o.items.length} items</div>
                    {o.items.some(i => i.note) && (
                      <span className="admin-badge admin-badge--info" style={{ marginTop: 4, display: 'inline-block', fontSize: 11 }}>
                        Has Note
                      </span>
                    )}
                  </td>
                  <td>
                    {(() => {
                      const pay = formatPaymentInfo(o);
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                          <span
                            style={{
                              ...pay.pillStyle,
                              fontSize: 11,
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 9999,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {pay.statusLabel}
                          </span>
                          <span style={{ fontSize: 11, color: '#64748b' }}>{pay.shortMethod}</span>
                        </div>
                      );
                    })()}
                  </td>
                  <td style={{ fontWeight: 600 }}>{formatINR(o.total)}</td>
                  <td style={{ color: '#64748b', fontSize: 13 }}>{o.date}</td>
                  <td>
                    <select
                      className="admin-form-select"
                      style={{ width: 'auto', padding: '4px 8px', fontSize: 12, height: 30, fontWeight: 700, textTransform: 'capitalize', border: 'none', ...getStatusStyle(o.status) }}
                      value={o.status}
                      onChange={e => updateStatus(o.id, e.target.value)}
                    >
                      {STATUS_OPTIONS.map(s => <option key={s} value={s} style={{ fontWeight: 600, ...getStatusStyle(s) }}>{s}</option>)}
                    </select>
                  </td>
                  <td>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button className="admin-btn admin-btn--secondary admin-btn--sm" onClick={() => setViewOrder(o)}>
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>visibility</span> View
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {toast && <div className={`admin-toast admin-toast--${toast.type}`}><span className="material-symbols-outlined">check_circle</span>{toast.msg}</div>}
    </>
  );
}
