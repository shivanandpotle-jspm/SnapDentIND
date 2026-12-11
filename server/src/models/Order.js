import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
  },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  qty: { type: Number, required: true, min: 1 },
  variant: { type: String, default: '' },
  note: { type: String, default: '', trim: true, maxlength: 500 },
  hsnCode: { type: String, default: '', trim: true, uppercase: true },
  gstRate: { type: Number, default: 0, min: 0, max: 28 },
  discountAmount: { type: Number, default: 0 },
  taxableAmount: { type: Number, default: 0 },
  cgstRate: { type: Number, default: 0 },
  cgstAmount: { type: Number, default: 0 },
  sgstRate: { type: Number, default: 0 },
  sgstAmount: { type: Number, default: 0 },
  igstRate: { type: Number, default: 0 },
  igstAmount: { type: Number, default: 0 },
  itemTotal: { type: Number, default: 0 },
  image: String,
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderId: {
    type: String,
    unique: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  items: [orderItemSchema],
  shippingAddress: {
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    companyName: { type: String, default: '', trim: true },
    gstin: { type: String, default: '', trim: true, uppercase: true },
    street: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    stateCode: { type: String, default: '' },
    postalCode: { type: String, required: true },
    phone: { type: String, required: true },
  },
  sellerState: { type: String, default: 'Maharashtra' },
  sellerStateCode: { type: String, default: '27' },
  placeOfSupply: { type: String, default: '' },
  paymentMethod: {
    type: String,
    enum: ['card', 'upi', 'netbanking', 'cod'],
    default: 'card',
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'refunded'],
    default: 'pending',
  },
  razorpayOrderId: String,
  razorpayPaymentId: String,
  razorpaySignature: String,
  subtotal: {
    type: Number,
    required: true,
  },
  discount: {
    type: Number,
    default: 0,
  },
  discountCode: String,
  shipping: {
    type: Number,
    default: 0,
  },
  cgstTotal: {
    type: Number,
    default: 0,
  },
  sgstTotal: {
    type: Number,
    default: 0,
  },
  igstTotal: {
    type: Number,
    default: 0,
  },
  tax: {
    type: Number,
    default: 0,
  },
  gatewayFeePercent: {
    type: Number,
    default: 0,
  },
  gatewayFee: {
    type: Number,
    default: 0,
  },
  total: {
    type: Number,
    required: true,
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'],
    default: 'pending',
  },
  statusHistory: [{
    status: String,
    date: { type: Date, default: Date.now },
    note: String,
  }],
}, {
  timestamps: true,
});

// Auto-generate orderId
orderSchema.pre('save', function (next) {
  if (!this.orderId) {
    const timestamp = Date.now().toString().slice(-8);
    const random = Math.floor(Math.random() * 100).toString().padStart(2, '0');
    this.orderId = `SD-${timestamp}${random}`;
  }
  next();
});


orderSchema.index({ status: 1, createdAt: -1 });

const Order = mongoose.model('Order', orderSchema);
export default Order;
