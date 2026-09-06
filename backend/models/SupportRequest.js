import mongoose from 'mongoose';

const updateSchema = new mongoose.Schema({
  status: {
    type: String,
    required: true,
    enum: ['Requested', 'Under Review', 'Assigned', 'In Progress', 'Completed']
  },
  note: {
    type: String,
    required: true
  },
  date: {
    type: Date,
    default: Date.now
  }
});

const supportRequestSchema = new mongoose.Schema({
  msmeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MSME',
    required: true
  },
  category: {
    type: String,
    required: true
  },
  description: {
    type: String,
    required: true
  },
  expectedTimeline: {
    type: String,
    required: true
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'medium'
  },
  status: {
    type: String,
    enum: ['Requested', 'Under Review', 'Assigned', 'In Progress', 'Completed'],
    default: 'Requested'
  },
  assignedTo: {
    type: String,
    default: ''
  },
  adminNotes: {
    type: String,
    default: ''
  },
  updates: [updateSchema],
  completedAt: {
    type: Date
  }
}, {
  timestamps: true
});

// Indexes for faster queries
supportRequestSchema.index({ msmeId: 1 });
supportRequestSchema.index({ status: 1 });

export default mongoose.model('SupportRequest', supportRequestSchema);
