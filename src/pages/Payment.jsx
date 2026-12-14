import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CheckoutStepper from '../components/CheckoutStepper';
import { useAuth } from '../context/AuthContext';
import { getCart } from '../api/cart';
import { createOrder, getPaymentConfig, verifyPayment } from '../api/orders';
import { useStore, updateStore } from '../store';
import { formatINR } from '../utils/format';
import { loadRazorpay } from '../utils/razorpay';
import { calculateGatewayFee, computeCheckoutSummary, round2 } from '../utils/gst';
import GstSummaryRows from '../components/GstSummaryRows';
import './Checkout.css';

export default function Payment() {
  const store = useStore();
  const appliedDiscount = store.appliedDiscount;
  const { isAuthenticated, user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [shippingAddress, setShippingAddress] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [paymentConfig, setPaymentConfig] = useState({
    customerPaysGatewayFee: true,
    gatewayFeePercent: 2.36,
    razorpayEnabled: true,
    codEnabled: true,
    freeShippingThreshold: store.paymentConfig?.freeShippingThreshold ?? 500,
    flatShippingFee: store.paymentConfig?.flatShippingFee ?? 50,
  });
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/login?redirect=/payment');
      return;
    }

    const saved = localStorage.getItem('snapdent_shipping');
    if (!saved) {
      navigate('/shipping');
      return;
    }
    setShippingAddress(JSON.parse(saved));

    getPaymentConfig()
      .then((res) => {
        if (res?.config) {
          setPaymentConfig(res.config);
          if (res.config.codEnabled === false && res.config.razorpayEnabled !== false) {
            setPaymentMethod((prev) => (prev === 'cod' ? 'upi' : prev));
          }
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
    }).catch(() => navigate('/cart'));
  }, [isAuthenticated, authLoading, navigate]);

  const {
    subtotal,
    shipping,
    discountAmount,
    taxSummary,
    total: amountBeforeFee,
  } = computeCheckoutSummary({
    cartItems,
    storeProducts: store.products || [],
    appliedDiscount,
    customerState: shippingAddress?.state,
    freeShippingThreshold: paymentConfig.freeShippingThreshold,
    flatShippingFee: paymentConfig.flatShippingFee,
  });

  const { gatewayFee, gatewayFeePercent } = calculateGatewayFee({
    amountBeforeFee,
    paymentMethod,
    customerPaysGatewayFee: paymentConfig.customerPaysGatewayFee,
    gatewayFeePercent: paymentConfig.gatewayFeePercent,
  });

  const total = round2(amountBeforeFee + gatewayFee);

  const handlePlaceOrder = async () => {
    setError('');
    setProcessing(true);

    try {
      const items = cartItems.map(i => ({
        product: i.id,
        qty: i.qty,
        variant: i.variant || '',
        note: i.note || '',
      }));
      const res = await createOrder({ 
        items, 
        shippingAddress, 
        paymentMethod,
        discountAmount,
        discountCode: appliedDiscount?.code
      });

      if (paymentMethod === 'cod') {
        updateStore('cart', []);
        navigate('/order-success', { state: { orderId: res.order._id } });
        return;
      }

      updateStore('cart', []);

      const rzpOrderId = res.razorpayOrder?.id || res.razorpayOrder?.order_id;
      const razorpayKeyId = res.razorpayKeyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
      if (!rzpOrderId || !razorpayKeyId) {
        throw new Error('Razorpay payment configuration missing on server');
      }

      const resLoaded = await loadRazorpay();
      if (!resLoaded || !window.Razorpay) {
        throw new Error('Razorpay checkout SDK failed to load. Please check your internet connection.');
      }

      const options = {
        key: razorpayKeyId,
        amount: res.razorpayOrder.amount,
        currency: res.razorpayOrder.currency || 'INR',
        name: 'SnapDent India',
        description: `Order ${res.order.orderId}`,
        order_id: rzpOrderId,
        handler: async function (response) {
          try {
            await verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              orderId: res.order.orderId
            });
            navigate('/order-success', { state: { orderId: res.order._id } });
          } catch (err) {
            setError(err.message || 'Payment verification failed.');
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: function () {
            setProcessing(false);
            setError('Payment cancelled. Your order has been saved — you can complete payment anytime from My Orders.');
          }
        },
        prefill: {
          name: user?.name,
          email: user?.email,
          contact: shippingAddress?.phone
        },
        theme: {
          color: '#E31E24'
        }
      };

      const paymentObject = new window.Razorpay(options);
      paymentObject.on('payment.failed', function (response) {
        setError(response?.error?.description || response?.error?.reason || 'Payment failed. Please try again.');
        setProcessing(false);
      });
      paymentObject.open();

    } catch (err) {
      setError(err.message || 'Failed to place order');
      setProcessing(false);
    }
  };

  if (loading) return <div style={{ textAlign: 'center', padding: '100px 0' }}>Loading payment...</div>;

  return (
    <main className="checkout-page container-max section-gap animate-fade-in-up">
      <CheckoutStepper current={2} />

      <div className="checkout-layout">
        <div className="checkout-form-wrap card-elevated">
          <h2 className="checkout-title">Payment Method</h2>

          {error && <div style={{ background: '#fee2e2', color: '#dc2626', padding: '12px 16px', borderRadius: 8, marginBottom: 20 }}>{error}</div>}

          <div className="payment-methods">
            {[
              ...(paymentConfig.razorpayEnabled !== false
                ? [
                    { id: 'card', label: 'Credit / Debit Card (Razorpay)', icon: 'credit_card', isOnline: true },
                    { id: 'upi', label: 'UPI Payment', icon: 'qr_code_2', isOnline: true },
                    { id: 'netbanking', label: 'Net Banking', icon: 'account_balance', isOnline: true },
                  ]
                : []),
              ...(paymentConfig.codEnabled !== false
                ? [{ id: 'cod', label: 'Cash on Delivery', icon: 'payments', isOnline: false }]
                : []),
            ].map(m => (
              <label key={m.id} className="payment-method card" style={{ justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <input 
                    type="radio" 
                    name="payment" 
                    checked={paymentMethod === m.id} 
                    onChange={() => setPaymentMethod(m.id)} 
                  />
                  <span className="material-symbols-outlined payment-method-icon">{m.icon}</span>
                  <span className="payment-method-label">{m.label}</span>
                </div>
                {m.isOnline && paymentConfig.customerPaysGatewayFee && paymentConfig.gatewayFeePercent > 0 ? (
                  <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>
                    +{paymentConfig.gatewayFeePercent}% Gateway Fee
                  </span>
                ) : (
                  <span style={{ fontSize: 12, color: '#15803d', fontWeight: 500 }}>
                    No Gateway Fee
                  </span>
                )}
              </label>
            ))}
          </div>

          <div className="checkout-actions" style={{ marginTop: 32 }}>
            <Link to="/shipping" className="btn btn-ghost" disabled={processing}>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>arrow_back</span>
              Back to Shipping
            </Link>
            <button onClick={handlePlaceOrder} className="btn btn-primary" disabled={processing || cartItems.length === 0}>
              {processing ? 'Processing...' : 'Place Order securely'}
            </button>
          </div>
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
          <div className="summary-row"><span className="summary-label">Shipping</span><span className="summary-value free-shipping-text">{shipping === 0 ? 'Free' : formatINR(shipping)}</span></div>
          <GstSummaryRows taxSummary={taxSummary} />
          {gatewayFee > 0 && (
            <div className="summary-row">
              <span className="summary-label">Payment Gateway Charges ({gatewayFeePercent}%)</span>
              <span className="summary-value">{formatINR(gatewayFee)}</span>
            </div>
          )}
          <div className="summary-divider" />
          <div className="summary-row summary-total"><span>Total</span><span>{formatINR(total)}</span></div>
        </aside>
      </div>
    </main>
  );
}
