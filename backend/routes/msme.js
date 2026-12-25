import express from 'express';
import { body, validationResult } from 'express-validator';
import MSME from '../models/MSME.js';
import SupportRequest from '../models/SupportRequest.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import { authenticateToken, requireAdmin, requireStudent } from '../middleware/auth.js';

const router = express.Router();

// Fields an MSME owner may edit on their own profile.
const OWNER_EDITABLE_MSME_FIELDS = [
  'businessName',
  'founderName',
  'email',
  'phone',
  'udyamNumber',
  'registrationDate',
  'businessType',
  'sector',
  'productService',
  'description',
  'businessStage',
  'supportRequired',
  'supportDescription',
  'documents'
];

// Helper to generate unique reference ID
const generateReferenceId = () => {
  return `CMRIT-MSME-${Date.now().toString(36).toUpperCase()}`;
};

// 1. Submit MSME Onboarding
router.post('/', authenticateToken, [
  body('businessName').trim().notEmpty().withMessage('Business / Startup name is required'),
  body('founderName').trim().notEmpty().withMessage('Founder name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('phone').trim().notEmpty().withMessage('Phone number is required'),
  body('udyamNumber').trim().notEmpty().withMessage('Udyam registration number is required'),
  body('registrationDate').notEmpty().withMessage('Date of MSME registration is required'),
  body('businessType').isIn(['Proprietorship', 'Partnership', 'LLP', 'Private Limited', 'Other']).withMessage('Invalid business type'),
  body('sector').trim().notEmpty().withMessage('Industry / Sector is required'),
  body('productService').trim().notEmpty().withMessage('Product / Service name is required'),
  body('description').trim().notEmpty().withMessage('Business description is required'),
  body('businessStage').isIn(['Idea', 'Prototype', 'Early Revenue', 'Growing', 'Established']).withMessage('Invalid business stage'),
  body('supportRequired').optional().isArray()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      businessName,
      founderName,
      email,
      phone,
      udyamNumber,
      registrationDate,
      businessType,
      sector,
      productService,
      description,
      businessStage,
      supportRequired,
      supportDescription,
      documents
    } = req.body;

    // Check if user already has an MSME connected
    const existingMsme = await MSME.findOne({ userId: req.user._id });
    if (existingMsme) {
      return res.status(400).json({ message: 'You have already connected an MSME to this account.' });
    }

    // Generate reference ID
    const referenceId = generateReferenceId();

    const msme = new MSME({
      userId: req.user._id,
      businessName,
      founderName,
      email,
      phone,
      udyamNumber,
      registrationDate,
      businessType,
      sector,
      productService,
      description,
      businessStage,
      supportRequired: supportRequired || [],
      supportDescription: supportDescription || '',
      documents: documents || '',
      status: 'Under Review',
      referenceId
    });

    await msme.save();

    // Upgrade user role to 'msme'
    await User.findByIdAndUpdate(req.user._id, { role: 'msme' });

    // Auto-create initial support requests if supportRequired was selected
    if (supportRequired && supportRequired.length > 0) {
      const requests = supportRequired.map(category => ({
        msmeId: msme._id,
        category,
        description: supportDescription || `Initial support requested for ${category} during onboarding.`,
        expectedTimeline: 'Under Review',
        priority: 'medium',
        status: 'Requested',
        updates: [{
          status: 'Requested',
          note: 'Support request submitted during MSME onboarding.'
        }]
      }));
      await SupportRequest.insertMany(requests);
    }

    // Create notification for admins
    try {
      const adminUsers = await User.find({ role: 'admin' }).select('_id');
      if (adminUsers.length > 0) {
        const adminNotifications = adminUsers.map((admin) => ({
          userId: admin._id,
          message: `New MSME Onboarding request: "${businessName}"`,
          type: 'msme_created'
        }));
        await Notification.insertMany(adminNotifications);
      }
    } catch (e) {
      console.error('Notification failed:', e);
    }

    res.status(201).json({
      message: 'MSME connected successfully',
      msme
    });
  } catch (error) {
    console.error('MSME Onboarding error:', error);
    res.status(500).json({ message: 'Failed to onboard MSME.' });
  }
});

// 2. Get all MSMEs (Admin only)
router.get('/', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const msmes = await MSME.find().populate('userId', 'name email phone').sort({ createdAt: -1 });
    res.json({ msmes });
  } catch (error) {
    console.error('Get MSMEs error:', error);
    res.status(500).json({ message: 'Failed to fetch MSMEs.' });
  }
});

// 3. Get logged-in user's MSME profile (MSME only)
router.get('/my-profile', authenticateToken, async (req, res) => {
  try {
    const msme = await MSME.findOne({ userId: req.user._id });
    if (!msme) {
      return res.status(404).json({ message: 'MSME profile not found for this account.' });
    }
    res.json({ msme });
  } catch (error) {
    console.error('Get my-profile error:', error);
    res.status(500).json({ message: 'Failed to fetch MSME profile.' });
  }
});

