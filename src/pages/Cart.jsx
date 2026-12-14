import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CheckoutStepper from '../components/CheckoutStepper';
import { useAuth } from '../context/AuthContext';
import { getCart, updateCartItem, removeFromCart } from '../api/cart';
import { getPaymentConfig } from '../api/orders';
import { updateStore, useStore } from '../store';
import { formatINR } from '../utils/format';
import { computeCheckoutSummary, getSavedShippingState } from '../utils/gst';
import GstSummaryRows from '../components/GstSummaryRows';
import './Cart.css';

export default function Cart() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const store = useStore();
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [promoCode, setPromoCode] = useState('');
  const appliedDiscount = store.appliedDiscount;
  const [promoError, setPromoError] = useState('');
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [shippingConfig, setShippingConfig] = useState({
    freeShippingThreshold: store.paymentConfig?.freeShippingThreshold ?? 500,
    flatShippingFee: store.paymentConfig?.flatShippingFee ?? 50,
  });

  useEffect(() => {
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
  }, []);

  const handleApplyPromo = () => {
    if (!promoCode.trim()) return;
    const found = store.discounts?.find(d => d.code === promoCode.toUpperCase() && d.status === 'Active');
    if (found) {
      updateStore('appliedDiscount', found);
      setPromoError('');
    } else {
      updateStore('appliedDiscount', null);
      setPromoError('Invalid or expired promo code');
    }
  };

  useEffect(() => {
    if (authLoading) return;

    if (!isAuthenticated) {
      setCartItems(store.cart || []);
      setLoading(false);
      return;
    }

    const fetchCart = async () => {
      try {
        const data = await getCart();
        setCartItems(data.cart);
        updateStore('cart', data.cart);
      } catch (err) {
        setError(err.message || 'Failed to load cart');
      } finally {
        setLoading(false);
      }
    };
    fetchCart();
  }, [isAuthenticated, authLoading]);

  const updateQty = async (cartItemId, delta) => {
    const item = cartItems.find(i => String(i.cartItemId) === String(cartItemId));
    if (!item) return;
    const newQty = Math.max(1, item.qty + delta);

    const updatedList = cartItems.map(i =>
      String(i.cartItemId) === String(cartItemId) ? { ...i, qty: newQty } : i
    );
    setCartItems(updatedList);
    updateStore('cart', updatedList);

    if (!isAuthenticated) return;

    try {
      const data = await updateCartItem(cartItemId, newQty);
      setCartItems(data.cart);
      updateStore('cart', data.cart);
    } catch (err) {
      const data = await getCart();
      setCartItems(data.cart);
    }
  };

  const removeItem = async (cartItemId) => {
    const updatedList = cartItems.filter(i => String(i.cartItemId) !== String(cartItemId));
    setCartItems(updatedList);
    updateStore('cart', updatedList);

    if (!isAuthenticated) return;

    try {
      const data = await removeFromCart(cartItemId);
      setCartItems(data.cart);
      updateStore('cart', data.cart);
    } catch (err) {
      const data = await getCart();
      setCartItems(data.cart);
    }
  };

  const saveItemNote = async (cartItemId) => {
    const cleanNote = noteDraft.trim();
    const updatedList = cartItems.map(i =>
      String(i.cartItemId) === String(cartItemId) ? { ...i, note: cleanNote } : i
    );
    setCartItems(updatedList);
    updateStore('cart', updatedList);
    setEditingNoteId(null);

    if (!isAuthenticated) return;

    try {
      const data = await updateCartItem(cartItemId, undefined, cleanNote);
      setCartItems(data.cart);
      updateStore('cart', data.cart);
    } catch (err) {
      const data = await getCart();
      setCartItems(data.cart);
    }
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
    customerState: getSavedShippingState(),
    freeShippingThreshold: shippingConfig.freeShippingThreshold,
    flatShippingFee: shippingConfig.flatShippingFee,
  });

  if (loading || authLoading) {
    return (
      <main className="cart-page container-max section-gap">
        <div style={{ textAlign: 'center', padding: '100px 0' }}>Loading cart...</div>
      </main>
    );
  }

  return (
    <main className="cart-page container-max section-gap animate-fade-in-up">
      <CheckoutStepper current={0} />

      <div className="cart-layout">
        {/* Items */}
        <div className="cart-items-section">
          <div className="cart-header">
            <h1 className="cart-title">Your Cart</h1>
            <span className="cart-count">{cartItems.length} items</span>
          </div>

          {cartItems.length === 0 ? (
            <div className="cart-empty card-elevated">
              <div className="cart-empty-icon">
                <span className="material-symbols-outlined">remove_shopping_cart</span>
              </div>
              <h3>Your cart is feeling light</h3>
              <p>Explore our premium dental components to fill it up.</p>
              <Link to="/shop" className="btn btn-primary" style={{ marginTop: 16 }}>Explore Products</Link>
            </div>
          ) : (
            <div className="cart-item-list">
              {cartItems.map(item => (
                <div key={item.cartItemId} className="cart-item-card card">
                  <Link to={`/product/${item.id}`} className="cart-item-image-wrapper">
                    <img src={item.image} alt={item.name} />
                  </Link>
                  
                  <div className="cart-item-details">
                    <div className="cart-item-top">
                      <div>
                        <span className="cart-item-category">{item.category}</span>
                        <Link to={`/product/${item.id}`} className="cart-item-name">{item.name}</Link>
                        {item.variant && <p className="cart-item-meta" style={{ color: 'var(--primary)', fontWeight: 600 }}>Option: {item.variant}</p>}
                        <p className="cart-item-meta">Material: {item.material}</p>

                        {editingNoteId === item.cartItemId ? (
                          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <textarea
                              rows={2}
                              maxLength={500}
                              value={noteDraft}
                              onChange={e => setNoteDraft(e.target.value)}
                              placeholder="Enter product note or specification..."
                              style={{
                                width: '100%', padding: '8px 10px', borderRadius: 8,
                                border: '1px solid var(--primary)', fontSize: 13, fontFamily: 'inherit', resize: 'vertical'
                              }}
                            />
                            <div style={{ display: 'flex', gap: 8 }}>
                              <button
                                type="button"
                                onClick={() => saveItemNote(item.cartItemId)}
                                style={{
                                  padding: '4px 12px', fontSize: 12, fontWeight: 600, borderRadius: 6,
                                  background: 'var(--primary)', color: '#fff', border: 'none', cursor: 'pointer'
                                }}
                              >
                                Save Note
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingNoteId(null)}
                                style={{
                                  padding: '4px 10px', fontSize: 12, fontWeight: 600, borderRadius: 6,
                                  background: '#f1f5f9', color: '#475569', border: 'none', cursor: 'pointer'
                                }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ marginTop: 8 }}>
                            {item.note ? (
                              <div style={{
                                display: 'inline-flex', alignItems: 'center', gap: 8,
                                background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a',
                                padding: '5px 10px', borderRadius: 6, fontSize: 12.5, lineHeight: 1.4
                              }}>
                                <span className="material-symbols-outlined" style={{ fontSize: 15 }}>sticky_note_2</span>
                                <span><strong>Note:</strong> {item.note}</span>
                                <button
                                  type="button"
                                  onClick={() => { setEditingNoteId(item.cartItemId); setNoteDraft(item.note); }}
                                  style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, fontSize: 11.5, cursor: 'pointer', padding: 0 }}
                                >
                                  Edit
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => { setEditingNoteId(item.cartItemId); setNoteDraft(''); }}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 4,
                                  background: 'none', border: 'none', color: '#64748b', fontSize: 12, cursor: 'pointer', padding: 0
                                }}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>add_comment</span>
                                Add Note
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <span className="cart-item-price-unit">{formatINR(item.price)}</span>
                    </div>

                    <div className="cart-item-actions">
                      <div className="qty-control">
                        <button className="qty-btn" onClick={() => updateQty(item.cartItemId, -1)} aria-label="Decrease quantity">
                          <span className="material-symbols-outlined">remove</span>
                        </button>
                        <span className="qty-display">{item.qty}</span>
                        <button className="qty-btn" onClick={() => updateQty(item.cartItemId, 1)} aria-label="Increase quantity">
                          <span className="material-symbols-outlined">add</span>
                        </button>
                      </div>

                      <div className="cart-item-end">
                        <span className="cart-item-price-total">
                          {formatINR((Number(item.price) || 0) * item.qty)}
                        </span>
                        <button className="remove-btn" onClick={() => removeItem(item.cartItemId)} aria-label="Remove item">
                          <span className="material-symbols-outlined">delete_outline</span>
                          <span className="remove-text">Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Summary */}
        <aside className="cart-summary-section">
          <div className="cart-summary-card card-elevated">
            <h3 className="summary-title">Order Summary</h3>
            
            <div className="summary-row">
              <span className="summary-label">Subtotal</span>
              <span className="summary-value">{formatINR(subtotal)}</span>
            </div>
            
            <div className="summary-row">
              <span className="summary-label">Estimated Shipping</span>
              <span className="summary-value">
                {shipping === 0 ? <span className="free-shipping-text">Free</span> : formatINR(shipping)}
              </span>
            </div>

            {appliedDiscount && (
              <div className="summary-row" style={{ color: 'var(--primary)' }}>
                <span className="summary-label">Discount ({appliedDiscount.code})</span>
                <span className="summary-value">-{formatINR(discountAmount)}</span>
              </div>
            )}

            <GstSummaryRows taxSummary={taxSummary} />

            <div className="summary-divider" />

            <div className="summary-row summary-total">
              <span>Total</span>
              <span>{formatINR(total)}</span>
            </div>

            <div style={{ marginTop: '16px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input 
                  type="text" 
                  value={promoCode} 
                  onChange={e => setPromoCode(e.target.value)} 
                  placeholder="Promo Code" 
                  className="input-field"
                  style={{ textTransform: 'uppercase', height: '40px', flex: 1 }}
                />
                <button className="btn btn-outline" onClick={handleApplyPromo} style={{ height: '40px', padding: '0 16px' }}>Apply</button>
              </div>
              {promoError && <p style={{ color: 'var(--error)', fontSize: '12px', marginTop: '4px' }}>{promoError}</p>}
            </div>

            {shipping === 0 && subtotal > 0 && (
              <div className="shipping-promo">
                <div className="shipping-promo-icon">
                  <span className="material-symbols-outlined">local_shipping</span>
                </div>
                <p>You have unlocked <strong>free shipping!</strong></p>
              </div>
            )}

            <div className="summary-actions">
              {cartItems.length === 0 ? (
                <Link to="/shop" className="btn btn-primary btn-block">
                  Browse Products
                  <span className="material-symbols-outlined">arrow_forward</span>
                </Link>
              ) : isAuthenticated ? (
                <Link to="/shipping" className="btn btn-primary btn-block">
                  Proceed to Checkout
                  <span className="material-symbols-outlined">arrow_forward</span>
                </Link>
              ) : (
                <>
                  <Link to="/login?redirect=/shipping" className="btn btn-primary btn-block">
                    Sign In to Checkout
                    <span className="material-symbols-outlined">arrow_forward</span>
                  </Link>
                  <p style={{ fontSize: 12, color: '#64748b', textAlign: 'center', margin: '6px 0 0' }}>
                    Your cart items &amp; notes will be saved when you sign in.
                  </p>
                </>
              )}
              <div className="secure-checkout">
                <span className="material-symbols-outlined">lock</span>
                Secure Encrypted Checkout
              </div>
            </div>
          </div>
          
          <Link to="/shop" className="continue-shopping-link">
            <span className="material-symbols-outlined">keyboard_backspace</span>
            Continue Shopping
          </Link>
        </aside>
      </div>
    </main>
  );
}
