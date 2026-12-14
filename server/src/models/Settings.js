import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema({
  key: { type: String, default: 'default', unique: true },
  storeName: { type: String, default: 'SnapDent India' },
  contactEmail: { type: String, default: 'snapdentsindia@gmail.com' },
  contactPhone: { type: String, default: '+91 98906 53597' },
  address: {
    type: String,
    default: 'Khush-Dent Dental System, Shop No-1, 2 & 4, Godavari Chambers, Near Kannamwar Bridge, Takle Nagar, Opp. Panchvati Dental College, Mumbai Agra Road, Nashik - 422001, Maharashtra, India',
  },
  currency: { type: String, default: 'INR' },
  lowStockThreshold: { type: Number, default: 10 },
  taxRate: { type: Number, default: 18 },
  gstin: { type: String, default: '27AAAFJ2952L1Z7' },
  razorpayEnabled: { type: Boolean, default: true },
  codEnabled: { type: Boolean, default: true },
  razorpayLabel: { type: String, default: 'Card / UPI / Net Banking (Razorpay)' },
  customerPaysGatewayFee: { type: Boolean, default: true },
  gatewayFeePercent: { type: Number, default: 2.36, min: 0, max: 15 },
  freeShippingThreshold: { type: Number, default: 500 },
  flatShippingFee: { type: Number, default: 50 },
  deliveryWindow: { type: String, default: '3-5 Business Days' },
  dispatchCutoff: { type: String, default: '2:00 PM IST (Mon-Sat)' },
  orderEmailAlerts: { type: Boolean, default: true },
  adminOrderAlerts: { type: Boolean, default: true },
  lowStockAlerts: { type: Boolean, default: true },
  vendorAlertEmails: { type: Boolean, default: true },
}, { timestamps: true });

export const DEFAULT_STORE_SETTINGS = {
  storeName: 'SnapDent India',
  contactEmail: 'snapdentsindia@gmail.com',
  contactPhone: '+91 98906 53597',
  address: 'Khush-Dent Dental System, Shop No-1, 2 & 4, Godavari Chambers, Near Kannamwar Bridge, Takle Nagar, Opp. Panchvati Dental College, Mumbai Agra Road, Nashik - 422001, Maharashtra, India',
  currency: 'INR',
  lowStockThreshold: 10,
  taxRate: 18,
  gstin: '27AAAFJ2952L1Z7',
  razorpayEnabled: true,
  codEnabled: true,
  razorpayLabel: 'Card / UPI / Net Banking (Razorpay)',
  customerPaysGatewayFee: true,
  gatewayFeePercent: 2.36,
  freeShippingThreshold: 500,
  flatShippingFee: 50,
  deliveryWindow: '3-5 Business Days',
  dispatchCutoff: '2:00 PM IST (Mon-Sat)',
  orderEmailAlerts: true,
  adminOrderAlerts: true,
  lowStockAlerts: true,
  vendorAlertEmails: true,
};

settingsSchema.statics.getStoreSettings = async function () {
  try {
    if (mongoose.connection.readyState !== 1) {
      return { ...DEFAULT_STORE_SETTINGS };
    }
    const doc = await this.findOne({ key: 'default' }).lean();
    if (!doc) return { ...DEFAULT_STORE_SETTINGS };
    return { ...DEFAULT_STORE_SETTINGS, ...doc };
  } catch {
    return { ...DEFAULT_STORE_SETTINGS };
  }
};

const Settings = mongoose.model('Settings', settingsSchema);
export default Settings;
