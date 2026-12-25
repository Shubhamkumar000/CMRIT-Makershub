import express from 'express';
import { body, validationResult } from 'express-validator';
import Resource from '../models/Resource.js';
import { authenticateToken, requireAdmin, optionalAuthenticateToken } from '../middleware/auth.js';
import { escapeRegex } from '../utils/escapeRegex.js';

const router = express.Router();

// 1. Get published resources (Public)
router.get('/', async (req, res) => {
  try {
    const { search, category, type, featured } = req.query;
    const query = { status: 'Published' };

    // Search filter across title, shortDescription, description, tags
    if (search) {
      const regex = new RegExp(escapeRegex(search.toString().trim()), 'i');
      query.$or = [
        { title: regex },
        { shortDescription: regex },
        { description: regex },
        { tags: { $in: [regex] } }
      ];
    }

    // Category filter: handles either DB category name OR tag matching
    // (e.g. category="MSME" will match category or tags containing "MSME")
    if (category && category !== 'all' && category !== 'All') {
      const regex = new RegExp(escapeRegex(category.toString().trim()), 'i');
      query.$or = query.$or || [];
      query.$or.push(
        { category: regex },
        { tags: { $in: [regex] } }
      );
    }

    // Type filter
    if (type && type !== 'all' && type !== 'All') {
      query.type = type;
    }

    // Featured toggle
    if (featured === 'true') {
      query.featured = true;
    }

    const resources = await Resource.find(query).sort({ createdAt: -1 });
    res.json({ resources });
  } catch (error) {
    console.error('Fetch public resources error:', error);
    res.status(500).json({ message: 'Failed to retrieve resources.' });
  }
});

// 2. Get all resources (Admin only)
router.get('/admin', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const resources = await Resource.find().sort({ createdAt: -1 });
    res.json({ resources });
  } catch (error) {
    console.error('Fetch admin resources error:', error);
    res.status(500).json({ message: 'Failed to retrieve resources.' });
  }
});

// 3. Get specific resource details (Public: published only; admins can also see drafts)
router.get('/:id', optionalAuthenticateToken, async (req, res) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user?.role !== 'admin') filter.status = 'Published';
    const resource = await Resource.findOne(filter);
    if (!resource) {
      return res.status(404).json({ message: 'Resource not found.' });
    }
    res.json({ resource });
  } catch (error) {
    console.error('Fetch resource details error:', error);
    res.status(500).json({ message: 'Failed to retrieve resource.' });
  }
});

// 4. Create resource (Admin only)
router.post('/', authenticateToken, requireAdmin, [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('shortDescription').trim().notEmpty().withMessage('Short description is required'),
  body('category').isIn([
    'Government Schemes & Grants',
    'Guides & Documents',
    'Makerspace Resources',
    'Templates',
    'Learning Resources',
    'Important Links'
  ]).withMessage('Invalid category'),
  body('type').isIn(['PDF', 'Document', 'Video', 'External Link', 'Guide', 'Template']).withMessage('Invalid resource type')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      title,
      shortDescription,
      description,
      category,
      type,
      tags,
      fileUrl,
      externalUrl,
      videoUrl,
      thumbnail,
      author,
      organization,
      status,
      featured
    } = req.body;

    const resource = new Resource({
      title,
      shortDescription,
      description: description || '',
      category,
      type,
      tags: tags || [],
      fileUrl: fileUrl || '',
      externalUrl: externalUrl || '',
      videoUrl: videoUrl || '',
      thumbnail: thumbnail || '',
      author: author || '',
      organization: organization || '',
      status: status || 'Draft',
      featured: featured || false
    });

    await resource.save();
    res.status(201).json({ message: 'Resource created successfully', resource });
  } catch (error) {
    console.error('Create resource error:', error);
    res.status(500).json({ message: 'Failed to create resource.' });
  }
});

