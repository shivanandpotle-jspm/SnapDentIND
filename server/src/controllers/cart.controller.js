import User from '../models/User.js';
import Product from '../models/Product.js';

const formatCart = (user) =>
  user.cart
    .filter(item => item.product) // filter out deleted products
    .map(item => ({
      id: item.product._id,
      cartItemId: item._id,
      name: item.product.name,
      price: item.product.discountPrice || item.product.price,
      image: item.product.images[0]?.url || '',
      category: item.product.category,
      material: item.product.material,
      hsnCode: item.product.hsnCode || '',
      gstRate: Number(item.product.gstRate) || 0,
      inStock: item.product.inStock,
      qty: item.qty,
      variant: item.variant || '',
      note: item.note || '',
    }));

/**
 * GET /api/cart — Get user's cart with product details
 */
export const getCart = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate('cart.product');
    res.json({ success: true, cart: formatCart(user) });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/cart — Add item to cart
 */
export const addToCart = async (req, res, next) => {
  try {
    const { productId, qty = 1, variant = '', note = '' } = req.body;
    const cleanNote = String(note || '').trim();

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    const user = await User.findById(req.user._id);
    const existingIdx = user.cart.findIndex(
      item =>
        item.product.toString() === productId &&
        (item.variant || '') === variant &&
        (item.note || '') === cleanNote
    );

    if (existingIdx > -1) {
      user.cart[existingIdx].qty += qty;
    } else {
      user.cart.push({ product: productId, qty, variant, note: cleanNote });
    }

    await user.save();

    await user.populate('cart.product');
    res.json({ success: true, cart: formatCart(user) });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/cart/:itemId — Update item quantity and/or note
 */
export const updateCartItem = async (req, res, next) => {
  try {
    const { qty, note } = req.body;
    const user = await User.findById(req.user._id);

    const item = user.cart.find(
      item => item._id.toString() === req.params.itemId
    );

    if (!item) {
      return res.status(404).json({ success: false, error: 'Item not in cart.' });
    }

    if (qty !== undefined) {
      item.qty = Math.max(1, Number(qty) || 1);
    }
    if (note !== undefined) {
      item.note = String(note || '').trim();
    }
    await user.save();

    await user.populate('cart.product');
    res.json({ success: true, cart: formatCart(user) });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/cart/:itemId — Remove item from cart
 */
export const removeFromCart = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    user.cart = user.cart.filter(
      item => item._id.toString() !== req.params.itemId
    );
    await user.save();

    await user.populate('cart.product');
    res.json({ success: true, cart: formatCart(user) });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/cart — Clear cart
 */
export const clearCart = async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { cart: [] });
    res.json({ success: true, cart: [] });
  } catch (error) {
    next(error);
  }
};
