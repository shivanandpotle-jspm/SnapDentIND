import Testimonial from '../models/Testimonial.js';

/**
 * GET /api/testimonials — Get doctor reviews
 * Public callers see Active reviews only; admins see all.
 */
export const getTestimonials = async (req, res, next) => {
  try {
    const filter = {};
    if (!req.user || req.user.role !== 'admin') {
      filter.status = 'Active';
    } else if (req.query.status) {
      filter.status = req.query.status;
    }

    const testimonials = await Testimonial.find(filter).sort({ order: 1, createdAt: -1 });

    res.json({
      success: true,
      count: testimonials.length,
      testimonials,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/testimonials — Create a doctor review (Admin)
 */
export const createTestimonial = async (req, res, next) => {
  try {
    const { name, role, initials, avatar, quote, rating, color, featured, status, order } = req.body;

    const testimonial = await Testimonial.create({
      name,
      role,
      initials: initials || undefined,
      avatar: avatar || '',
      quote,
      rating: rating !== undefined ? Number(rating) : 5,
      color: color || (featured ? 'primary' : 'secondary'),
      featured: Boolean(featured),
      status: status || 'Active',
      order: Number(order) || 0,
    });

    res.status(201).json({
      success: true,
      testimonial,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/testimonials/:id — Update a doctor review (Admin)
 */
export const updateTestimonial = async (req, res, next) => {
  try {
    const { name, role, initials, avatar, quote, rating, color, featured, status, order } = req.body;

    const testimonial = await Testimonial.findById(req.params.id);
    if (!testimonial) {
      return res.status(404).json({ success: false, error: 'Doctor review not found.' });
    }

    if (name !== undefined) testimonial.name = name;
    if (role !== undefined) testimonial.role = role;
    if (initials !== undefined) testimonial.initials = initials;
    if (avatar !== undefined) testimonial.avatar = avatar;
    if (quote !== undefined) testimonial.quote = quote;
    if (rating !== undefined) testimonial.rating = Number(rating);
    if (color !== undefined) testimonial.color = color;
    if (featured !== undefined) testimonial.featured = Boolean(featured);
    if (status !== undefined) testimonial.status = status;
    if (order !== undefined) testimonial.order = Number(order) || 0;

    await testimonial.save();

    res.json({
      success: true,
      testimonial,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/testimonials/:id — Delete a doctor review (Admin)
 */
export const deleteTestimonial = async (req, res, next) => {
  try {
    const testimonial = await Testimonial.findById(req.params.id);
    if (!testimonial) {
      return res.status(404).json({ success: false, error: 'Doctor review not found.' });
    }

    await testimonial.deleteOne();

    res.json({
      success: true,
      message: 'Doctor review deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
