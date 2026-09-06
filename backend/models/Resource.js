import mongoose from 'mongoose';

const resourceSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  shortDescription: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  category: {
    type: String,
    required: true,
    enum: [
      'Government Schemes & Grants',
      'Guides & Documents',
      'Makerspace Resources',
      'Templates',
      'Learning Resources',
      'Important Links'
    ]
  },
  type: {
    type: String,
    required: true,
    enum: ['PDF', 'Document', 'Video', 'External Link', 'Guide', 'Template']
  },
  tags: [{
    type: String,
    trim: true
  }],
  fileUrl: {
    type: String,
    default: ''
  },
  externalUrl: {
    type: String,
    default: ''
  },
  videoUrl: {
    type: String,
    default: ''
  },
  thumbnail: {
    type: String,
    default: ''
  },
  author: {
    type: String,
    default: ''
  },
  organization: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['Draft', 'Published'],
    default: 'Draft'
  },
  featured: {
    type: Boolean,
    default: false
  },
  views: {
    type: Number,
    default: 0
  },
  downloads: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Indexes for faster querying
resourceSchema.index({ status: 1 });
resourceSchema.index({ category: 1 });
resourceSchema.index({ featured: 1 });
resourceSchema.index({ type: 1 });

export default mongoose.model('Resource', resourceSchema);
