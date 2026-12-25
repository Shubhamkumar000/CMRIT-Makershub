import express from 'express';
import { body, validationResult } from 'express-validator';
import StartupApplication from '../models/StartupApplication.js';
import { authenticateToken, requireAdmin, optionalAuthenticateToken } from '../middleware/auth.js';
import { escapeRegex } from '../utils/escapeRegex.js';

const router = express.Router();

// 1. Submit an Incubation Application (Public/Optional Auth)
router.post('/', optionalAuthenticateToken, [
  body('applicantType').isIn(['student', 'faculty', 'external']).withMessage('Invalid applicant type'),
  body('ventureStage').isIn(['startup', 'idea']).withMessage('Invalid venture stage'),
  body('formData').notEmpty().withMessage('Application form data is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { applicantType, ventureStage, formData } = req.body;

    // Generate unique Application ID: CMRIT-[STARTUP/IDEA]-YYYY-XXXXX
    const year = new Date().getFullYear();
    const randomCode = Math.floor(10000 + Math.random() * 90000);
    const applicationId = `CMRIT-${ventureStage.toUpperCase()}-${year}-${randomCode}`;

    const newApplication = new StartupApplication({
      applicationId,
      user: req.user ? req.user.id : undefined,
      applicantType,
      ventureStage,
      status: 'Submitted',
      formData,
      reviewHistory: [{
        status: 'Submitted',
        note: 'Application successfully received.',
        changedBy: formData.founderInformation?.name || formData.personalInfo?.name || 'Applicant'
      }],
      // Pre-populate publicProfile fields with defaults from formData
      publicProfile: {
        startupName: formData.startupBasics?.name || formData.ideaBasics?.title || '',
        founder: formData.founderInformation?.name || formData.personalInfo?.name || '',
        sector: formData.startupBasics?.tagline || '',
        shortDescription: formData.startupBasics?.elevatorPitch || formData.ideaBasics?.elevatorPitch || '',
        currentStage: formData.productStage?.currentStage || (ventureStage === 'idea' ? 'Idea' : 'Prototype')
      }
    });

    await newApplication.save();
    res.status(201).json({
      message: 'Application submitted successfully',
      applicationId,
      status: 'Submitted'
    });
  } catch (error) {
    console.error('Submit application error:', error);
    res.status(500).json({ message: 'Failed to submit incubation application.' });
  }
});

// 2. Get Logged-in User's Application (Authenticated)
router.get('/my-application', authenticateToken, async (req, res) => {
  try {
    const application = await StartupApplication.findOne({ user: req.user.id }).sort({ createdAt: -1 });
    if (!application) {
      return res.json({ application: null });
    }
    res.json({ application });
  } catch (error) {
    console.error('Fetch my-application error:', error);
    res.status(500).json({ message: 'Failed to retrieve application details.' });
  }
});

// 3. Get Published Student Startups (Public Directory)
router.get('/public/student', async (req, res) => {
  try {
    const startups = await StartupApplication.find({
      published: true,
      publishedCategory: 'Student'
    }).select('applicationId publicProfile ventureStage applicantType createdAt');
    res.json({ startups });
  } catch (error) {
    console.error('Fetch student startups error:', error);
    res.status(500).json({ message: 'Failed to retrieve Student startups.' });
  }
});

// 4. Get Published Faculty Startups (Public Directory)
router.get('/public/faculty', async (req, res) => {
  try {
    const startups = await StartupApplication.find({
      published: true,
      publishedCategory: 'Faculty'
    }).select('applicationId publicProfile ventureStage applicantType createdAt');
    res.json({ startups });
  } catch (error) {
    console.error('Fetch faculty startups error:', error);
    res.status(500).json({ message: 'Failed to retrieve Faculty startups.' });
  }
});

