import mongoose from 'mongoose';

const startupApplicationSchema = new mongoose.Schema({
  applicationId: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },
  applicantType: {
    type: String,
    required: true,
    enum: ['student', 'faculty', 'external']
  },
  ventureStage: {
    type: String,
    required: true,
    enum: ['startup', 'idea']
  },
  status: {
    type: String,
    required: true,
    enum: ['Submitted', 'Under Review', 'Shortlisted', 'Interview / Discussion', 'Approved', 'Incubated', 'Rejected', 'On Hold'],
    default: 'Submitted'
  },
  adminNotes: {
    type: String,
    default: ''
  },
  assignedTo: {
    type: String,
    default: ''
  },
  reviewHistory: [{
    status: {
      type: String,
      required: true
    },
    note: {
      type: String,
      default: ''
    },
    changedBy: {
      type: String,
      required: true
    },
    changedAt: {
      type: Date,
      default: Date.now
    }
  }],
  published: {
    type: Boolean,
    default: false
  },
  publishedCategory: {
    type: String,
    enum: ['Student', 'Faculty'],
    default: 'Student'
  },
  publicProfile: {
    logo: {
      type: String,
      default: ''
    },
    startupName: {
      type: String,
      default: ''
    },
    founder: {
      type: String,
      default: ''
    },
    sector: {
      type: String,
      default: ''
    },
    shortDescription: {
      type: String,
      default: ''
    },
    problem: {
      type: String,
      default: ''
    },
    solution: {
      type: String,
      default: ''
    },
    website: {
      type: String,
      default: ''
    },
    socialLinks: [{
      type: String
    }],
    currentStage: {
      type: String,
      default: ''
    },
    incubationInfo: {
      type: String,
      default: ''
    }
  },
  formData: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  }
}, {
  timestamps: true
});

// Indexes for faster lookups
startupApplicationSchema.index({ applicationId: 1 });
startupApplicationSchema.index({ status: 1 });
startupApplicationSchema.index({ published: 1 });
startupApplicationSchema.index({ applicantType: 1 });
startupApplicationSchema.index({ ventureStage: 1 });

export default mongoose.model('StartupApplication', startupApplicationSchema);
