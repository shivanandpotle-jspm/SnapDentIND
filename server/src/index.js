import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';


import connectDB from './config/db.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

// Route imports
import authRoutes from './routes/auth.routes.js';
import productRoutes from './routes/product.routes.js';
import categoryRoutes from './routes/category.routes.js';
import orderRoutes from './routes/order.routes.js';
import cartRoutes from './routes/cart.routes.js';
import discountRoutes from './routes/discount.routes.js';
import contactRoutes from './routes/contact.routes.js';
import adminRoutes from './routes/admin.routes.js';
import vendorRoutes from './routes/vendor.routes.js';
import bannerRoutes from './routes/banner.routes.js';
import testimonialRoutes from './routes/testimonial.routes.js';

const app = express();
const PORT = process.env.PORT || 5000;

// Trust reverse proxy (essential for Render to identify individual client IPs)
app.set('trust proxy', 1);

// Security
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// CORS
const allowedOrigins = [
  'https://snapdent.in',
  'https://www.snapdent.in',
  'https://snapdent-frontend.onrender.com',
  'http://localhost:5173',
  'http://localhost:3000',
  ...(process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map((url) => url.trim()) : []),
];

app.use(cors({
  origin: (origin, callback) => {
    // Allow server-to-server, curl, Postman, or requests without origin
    if (!origin) return callback(null, true);
    
    // Allow exact matches or subdomains of snapdent.in / onrender.com
    if (
      allowedOrigins.includes(origin) ||
      origin.endsWith('.snapdent.in') ||
      origin.endsWith('.onrender.com')
    ) {
      return callback(null, true);
    }

    callback(new Error(`CORS policy does not allow access from origin ${origin}`));
  },
  credentials: true,
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5000, // Generous limit for normal API usage, browsing & admin catalog management
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});
app.use(['/api/', '/'], limiter);

// Strict rate limit for auth endpoints to prevent brute-force (10 failed attempts / 15 min per IP)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please try again after 15 minutes.' },
});
app.use([
  '/api/auth/login',
  '/auth/login',
  '/api/auth/admin/login',
  '/auth/admin/login',
  '/api/auth/register',
  '/auth/register',
  '/api/auth/register-vendor',
  '/auth/register-vendor',
], authLimiter);

// Dedicated stricter rate limit for password recovery and initial admin setup
const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password recovery or setup attempts, please try again after 15 minutes.' },
});
app.use([
  '/api/auth/forgot-password',
  '/auth/forgot-password',
  '/api/admin/forgot-password',
  '/admin/forgot-password',
  '/api/admin/setup',
  '/admin/setup',
  '/api/admin/admins/invite',
  '/admin/admins/invite',
  '/api/admin/admins/resend-invitation',
  '/admin/admins/resend-invitation',
  '/api/admin/admins/accept-invitation',
  '/admin/admins/accept-invitation',
], recoveryLimiter);

// Body parsing (preserve rawBuffer for Razorpay webhook signature verification)
app.use(express.json({
  limit: '10mb',
  verify: (req, _res, buf) => {
    if (req.originalUrl && req.originalUrl.includes('/webhook')) {
      req.rawBody = buf;
    }
  },
}));
app.use(express.urlencoded({ extended: true }));

// Logging
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Serve static files
app.use('/uploads', express.static('public/uploads'));

// Health check & Root
app.get(['/api/health', '/health'], (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get(['/', '/api'], (req, res) => {
  res.json({
    name: 'SnapDent India API',
    status: 'online',
    version: '1.0.0',
    documentation: '/api/health',
  });
});

import { upload } from './middleware/upload.js';
import { uploadToCloudinary } from './config/cloudinary.js';

// Generic Upload Routes (Single & Multiple)
app.post(['/api/upload', '/upload'], upload.single('image'), async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: 'No file uploaded' });
  try {
    const { url, publicId } = await uploadToCloudinary(req.file.buffer, req.file.originalname, req.file.mimetype);
    res.json({ success: true, url, publicId });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.post(['/api/upload-multiple', '/upload-multiple'], upload.array('images', 10), async (req, res) => {
  if (!req.files || req.files.length === 0) return res.status(400).json({ success: false, error: 'No files uploaded' });
  try {
    const results = await Promise.all(
      req.files.map(file => uploadToCloudinary(file.buffer, file.originalname, file.mimetype))
    );
    res.json({ success: true, urls: results.map(r => r.url), files: results });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// API Routes (mounted on both /api/* and /* for full compatibility)
const routes = [
  ['/auth', authRoutes],
  ['/products', productRoutes],
  ['/categories', categoryRoutes],
  ['/orders', orderRoutes],
  ['/cart', cartRoutes],
  ['/discounts', discountRoutes],
  ['/contact', contactRoutes],
  ['/admin', adminRoutes],
  ['/admin/vendors', vendorRoutes],
  ['/vendor', vendorRoutes],
  ['/banners', bannerRoutes],
  ['/testimonials', testimonialRoutes],
];

routes.forEach(([routePath, router]) => {
  app.use(`/api${routePath}`, router);
  app.use(routePath, router);
});

// Error handling
app.use(notFound);
app.use(errorHandler);

// Start server
const start = async () => {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`\n🚀 SnapDent API running on http://localhost:${PORT}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}\n`);
  });
};

start();
