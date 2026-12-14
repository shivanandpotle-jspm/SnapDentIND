import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CheckoutStepper from '../components/CheckoutStepper';
import { useAuth } from '../context/AuthContext';
import { getCart } from '../api/cart';
import { getPaymentConfig } from '../api/orders';
import { updateStore, useStore } from '../store';
import { formatINR } from '../utils/format';
import { INDIAN_STATES, computeCheckoutSummary, getStateCode } from '../utils/gst';
import GstSummaryRows from '../components/GstSummaryRows';
import './Checkout.css';

export default function Shipping() {
  const store = useStore();
  const appliedDiscount = store.appliedDiscount;
  const { isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [shippingConfig, setShippingConfig] = useState({
    freeShippingThreshold: store.paymentConfig?.freeShippingThreshold ?? 500,
    flatShippingFee: store.paymentConfig?.flatShippingFee ?? 50,
  });
  
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    companyName: '',
    gstin: '',
    street: '',
    city: '',
    postalCode: '',
    state: 'Maharashtra',
    phone: ''
  });

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/login?redirect=/shipping');
      return;
    }

    const saved = localStorage.getItem('snapdent_shipping');
    if (saved) {
      setFormData(JSON.parse(saved));
    }

    getPaymentConfig()
      .then((res) => {
        if (res?.config) {
          setShippingConfig({
            freeShippingThreshold: Number(res.config.freeShippingThreshold ?? 500),
            flatShippingFee: Number(res.config.flatShippingFee ?? 50),
          });
          updateStore('paymentConfig', { ...(store.paymentConfig || {}), ...res.config });
        }
      })
      .catch(() => {});

    getCart().then(data => {
      if (data.cart.length === 0) {
        navigate('/cart');
      } else {
        setCartItems(data.cart);
      }
      setLoading(false);
    }).catch(() => {
      navigate('/cart');
    });
  }, [isAuthenticated, authLoading, navigate]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      ...formData,
      gstin: String(formData.gstin || '').trim().toUpperCase(),
      stateCode: getStateCode(formData.state),
    };
    localStorage.setItem('snapdent_shipping', JSON.stringify(payload));
    navigate('/payment');
  };

  const {
    subtotal,
    shipping,
    discountAmount,
    taxSummary,
    total,
  } = computeCheckoutSummary({
    cartItems,
    storeProducts: store.products || [],
    appliedDiscount,
    customerState: formData.state,
    freeShippingThreshold: shippingConfig.freeShippingThreshold,
    flatShippingFee: shippingConfig.flatShippingFee,
  });

  if (loading) return <div style={{ textAlign: 'center', padding: '100px 0' }}>Loading checkout...</div>;

  return (
    <main className="checkout-page container-max section-gap animate-fade-in-up">
      <CheckoutStepper current={1} />

      <div className="checkout-layout">
        <div className="checkout-form-wrap card-elevated">
          <h2 className="checkout-title">Shipping Address</h2>
          <form onSubmit={handleSubmit} className="checkout-form">
            <div className="checkout-form-row">
              <div className="contact-field">
                <label className="sidebar-label">First Name</label>
                <input type="text" className="input-field" placeholder="John" required 
                  value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} />
              </div>
              <div className="contact-field">
                <label className="sidebar-label">Last Name</label>
                <input type="text" className="input-field" placeholder="Doe" required 
                  value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} />
              </div>
            </div>
            <div className="checkout-form-row">
              <div className="contact-field">
                <label className="sidebar-label">Clinic / Company Name (Optional)</label>
                <input type="text" className="input-field" placeholder="e.g. Smile Care Dental"
                  value={formData.companyName || ''} onChange={e => setFormData({...formData, companyName: e.target.value})} />
              </div>
              <div className="contact-field">
                <label className="sidebar-label">Buyer GSTIN (Optional)</label>
                <input type="text" className="input-field" placeholder="15-digit GSTIN" maxLength={15}
                  value={formData.gstin || ''} onChange={e => setFormData({...formData, gstin: e.target.value.toUpperCase()})} />
              </div>
            </div>
            <div className="contact-field">
              <label className="sidebar-label">Street Address</label>
              <input type="text" className="input-field" placeholder="123 Main St" required 
                value={formData.street} onChange={e => setFormData({...formData, street: e.target.value})} />
            </div>
            <div className="checkout-form-row">
              <div className="contact-field">
                <label className="sidebar-label">City</label>
                <input type="text" className="input-field" placeholder="Mumbai" required 
                  value={formData.city} onChange={e => setFormData({...formData, city: e.target.value})} />
              </div>
              <div className="contact-field">
                <label className="sidebar-label">Postal Code</label>
                <input type="text" className="input-field" placeholder="400001" required 
                  value={formData.postalCode} onChange={e => setFormData({...formData, postalCode: e.target.value})} />
              </div>
            </div>
            <div className="checkout-form-row">
              <div className="contact-field">
                <label className="sidebar-label">State</label>
                <select className="input-field" value={formData.state} onChange={e => setFormData({...formData, state: e.target.value})}>
                  {INDIAN_STATES.map((s) => (
                    <option key={s.code} value={s.name}>{s.name} ({s.code})</option>
                  ))}
                </select>
              </div>
              <div className="contact-field">
                <label className="sidebar-label">Phone</label>
                <input type="tel" className="input-field" placeholder="+91 xxxxxxxxxx" required 
                  value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
              </div>
            </div>
            <div className="checkout-actions">
              <Link to="/cart" className="btn btn-ghost">
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>arrow_back</span>
                Back to Cart
              </Link>
              <button type="submit" className="btn btn-primary">Continue to Payment</button>
            </div>
          </form>
        </div>

        <aside className="checkout-summary card-elevated">
          <h3 className="summary-title">Order Summary</h3>
          {cartItems.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16, paddingBottom: 14, borderBottom: '1px solid var(--outline-variant)' }}>
              {cartItems.map(item => (
                <div key={item.cartItemId || item.id} style={{ fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontWeight: 600, color: 'var(--on-surface)' }}>{item.name} × {item.qty}</span>
                    <span style={{ fontWeight: 600 }}>{formatINR(item.price * item.qty)}</span>
                  </div>
                  {item.variant && <div style={{ fontSize: 12, color: 'var(--primary)' }}>Option: {item.variant}</div>}
                  {item.note && (
                    <div style={{ fontSize: 12, color: '#1e3a8a', background: '#eff6ff', padding: '4px 8px', borderRadius: 4, marginTop: 4 }}>
                      <strong>Note:</strong> {item.note}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="summary-row"><span className="summary-label">Subtotal</span><span className="summary-value">{formatINR(subtotal)}</span></div>
          {appliedDiscount && (
            <div className="summary-row" style={{ color: 'var(--primary)' }}>
              <span className="summary-label">Discount ({appliedDiscount.code})</span>
              <span className="summary-value">-{formatINR(discountAmount)}</span>
            </div>
          )}
          <div className="summary-row"><span className="summary-label">Shipping</span><span className="summary-value">
            {shipping === 0 ? <span className="free-shipping-text">Free</span> : formatINR(shipping)}
          </span></div>
          <GstSummaryRows taxSummary={taxSummary} />
          <div className="summary-divider" />
          <div className="summary-row summary-total"><span>Total</span><span>{formatINR(total)}</span></div>
        </aside>
      </div>
    </main>
  );
}
