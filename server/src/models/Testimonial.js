import mongoose from 'mongoose';

const testimonialSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Doctor name is required'],
    trim: true,
    maxlength: 120,
  },
  role: {
    type: String,
    required: [true, 'Designation or clinic name is required'],
    trim: true,
    maxlength: 160,
  },
  initials: {
    type: String,
    trim: true,
    uppercase: true,
    maxlength: 4,
  },
  avatar: {
    type: String,
    trim: true,
    default: '',
  },
  quote: {
    type: String,
    required: [true, 'Review quote is required'],
    trim: true,
    maxlength: 1000,
  },
  rating: {
    type: Number,
    min: 1,
    max: 5,
    default: 5,
  },
  color: {
    type: String,
    enum: ['primary', 'secondary', 'tertiary'],
    default: 'secondary',
  },
  featured: {
    type: Boolean,
    default: false,
  },
  status: {
    type: String,
    enum: ['Active', 'Disabled'],
    default: 'Active',
  },
  order: {
    type: Number,
    default: 0,
  },
}, { timestamps: true });

// Auto-generate initials from doctor name if omitted
testimonialSchema.pre('save', function (next) {
  if (!this.initials && this.name) {
    const cleaned = this.name.replace(/^Dr\.?\s+/i, '').trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      this.initials = (parts[0][0] + parts[1][0]).toUpperCase();
    } else if (parts.length === 1) {
      this.initials = parts[0].substring(0, 2).toUpperCase();
    } else {
      this.initials = 'DR';
    }
  }
  next();
});

testimonialSchema.set('toJSON', {
  virtuals: true,
  transform: (doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('Testimonial', testimonialSchema);
