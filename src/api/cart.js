import { get, post, put, del } from './client.js';

export const getCart = () => get('/cart');
export const addToCart = (productId, qty = 1, variant = '', note = '') =>
  post('/cart', { productId, qty, variant, note });
export const updateCartItem = (itemId, qty, note) => {
  const payload = {};
  if (qty !== undefined) payload.qty = qty;
  if (note !== undefined) payload.note = note;
  return put(`/cart/${itemId}`, payload);
};
export const removeFromCart = (itemId) => del(`/cart/${itemId}`);
export const clearCart = () => del('/cart');
