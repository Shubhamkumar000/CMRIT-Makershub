import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6,
    select: false
  },
  role: {
    type: String,
    enum: ['student', 'admin', 'msme'],
    default: 'student'
  },
  phone: {
    type: String,
    trim: true
  },
  usn: {
    type: String,
    trim: true,
    sparse: true // Allow multiple null values for non-CMRIT students
  },
  branch: {
    type: String,
    trim: true,
    sparse: true
  },
  isCmritStudent: {
    type: Boolean,
    default: false
  },
  tokenVersion: {
    type: Number,
    default: 0
  },
  passwordChangedAt: {
    type: Date,
    default: null
  },
  resetPasswordToken: {
    type: String,
    default: null,
    select: false
  },
  resetPasswordExpires: {
    type: Date,
    default: null,
    select: false
  },
  resetPasswordAttempts: {
    type: Number,
    default: 0,
    select: false
  }
}, {
  timestamps: true
});

// Index for faster queries
userSchema.index({ role: 1 });

export default mongoose.model('User', userSchema);
