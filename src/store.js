
import { useState, useEffect } from 'react';
import { get } from './api/client.js';
import { categoryTree, products as fallbackProducts } from './data/products.js';

/**
 * API-backed store.
 * Fetches the complete product catalogue using pagination.
 * Falls back to local data if the API is unavailable.
 */

const PAGE_SIZE = 1000;

// Remove legacy oversized product catalog cache from localStorage
try {
  localStorage.removeItem('snapdent_products');
} catch (e) {}

const loadLocalProducts = () => {
  return fallbackProducts || [];
};

const loadLocalCart = () => {
  try {
    const saved = localStorage.getItem('snapdent_cart');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
};

const loadLocalCategories = () => {
  try {
    const saved = localStorage.getItem('snapdent_categories');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.error('Error loading snapdent_categories', e);
  }
  return categoryTree || [];
};

const defaultBanners = [
  {
    id: 'default-1',
    tag: 'FEATURED INNOVATION',
    title: 'Anatomic Healing Abutment',
    description: 'Create a natural gum contour, support inter-dental papilla formation, and improve aesthetic outcomes with our precision-engineered anatomic healing abutments.',
    buttonText: 'DISCOVER MORE',
    link: '/shop',
    image: '/images/hero_featured.jpg',
    status: 'Active',
  }
];

const loadLocalBanners = () => {
  try {
    const saved = localStorage.getItem('snapdent_banners');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.error('Error loading snapdent_banners', e);
  }
  return defaultBanners;
};

const loadLocalTestimonials = () => {
  try {
    const saved = localStorage.getItem('snapdent_testimonials');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Error loading snapdent_testimonials', e);
  }
  return [];
};

const store = {
  products: loadLocalProducts(),
  categories: loadLocalCategories(),
  banners: loadLocalBanners(),
  orders: [],
  cart: loadLocalCart(),
  discounts: [],
  appliedDiscount: null,

  settings: {
    storeName: 'SnapDent India',
    contactEmail: 'support@snapdent.com',
    contactPhone: '+91 98765 43210',
    logoUrl: '/logo.png',
    address: 'Khush-Dent Dental System, Shop No-1, 2 & 4, Godavari Chambers, Near Kannamwar Bridge, Takle Nagar, Opp. Panchvati Dental College, Mumbai Agra Road, Nashik - 422001, Maharashtra, India',
    currency: 'INR',
    taxRate: 18,
    lowStockThreshold: 10,
    freeShippingThreshold: 500,
    flatShippingFee: 50,
  },

  paymentConfig: {
    customerPaysGatewayFee: true,
    gatewayFeePercent: 2.36,
    razorpayEnabled: true,
    codEnabled: true,
    freeShippingThreshold: 500,
    flatShippingFee: 50,
  },

  // Static assets
  heroImages: {
    main: '/images/hero_main.jpg',
    detail: '/images/hero_detail.jpg',
    featured: '/images/hero_featured.jpg',
    trust: '/images/hero_trust.jpg',
    about: 'https://placehold.co/800x600/f8fafc/1A3673?text=About+Us',
    aboutDetail: 'https://placehold.co/800x600/f8fafc/1A3673?text=Our+Story',
    contact: 'https://placehold.co/800x600/f8fafc/1A3673?text=Map+Location',
  },

  categoryImages: [
    { name: 'Surgical Accessories', image: 'https://placehold.co/400x400/E31E24/FFFFFF?text=Surgical' },
    { name: 'Dental Equipment', image: 'https://placehold.co/400x400/1A3673/FFFFFF?text=Equipment' },
    { name: 'Instruments', image: 'https://placehold.co/400x400/1e3a8a/FFFFFF?text=Instruments' },
    { name: 'Endodontics', image: 'https://placehold.co/400x400/cbd5e1/1A3673?text=Endodontics' },
  ],

  testimonials: loadLocalTestimonials(),

  logos: {
    main: '/logo.png',
    footer: '/logo.png',
  },

  implantBrands: [
    'Korean (Oss.)',
    'Korean (Den.)',
    'Israel (Adn.)',
    'Israel (Nor.)',
    'Korean (Do.)',
    'Swiss (Str.)',
    'Swiss (Nob.)',
    'Swiss (Al-Bio (IH))',
    'Swiss(Neode.)',
    'Korean (Cowell.)',
  ],

  loaded: false,
};

const listeners = new Set();

export const updateStore = (key, data) => {
  store[key] = data;

  try {
    if (
      key === 'products' ||
      key === 'categories' ||
      key === 'discounts' ||
      key === 'cart' ||
      key === 'banners' ||
      key === 'testimonials'
    ) {
      localStorage.setItem(`snapdent_${key}`, JSON.stringify(data));
    }
  } catch (e) {
    console.error(`Error saving ${key} to localStorage`, e);
  }

  listeners.forEach(listener => listener());
};

/**
 * Fetch categories from API.
 */
export const loadCategoriesFromAPI = async () => {
  try {
    const res = await get('/categories');

    if (res?.categories) {
      const mapped = res.categories.map(c => ({
        id: c._id || c.id,
        name: c.name,
        slug: c.slug,
        icon: c.icon,
        description: c.description,
        color: c.color,
        items: c.items,
      }));

      store.categories = mapped;

      try {
        localStorage.setItem('snapdent_categories', JSON.stringify(mapped));
      } catch (e) {}

      listeners.forEach(listener => listener());

      return mapped;
    }
  } catch (e) {
    console.warn('Error fetching categories:', e.message);
  }
};

/**
 * Fetch banners from API.
 */
export const loadBannersFromAPI = async () => {
  try {
    const res = await get('/banners');

    if (res?.banners) {
      store.banners = res.banners;

      try {
        localStorage.setItem('snapdent_banners', JSON.stringify(res.banners));
      } catch (e) {}

      listeners.forEach(listener => listener());

      return res.banners;
    }
  } catch (e) {
    console.warn('Error fetching banners:', e.message);
  }
};

/**
 * Fetch doctor reviews / testimonials from API.
 */
export const loadTestimonialsFromAPI = async () => {
  try {
    const res = await get('/testimonials');

    if (Array.isArray(res?.testimonials)) {
      store.testimonials = res.testimonials;

      try {
        localStorage.setItem('snapdent_testimonials', JSON.stringify(res.testimonials));
      } catch (e) {}

      listeners.forEach(listener => listener());

      return res.testimonials;
    }
  } catch (e) {
    console.warn('Error fetching testimonials:', e.message);
  }
};

/**
 * Fetch ALL products from the backend.
 *
 * Products are requested in batches of PAGE_SIZE.
 * The next page is fetched until the backend returns
 * fewer products than the requested page size.
 *
 * This avoids a fixed total catalogue limit.
 */
const fetchAllProducts = async () => {
  let allProducts = [];
  let page = 1;

  while (true) {
    const response = await get(
      `/products?page=${page}&limit=${PAGE_SIZE}`
    );

    if (!response || !Array.isArray(response.products)) {
      throw new Error('Invalid products response from API');
    }

    const currentPageProducts = response.products;

    allProducts = allProducts.concat(currentPageProducts);

    console.log(
      `Loaded product page ${page}: ${currentPageProducts.length} products. Total: ${allProducts.length}`
    );

    // No more products available.
    if (currentPageProducts.length < PAGE_SIZE) {
      break;
    }

    page++;
  }

  return allProducts;
};

/**
 * Fetch products, categories, discounts and banners.
 */
export const loadStoreFromAPI = async () => {
  try {
    const [
      allProducts,
      categoriesRes,
      discountsRes,
      bannersRes,
      testimonialsRes,
      paymentConfigRes,
    ] = await Promise.all([
      fetchAllProducts(),
      get('/categories'),
      get('/discounts'),
      get('/banners').catch(() => ({ banners: [] })),
      get('/testimonials').catch(() => null),
      get('/orders/payment-config').catch(() => null),
    ]);

    // Map API products to the frontend format.
    const mappedProducts = allProducts.map(p => {
      const imgList = (p.images && p.images.length > 0)
        ? p.images
            .map(img => typeof img === 'string' ? img : img.url)
            .filter(Boolean)
        : (p.image ? [p.image] : []);

      const primaryImg =
        imgList[0] ||
        p.image ||
        'https://placehold.co/400x400/f8fafc/1A3673?text=Product';

      return {
        id: p._id,
        name: p.name,
        slug: p.slug,
        category: p.category,
        subcategory: p.subcategory || '',
        price: p.discountPrice || p.price,
        originalPrice: p.price,
        discountPrice: p.discountPrice || null,
        visible: p.isVisible !== false,
        description: p.description,
        image: primaryImg,
        images: imgList.length > 0 ? imgList : [primaryImg],
        badge: p.badge || null,
        material: p.material || '',
        inStock: p.inStock,
        stock: p.stock,
        sku: p.sku,
        hsnCode: p.hsnCode || '',
        gstRate: Number(p.gstRate) || 0,
        isFeatured: p.isFeatured,
        vendor: p.vendorId
          ? {
              id: p.vendorId._id,
              name: p.vendorId.name,
              companyName: p.vendorId.companyName,
            }
          : null,
      };
    });

    // Map API categories to the frontend format.
    const mappedCategories = (categoriesRes.categories || []).map(c => ({
      id: c._id,
      name: c.name,
      slug: c.slug,
      icon: c.icon,
      description: c.description,
      color: c.color,
      items: c.items,
    }));

    store.products = mappedProducts;
    store.categories = mappedCategories;
    store.discounts = discountsRes.discounts || [];

    if (bannersRes?.banners && bannersRes.banners.length > 0) {
      store.banners = bannersRes.banners;
    }

    if (Array.isArray(testimonialsRes?.testimonials)) {
      store.testimonials = testimonialsRes.testimonials;
    }

    if (paymentConfigRes?.config) {
      store.paymentConfig = { ...store.paymentConfig, ...paymentConfigRes.config };
    }

    store.loaded = true;

    // Save lightweight non-sensitive metadata locally (avoid caching full product catalog or sensitive keys)
    try {
      localStorage.setItem('snapdent_categories', JSON.stringify(mappedCategories));

      if (bannersRes?.banners && bannersRes.banners.length > 0) {
        localStorage.setItem('snapdent_banners', JSON.stringify(bannersRes.banners));
      }

      if (Array.isArray(testimonialsRes?.testimonials)) {
        localStorage.setItem('snapdent_testimonials', JSON.stringify(testimonialsRes.testimonials));
      }
    } catch (e) {
      console.error('Error saving API data to localStorage:', e);
    }

    console.log(`Successfully loaded ${mappedProducts.length} products from API.`);

    listeners.forEach(listener => listener());

  } catch (error) {
    console.error('Error loading store from API:', error);

    console.warn('API unavailable or catalogue fetch failed. Using local catalog fallback.');

    if (!store.products || store.products.length === 0) {
      store.products = loadLocalProducts();
      store.categories = loadLocalCategories();
    }

    store.loaded = true;

    listeners.forEach(listener => listener());
  }
};

/**
 * Reactive store hook.
 */
export const useStore = () => {
  const [, setTick] = useState(0);

  useEffect(() => {
    const listener = () => setTick(tick => tick + 1);

    listeners.add(listener);

    return () => listeners.delete(listener);
  }, []);

  // Load API data on first use.
  useEffect(() => {
    if (!store.loaded) {
      loadStoreFromAPI();
    }
  }, []);

  return store;
};