// 4. Get specific MSME details (Admin or Owner)
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const msme = await MSME.findById(req.params.id).populate('userId', 'name email phone');
    if (!msme) {
      return res.status(404).json({ message: 'MSME not found.' });
    }

    // Verify authorization
    if (req.user.role !== 'admin' && msme.userId._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    res.json({ msme });
  } catch (error) {
    console.error('Get MSME error:', error);
    res.status(500).json({ message: 'Failed to fetch MSME details.' });
  }
});

// 5. Update MSME details (Admin or Owner)
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const msme = await MSME.findById(req.params.id);
    if (!msme) {
      return res.status(404).json({ message: 'MSME not found.' });
    }

    // Verify authorization
    if (req.user.role !== 'admin' && msme.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    // Only explicitly listed fields can change. Owners can edit their business details;
    // review status can only be changed by an admin.
    const allowedFields = req.user.role === 'admin'
      ? [...OWNER_EDITABLE_MSME_FIELDS, 'status']
      : OWNER_EDITABLE_MSME_FIELDS;
    const updates = Object.fromEntries(
      allowedFields
        .filter((field) => req.body[field] !== undefined)
        .map((field) => [field, req.body[field]])
    );

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No editable fields provided.' });
    }

    const updatedMsme = await MSME.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    res.json({ message: 'MSME updated successfully', msme: updatedMsme });
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({ message: error.message });
    }
    console.error('Update MSME error:', error);
    res.status(500).json({ message: 'Failed to update MSME.' });
  }
});

// 6. Create support request (Owner only)
router.post('/:id/support', authenticateToken, [
  body('category').notEmpty().withMessage('Support category is required'),
  body('description').notEmpty().withMessage('Description is required'),
  body('expectedTimeline').notEmpty().withMessage('Expected timeline is required'),
  body('priority').isIn(['low', 'medium', 'high']).withMessage('Invalid priority')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const msme = await MSME.findById(req.params.id);
    if (!msme) {
      return res.status(404).json({ message: 'MSME not found.' });
    }

    // Verify authorization
    if (msme.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const { category, description, expectedTimeline, priority, documents } = req.body;

    const request = new SupportRequest({
      msmeId: msme._id,
      category,
      description,
      expectedTimeline,
      priority: priority || 'medium',
      status: 'Requested',
      updates: [{
        status: 'Requested',
        note: `New support request submitted for ${category}.`
      }]
    });

    await request.save();

    res.status(201).json({ message: 'Support request created successfully', request });
  } catch (error) {
    console.error('Create support request error:', error);
    res.status(500).json({ message: 'Failed to submit support request.' });
  }
});

// 7. Get all support requests for an MSME (Owner or Admin)
router.get('/:id/support', authenticateToken, async (req, res) => {
  try {
    const msme = await MSME.findById(req.params.id);
    if (!msme) {
      return res.status(404).json({ message: 'MSME not found.' });
    }

    // Verify authorization
    if (req.user.role !== 'admin' && msme.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const requests = await SupportRequest.find({ msmeId: req.params.id }).sort({ createdAt: -1 });
    res.json({ requests });
  } catch (error) {
    console.error('Get support requests error:', error);
    res.status(500).json({ message: 'Failed to fetch support requests.' });
  }
});

// 8. Get specific support request details
router.get('/support/:requestId', authenticateToken, async (req, res) => {
  try {
    const request = await SupportRequest.findById(req.params.requestId).populate({
      path: 'msmeId',
      populate: { path: 'userId', select: 'name email phone' }
    });

    if (!request) {
      return res.status(404).json({ message: 'Support request not found.' });
    }

    // Verify authorization
    if (req.user.role !== 'admin' && request.msmeId.userId._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    res.json({ request });
  } catch (error) {
    console.error('Get request error:', error);
    res.status(500).json({ message: 'Failed to fetch request details.' });
  }
});

// 9. Update support request status/details (Admin only)
router.put('/support/:requestId', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const request = await SupportRequest.findById(req.params.requestId);
    if (!request) {
      return res.status(404).json({ message: 'Support request not found.' });
    }

    const { status, assignedTo, adminNotes, timelineNote } = req.body;

    const oldStatus = request.status;
    let statusChanged = false;

    if (status && status !== oldStatus) {
      request.status = status;
      statusChanged = true;
      if (status === 'Completed') {
        request.completedAt = new Date();
      }
    }

    if (assignedTo !== undefined) request.assignedTo = assignedTo;
    if (adminNotes !== undefined) request.adminNotes = adminNotes;

    // Append to updates/timeline logs
    if (statusChanged || timelineNote) {
      request.updates.push({
        status: request.status,
        note: timelineNote || `Request status updated from ${oldStatus} to ${request.status}.`
      });
    }

    await request.save();

    // Create notification for MSME owner
    try {
      const msme = await MSME.findById(request.msmeId);
      const userNotification = new Notification({
        userId: msme.userId,
        message: `Your support request "${request.category}" status has been updated to "${request.status}".`,
        type: 'support_status_updated'
      });
      await userNotification.save();
    } catch (e) {
      console.error('Notification failed:', e);
    }

    res.json({ message: 'Support request updated successfully', request });
  } catch (error) {
    console.error('Update request error:', error);
    res.status(500).json({ message: 'Failed to update support request.' });
  }
});

export default router;
