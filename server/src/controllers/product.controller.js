
import Product from '../models/Product.js';
import { uploadToCloudinary, deleteFromCloudinary } from '../config/cloudinary.js';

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
    if (price !== undefined) product.price = Number(price);
    if (discountPrice !== undefined) product.discountPrice = Number(discountPrice);
    if (description !== undefined) product.description = description;
    if (material !== undefined) product.material = material;
    if (sku !== undefined) product.sku = sku;
    if (stock !== undefined) product.stock = Number(stock);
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
