import Razorpay from 'razorpay';

let cachedClient = null;
let cachedKeyId = '';
let cachedKeySecret = '';

const isPlaceholder = (val) => !val || val.includes('placeholder') || val.includes('xxxxxxxx');

const getRazorpay = () => {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  if (isPlaceholder(keyId) || !keySecret || isPlaceholder(keySecret)) {
    console.warn('⚠ Razorpay credentials not configured. Online payment features will be disabled.');
    return null;
  }

  if (cachedClient && cachedKeyId === keyId && cachedKeySecret === keySecret) {
    return cachedClient;
  }

  cachedClient = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
  cachedKeyId = keyId;
  cachedKeySecret = keySecret;

  console.log('✓ Razorpay initialized');
  return cachedClient;
};

export default getRazorpay;