// 5. Update resource (Admin only)
router.put('/:id', authenticateToken, requireAdmin, [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('shortDescription').trim().notEmpty().withMessage('Short description is required'),
  body('category').isIn([
    'Government Schemes & Grants',
    'Guides & Documents',
    'Makerspace Resources',
    'Templates',
    'Learning Resources',
    'Important Links'
  ]).withMessage('Invalid category'),
  body('type').isIn(['PDF', 'Document', 'Video', 'External Link', 'Guide', 'Template']).withMessage('Invalid resource type')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const resource = await Resource.findById(req.params.id);
    if (!resource) {
      return res.status(404).json({ message: 'Resource not found.' });
    }

    const {
      title,
      shortDescription,
      description,
      category,
      type,
      tags,
      fileUrl,
      externalUrl,
      videoUrl,
      thumbnail,
      author,
      organization,
      status,
      featured
    } = req.body;

    const updatedResource = await Resource.findByIdAndUpdate(req.params.id, {
      title,
      shortDescription,
      description: description || '',
      category,
      type,
      tags: tags || [],
      fileUrl: fileUrl || '',
      externalUrl: externalUrl || '',
      videoUrl: videoUrl || '',
      thumbnail: thumbnail || '',
      author: author || '',
      organization: organization || '',
      status: status || 'Draft',
      featured: featured || false
    }, { new: true });

    res.json({ message: 'Resource updated successfully', resource: updatedResource });
  } catch (error) {
    console.error('Update resource error:', error);
    res.status(500).json({ message: 'Failed to update resource.' });
  }
});

// 6. Delete resource (Admin only)
router.delete('/:id', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const resource = await Resource.findByIdAndDelete(req.params.id);
    if (!resource) {
      return res.status(404).json({ message: 'Resource not found.' });
    }
    res.json({ message: 'Resource deleted successfully' });
  } catch (error) {
    console.error('Delete resource error:', error);
    res.status(500).json({ message: 'Failed to delete resource.' });
  }
});

// 7. Toggle Resource Status (Draft/Published) (Admin only)
router.patch('/:id/status', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const resource = await Resource.findById(req.params.id);
    if (!resource) {
      return res.status(404).json({ message: 'Resource not found.' });
    }

    resource.status = resource.status === 'Published' ? 'Draft' : 'Published';
    await resource.save();

    res.json({ message: `Resource status updated to ${resource.status}`, resource });
  } catch (error) {
    console.error('Toggle status error:', error);
    res.status(500).json({ message: 'Failed to toggle resource status.' });
  }
});

// 8. Toggle Resource Featured (Admin only)
router.patch('/:id/featured', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const resource = await Resource.findById(req.params.id);
    if (!resource) {
      return res.status(404).json({ message: 'Resource not found.' });
    }

    resource.featured = !resource.featured;
    await resource.save();

    res.json({ message: `Resource featured state updated to ${resource.featured}`, resource });
  } catch (error) {
    console.error('Toggle featured error:', error);
    res.status(500).json({ message: 'Failed to toggle featured status.' });
  }
});

// 9. Track View (Public)
router.post('/:id/view', async (req, res) => {
  try {
    const resource = await Resource.findOneAndUpdate(
      { _id: req.params.id, status: 'Published' },
      { $inc: { views: 1 } },
      { new: true }
    );
    if (!resource) {
      return res.status(404).json({ message: 'Resource not found.' });
    }
    res.json({ views: resource.views });
  } catch (error) {
    console.error('Track view error:', error);
    res.status(500).json({ message: 'Failed to track resource view.' });
  }
});

// 10. Track Download (Public)
router.post('/:id/download', async (req, res) => {
  try {
    const resource = await Resource.findOneAndUpdate(
      { _id: req.params.id, status: 'Published' },
      { $inc: { downloads: 1 } },
      { new: true }
    );
    if (!resource) {
      return res.status(404).json({ message: 'Resource not found.' });
    }
    res.json({ downloads: resource.downloads });
  } catch (error) {
    console.error('Track download error:', error);
    res.status(500).json({ message: 'Failed to track resource download.' });
  }
});

export default router;
