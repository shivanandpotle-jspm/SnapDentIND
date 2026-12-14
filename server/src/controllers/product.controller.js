
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import { uploadToCloudinary, deleteFromCloudinary } from '../config/cloudinary.js';

const parseGstRate = (val, fallback = 0) => {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0 || n > 28) return fallback;
  return Math.round(n * 100) / 100;
};

// Pagination helper
const getPagination = (query) => {
  const requestedPage = parseInt(query.page, 10);
  const requestedLimit = parseInt(query.limit, 10);

  const page = Number.isInteger(requestedPage) && requestedPage > 0
    ? requestedPage
    : 1;

  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0
    ? Math.min(requestedLimit, 1000)
    : 50;

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

/**
 * GET /api/products — List products with search, filter, pagination, sort
 */
export const getProducts = async (req, res, next) => {
  try {
    const {
      search,
      category,
      subcategory,
      inStock,
      badge,
      sort,
    } = req.query;

    const { page, limit, skip } = getPagination(req.query);

    const filter = { isVisible: true };

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { material: { $regex: search, $options: 'i' } },
      ];
    }

    if (category) filter.category = category;
    if (subcategory) filter.subcategory = subcategory;
    if (inStock !== undefined) filter.inStock = inStock === 'true';
    if (badge) filter.badge = badge;

    // Sort options
    let sortObj = { createdAt: -1 };

    if (sort === 'price_asc') sortObj = { price: 1 };
    else if (sort === 'price_desc') sortObj = { price: -1 };
    else if (sort === 'name') sortObj = { name: 1 };
    else if (sort === 'newest') sortObj = { createdAt: -1 };

    const total = await Product.countDocuments(filter);

    const products = await Product.find(filter)
      .populate('vendorId', 'name companyName')
      .sort(sortObj)
      .skip(skip)
      .limit(limit);

    res.json({
      success: true,
      count: products.length,
      total,
      page,
      pages: Math.ceil(total / limit),
      products,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/products/:slug — Get single product by slug
 */
export const getProduct = async (req, res, next) => {
  try {
    const product = await Product.findOne({ slug: req.params.slug });

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    res.json({ success: true, product });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/products — Create product (Admin)
 */
export const createProduct = async (req, res, next) => {
  try {
    const {
      name,
      category,
      subcategory,
      price,
      discountPrice,
      description,
      material,
      sku,
      hsnCode,
      gstRate,
      stock,
      badge,
      isVisible,
      isFeatured,
      image,
      images,
    } = req.body;

    const productData = {
      name,
      category,
      subcategory,
      price: Number(price),
      description,
      material,
      hsnCode: hsnCode !== undefined ? String(hsnCode).trim().toUpperCase() : '',
      gstRate: parseGstRate(gstRate, 0),
      stock: stock ? Number(stock) : 50,
      badge: badge || '',
      isVisible: isVisible !== false,
      isFeatured: isFeatured === true,
    };

    if (sku) productData.sku = sku;
    if (discountPrice) productData.discountPrice = Number(discountPrice);

    if (images && Array.isArray(images) && images.length > 0) {
      productData.images = images.map(img =>
        typeof img === 'string' ? { url: img } : img
      );
    } else if (image) {
      productData.images = [{ url: image }];
    }

    // Set vendor ownership
    if (req.user && req.user.role === 'vendor') {
      productData.vendorId = req.user._id;
    }

    const product = await Product.create(productData);

    res.status(201).json({ success: true, product });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/products/:id — Update product (Admin)
 */
export const updateProduct = async (req, res, next) => {
  try {
    const {
      name,
      category,
      subcategory,
      price,
      discountPrice,
      description,
      material,
      sku,
      hsnCode,
      gstRate,
      stock,
      badge,
      inStock,
      isVisible,
      isFeatured,
      image,
      images,
    } = req.body;

    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    // Vendor ownership check
    if (
      req.user.role === 'vendor' &&
      product.vendorId?.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        error: 'You are not authorized to edit this product.',
      });
    }

    if (name !== undefined) product.name = name;
    if (category !== undefined) product.category = category;
    if (subcategory !== undefined) product.subcategory = subcategory;
    if (price !== undefined) {
      const parsedPrice = Number(price);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        return res.status(400).json({ success: false, error: 'Valid non-negative price is required.' });
      }
      product.price = parsedPrice;
    }
    if (discountPrice === null || discountPrice === '') {
      product.discountPrice = undefined;
    } else if (discountPrice !== undefined) {
      const parsedDiscount = Number(discountPrice);
      if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) {
        return res.status(400).json({ success: false, error: 'Valid non-negative discount price is required.' });
      }
      product.discountPrice = parsedDiscount;
    }
    if (description !== undefined) product.description = description;
    if (material !== undefined) product.material = material;
    if (sku !== undefined) product.sku = sku;
    if (hsnCode !== undefined) product.hsnCode = String(hsnCode).trim().toUpperCase();
    if (gstRate !== undefined) product.gstRate = parseGstRate(gstRate, 0);
    if (stock !== undefined) {
      const parsedStock = Number(stock);
      if (!Number.isFinite(parsedStock) || parsedStock < 0) {
        return res.status(400).json({ success: false, error: 'Valid non-negative stock quantity is required.' });
      }
      product.stock = parsedStock;
    }
    if (badge !== undefined) product.badge = badge;
    if (inStock !== undefined) product.inStock = inStock;
    if (isVisible !== undefined) product.isVisible = isVisible;
    if (isFeatured !== undefined) product.isFeatured = isFeatured;

    if (images && Array.isArray(images) && images.length > 0) {
      product.images = images.map(img =>
        typeof img === 'string' ? { url: img } : img
      );
    } else if (image !== undefined) {
      product.images = image ? [{ url: image }] : [];
    }

    await product.save();

    res.json({ success: true, product });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/products/:id — Delete product (Admin)
 */
export const deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    // Vendor ownership check
    if (
      req.user.role === 'vendor' &&
      product.vendorId?.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        error: 'You are not authorized to delete this product.',
      });
    }

    // Delete images from Cloudinary
    for (const img of product.images) {
      if (img.publicId) {
        await deleteFromCloudinary(img.publicId);
      }
    }

    await product.deleteOne();

    res.json({
      success: true,
      message: 'Product deleted.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/products/:id/images — Upload product images to Cloudinary (Admin)
 */
export const uploadProductImages = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    // Vendor ownership check
    if (
      req.user.role === 'vendor' &&
      product.vendorId?.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        error: 'You are not authorized to modify this product.',
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No images provided.',
      });
    }

    const uploadedImages = [];

    for (const file of req.files) {
      const { url, publicId } = await uploadToCloudinary(
        file.buffer,
        file.originalname,
        file.mimetype
      );

      uploadedImages.push({ url, publicId });
    }

    product.images.push(...uploadedImages);
    await product.save();

    res.json({
      success: true,
      images: product.images,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/products/my — Get products owned by the current vendor
 */
export const getMyProducts = async (req, res, next) => {
  try {
    const { search } = req.query;
    const { page, limit, skip } = getPagination(req.query);

    const filter = { vendorId: req.user._id };

    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const total = await Product.countDocuments(filter);

    const products = await Product.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    res.json({
      success: true,
      count: products.length,
      total,
      page,
      pages: Math.ceil(total / limit),
      products,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/products/bulk — Bulk create products (Admin)
 */
export const bulkCreateProducts = async (req, res, next) => {
  try {
    const { products } = req.body;

    if (!products || !Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No products provided.',
      });
    }

    const formattedProducts = products.map(p => ({
      name: p.name,
      category: p.category,
      subcategory: p.subcategory || '',
      price: Number(p.price) || 0,
      description: p.description || '',
      material: p.material || '',
      sku: p.sku || `SKU-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
      hsnCode: p.hsnCode ? String(p.hsnCode).trim().toUpperCase() : '',
      gstRate: parseGstRate(p.gstRate, 0),
      stock: Number(p.stock) || 50,
      isVisible: p.isVisible !== false,
      inStock: (Number(p.stock) || 50) > 0,
      isFeatured: p.isFeatured === true,
      vendorId: req.user.role === 'vendor' ? req.user._id : undefined,
    }));

    const created = await Product.create(formattedProducts);

    res.status(201).json({
      success: true,
      count: created.length,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/products/bulk-update — Bulk update existing products (e.g., HSN code & GST %) by _id or sku
 */
export const bulkUpdateProducts = async (req, res, next) => {
  try {
    const { products } = req.body;

    if (!products || !Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No products provided for update.',
      });
    }

    const bulkOps = [];
    const errors = [];

    products.forEach((row, index) => {
      if (!row || typeof row !== 'object') return;

      const rawId = String(row.id || row._id || '').trim();
      const rawSku = String(row.sku || '').trim();

      let filter = null;
      if (rawId && mongoose.Types.ObjectId.isValid(rawId)) {
        filter = { _id: rawId };
      } else if (rawSku) {
        filter = { sku: rawSku };
      }

      if (!filter) {
        errors.push({ row: index + 1, reason: 'Missing valid id or sku' });
        return;
      }

      if (req.user && req.user.role === 'vendor') {
        filter.vendorId = req.user._id;
      }

      const $set = {};

      if (row.hsnCode !== undefined || row.hsn !== undefined || row['HSN / ACS'] !== undefined || row.hsn_code !== undefined) {
        const val = row.hsnCode ?? row.hsn ?? row['HSN / ACS'] ?? row.hsn_code;
        if (val !== undefined && val !== null) {
          $set.hsnCode = String(val).trim().toUpperCase();
        }
      }

      const rawGst = row.gstRate ?? row.gst ?? row['GST %'] ?? row.gst_rate;
      if (rawGst !== undefined && rawGst !== null && String(rawGst).trim() !== '') {
        const parsedGst = Number(String(rawGst).replace('%', '').trim());
        if (!Number.isFinite(parsedGst) || parsedGst < 0 || parsedGst > 28) {
          errors.push({ row: index + 1, id: rawId || rawSku, reason: `Invalid GST rate "${rawGst}" (must be 0-28)` });
          return;
        }
        $set.gstRate = Math.round(parsedGst * 100) / 100;
      }

      if (row.name !== undefined && String(row.name).trim() !== '') $set.name = String(row.name).trim();
      if (row.category !== undefined && String(row.category).trim() !== '') $set.category = String(row.category).trim();
      if (row.subcategory !== undefined) $set.subcategory = String(row.subcategory).trim();
      if (row.material !== undefined) $set.material = String(row.material).trim();
      if (row.badge !== undefined) $set.badge = String(row.badge).trim();

      if (row.price !== undefined && String(row.price).trim() !== '' && Number.isFinite(Number(row.price)) && Number(row.price) >= 0) {
        $set.price = Number(row.price);
      }
      if (row.discountPrice !== undefined) {
        if (String(row.discountPrice).trim() === '') {
          $set.discountPrice = undefined;
        } else if (Number.isFinite(Number(row.discountPrice)) && Number(row.discountPrice) >= 0) {
          $set.discountPrice = Number(row.discountPrice);
        }
      }
      if (row.stock !== undefined && String(row.stock).trim() !== '' && Number.isFinite(Number(row.stock)) && Number(row.stock) >= 0) {
        const nextStock = Number(row.stock);
        $set.stock = nextStock;
        $set.inStock = nextStock > 0;
      }

      if (Object.keys($set).length === 0) {
        errors.push({ row: index + 1, id: rawId || rawSku, reason: 'No updatable fields in row' });
        return;
      }

      bulkOps.push({
        updateOne: {
          filter,
          update: { $set },
        },
      });
    });

    if (bulkOps.length === 0) {
      return res.status(400).json({
        success: false,
        error: errors[0]?.reason || 'No valid product updates found.',
        errors: errors.slice(0, 20),
      });
    }

    const result = await Product.bulkWrite(bulkOps, { ordered: false });

    res.json({
      success: true,
      processed: bulkOps.length,
      matchedCount: result.matchedCount || 0,
      modifiedCount: result.modifiedCount || 0,
      skippedCount: errors.length,
      errors: errors.slice(0, 20),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/products/:id/reviews — Create a new review
 */
export const createProductReview = async (req, res, next) => {
  try {
    const { rating, comment } = req.body;
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found.',
      });
    }

    const alreadyReviewed = product.reviews.find(
      r => r.user.toString() === req.user._id.toString()
    );

    if (alreadyReviewed) {
      return res.status(400).json({
        success: false,
        error: 'Product already reviewed.',
      });
    }

    const review = {
      name: req.user.name,
      rating: Number(rating),
      comment,
      user: req.user._id,
    };

    product.reviews.push(review);
    product.numReviews = product.reviews.length;

    product.rating =
      product.reviews.reduce((acc, item) => item.rating + acc, 0) /
      product.reviews.length;

    await product.save();

    res.status(201).json({
      success: true,
      message: 'Review added',
    });
  } catch (error) {
    next(error);
  }
};