// 5. Get Public Details of a Published Startup (Public Detail Modal/View)
router.get('/public/:id', async (req, res) => {
  try {
    const startup = await StartupApplication.findOne({
      _id: req.params.id,
      published: true
    }).select('applicationId publicProfile ventureStage applicantType createdAt');
    if (!startup) {
      return res.status(404).json({ message: 'Startup not found or not published.' });
    }
    res.json({ startup });
  } catch (error) {
    console.error('Fetch public startup details error:', error);
    res.status(500).json({ message: 'Failed to retrieve startup details.' });
  }
});

// 6. Get All Applications (Admin Only)
router.get('/admin', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { search, applicantType, ventureStage, status } = req.query;
    const query = {};

    if (applicantType) query.applicantType = applicantType;
    if (ventureStage) query.ventureStage = ventureStage;
    if (status) query.status = status;

    if (search) {
      const regex = new RegExp(escapeRegex(search.toString().trim()), 'i');
      query.$or = [
        { applicationId: regex },
        { 'publicProfile.startupName': regex },
        { 'publicProfile.founder': regex },
        { 'formData.founderInformation.name': regex },
        { 'formData.personalInfo.name': regex }
      ];
    }

    const applications = await StartupApplication.find(query).sort({ createdAt: -1 });
    res.json({ applications });
  } catch (error) {
    console.error('Admin fetch applications error:', error);
    res.status(500).json({ message: 'Failed to retrieve applications.' });
  }
});

// 7. Get Specific Application Details (Admin Only)
router.get('/admin/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const application = await StartupApplication.findById(req.params.id).populate('user', 'name email');
    if (!application) {
      return res.status(404).json({ message: 'Application not found.' });
    }
    res.json({ application });
  } catch (error) {
    console.error('Admin fetch application details error:', error);
    res.status(500).json({ message: 'Failed to retrieve application details.' });
  }
});

// 8. Update Application Status and Append History (Admin Only)
router.put('/admin/:id/status', authenticateToken, requireAdmin, [
  body('status').isIn(['Submitted', 'Under Review', 'Shortlisted', 'Interview / Discussion', 'Approved', 'Incubated', 'Rejected', 'On Hold']).withMessage('Invalid status'),
  body('note').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { status, note } = req.body;
    const application = await StartupApplication.findById(req.params.id);
    if (!application) {
      return res.status(404).json({ message: 'Application not found.' });
    }

    application.status = status;
    application.reviewHistory.push({
      status,
      note: note || `Status updated to ${status}.`,
      changedBy: req.user.name || 'Admin'
    });

    await application.save();
    res.json({ message: 'Application status updated successfully', application });
  } catch (error) {
    console.error('Admin update application status error:', error);
    res.status(500).json({ message: 'Failed to update status.' });
  }
});

// 9. Update Assignee and Internal Notes (Admin Only)
router.put('/admin/:id/notes', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { adminNotes, assignedTo } = req.body;
    const application = await StartupApplication.findById(req.params.id);
    if (!application) {
      return res.status(404).json({ message: 'Application not found.' });
    }

    if (adminNotes !== undefined) application.adminNotes = adminNotes;
    if (assignedTo !== undefined) application.assignedTo = assignedTo;

    await application.save();
    res.json({ message: 'Internal details updated successfully', application });
  } catch (error) {
    console.error('Admin update internal details error:', error);
    res.status(500).json({ message: 'Failed to update internal details.' });
  }
});

// 10. Update Publishing & Public Profile Directory Info (Admin Only)
router.put('/admin/:id/publish', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { published, publishedCategory, publicProfile } = req.body;
    const application = await StartupApplication.findById(req.params.id);
    if (!application) {
      return res.status(404).json({ message: 'Application not found.' });
    }

    if (published !== undefined) application.published = published;
    if (publishedCategory !== undefined) application.publishedCategory = publishedCategory;
    if (publicProfile !== undefined) {
      application.publicProfile = {
        ...application.publicProfile,
        ...publicProfile
      };
    }

    await application.save();
    res.json({ message: 'Publishing preferences updated successfully', application });
  } catch (error) {
    console.error('Admin update publishing details error:', error);
    res.status(500).json({ message: 'Failed to update publishing details.' });
  }
});

export default router;
