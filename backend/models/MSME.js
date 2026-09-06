import mongoose from 'mongoose';

const msmeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  businessName: {
    type: String,
    required: true,
    trim: true
  },
  founderName: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  phone: {
    type: String,
    required: true,
    trim: true
  },
  udyamNumber: {
    type: String,
    required: true,
    trim: true
  },
  registrationDate: {
    type: Date,
    required: true
  },
  businessType: {
    type: String,
    required: true,
    enum: ['Proprietorship', 'Partnership', 'LLP', 'Private Limited', 'Other']
  },
  sector: {
    type: String,
    required: true,
    trim: true
  },
  productService: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true
  },
  businessStage: {
    type: String,
    required: true,
    enum: ['Idea', 'Prototype', 'Early Revenue', 'Growing', 'Established']
  },
  supportRequired: [{
    type: String
  }],
  supportDescription: {
    type: String
  },
  documents: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['Under Review', 'Active', 'On Hold', 'Completed'],
    default: 'Under Review'
  },
  referenceId: {
    type: String,
    required: true,
    unique: true,
    trim: true
  }
}, {
  timestamps: true
});

// Indexes for faster queries
msmeSchema.index({ userId: 1 });
msmeSchema.index({ status: 1 });

export default mongoose.model('MSME', msmeSchema);
