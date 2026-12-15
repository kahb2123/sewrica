// src/routes/giveawayRoutes.js
const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/authMiddleware');
const Giveaway = require('../models/Giveaway');
const { uploadGiveawayMedia } = require('../middleware/uploadMiddleware');
const deleteLocalFile = require('../utils/deleteLocalFile');

const getImageUrl = (giveaway) => {
  if (!giveaway.image && !giveaway.imageUrl) return null;
  const image = giveaway.imageUrl || giveaway.image;
  if (/^https?:\/\//i.test(image)) return image;
  if (image.startsWith('/uploads/')) return image;
  if (image.startsWith('uploads/')) return `/${image}`;
  return `/uploads/giveaways/${image}`;
};

const deleteStoredImage = async (giveaway) => {
  const imagePaths = [...new Set([giveaway.imageUrl, giveaway.image].filter(Boolean))];
  await Promise.all(imagePaths.map(deleteLocalFile));
};

// Get current active giveaway
router.get('/active', async (req, res) => {
  try {
    const giveaway = await Giveaway.findOne({ 
      isActive: true,
      startDate: { $lte: new Date() },
      endDate: { $gte: new Date() }
    }).sort({ createdAt: -1 });
    
    if (giveaway) {
      giveaway._doc.imageUrl = getImageUrl(giveaway);
    }
    
    res.json({
      success: true,
      giveaway: giveaway || null
    });
  } catch (error) {
    console.error('Error fetching giveaway:', error);
    res.status(500).json({ message: 'Failed to fetch giveaway', error: error.message });
  }
});

// Get all giveaways (admin)
router.get('/admin/all', protect, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }
    
    const giveaways = await Giveaway.find().sort({ createdAt: -1 });
    
    const giveawaysWithUrls = giveaways.map(g => {
      const gObj = g.toObject();
      gObj.imageUrl = getImageUrl(g);
      return gObj;
    });
    
    res.json({
      success: true,
      giveaways: giveawaysWithUrls
    });
  } catch (error) {
    console.error('Error fetching giveaways:', error);
    res.status(500).json({ message: 'Failed to fetch giveaways', error: error.message });
  }
});

// Create giveaway with image upload (admin)
router.post('/admin/create', protect, authorize('admin'), uploadGiveawayMedia('image'), async (req, res) => {
  try {
    console.log('📝 Creating giveaway...');
    console.log('Request body:', req.body);
    console.log('Request file:', req.file);
    
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }
    
    const { title, description, prize, startDate, endDate } = req.body;
    
    // Validate required fields
    if (!title || !description || !prize || !startDate || !endDate) {
      await deleteLocalFile(req.file?.publicPath);
      return res.status(400).json({ 
        message: 'Missing required fields',
        missing: { 
          title: !title, 
          description: !description, 
          prize: !prize, 
          startDate: !startDate, 
          endDate: !endDate 
        }
      });
    }

    const image = req.file?.publicPath || null;
    const imageUrl = image || '';

    let giveaway;
    try {
      giveaway = await Giveaway.create({
        title,
        description,
        image,
        imageUrl,
        imagePublicId: '',
        prize,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        isActive: true,
        createdBy: req.user._id
      });
    } catch (error) {
      await deleteLocalFile(image);
      throw error;
    }
    
    console.log('✅ Giveaway created:', giveaway._id);
    
    const responseGiveaway = giveaway.toObject();
    responseGiveaway.imageUrl = getImageUrl(giveaway);
    
    res.json({
      success: true,
      message: 'Giveaway created successfully',
      giveaway: responseGiveaway
    });
  } catch (error) {
    console.error('❌ Error creating giveaway:', error);
    res.status(500).json({ 
      message: 'Failed to create giveaway', 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Update giveaway with image upload (admin)
router.put('/admin/:id', protect, authorize('admin'), uploadGiveawayMedia('image'), async (req, res) => {
  try {
    console.log('📝 Updating giveaway:', req.params.id);
    
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }
    
    const { id } = req.params;
    const { title, description, prize, startDate, endDate, isActive } = req.body;
    
    const giveaway = await Giveaway.findById(id);
    if (!giveaway) {
      await deleteLocalFile(req.file?.publicPath);
      return res.status(404).json({ message: 'Giveaway not found' });
    }
    
    // Update fields
    if (title) giveaway.title = title;
    if (description) giveaway.description = description;
    if (prize) giveaway.prize = prize;
    if (startDate) giveaway.startDate = new Date(startDate);
    if (endDate) giveaway.endDate = new Date(endDate);
    if (isActive !== undefined) giveaway.isActive = isActive;
    
    const previousImage = giveaway.imageUrl || giveaway.image;
    if (req.file) {
      giveaway.image = req.file.publicPath;
      giveaway.imageUrl = req.file.publicPath;
      giveaway.imagePublicId = '';
      console.log('✅ New image uploaded:', giveaway.image);
    }
    
    try {
      await giveaway.save();
    } catch (error) {
      await deleteLocalFile(req.file?.publicPath);
      throw error;
    }
    if (req.file) await deleteStoredImage({ image: previousImage });
    console.log('✅ Giveaway updated:', giveaway._id);
    
    const responseGiveaway = giveaway.toObject();
    responseGiveaway.imageUrl = getImageUrl(giveaway);
    
    res.json({
      success: true,
      message: 'Giveaway updated successfully',
      giveaway: responseGiveaway
    });
  } catch (error) {
    console.error('❌ Error updating giveaway:', error);
    res.status(500).json({ 
      message: 'Failed to update giveaway', 
      error: error.message 
    });
  }
});

// Delete giveaway (admin)
router.delete('/admin/:id', protect, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }
    
    const giveaway = await Giveaway.findByIdAndDelete(req.params.id);
    if (giveaway) await deleteStoredImage(giveaway);
    console.log('✅ Giveaway deleted:', req.params.id);
    
    res.json({
      success: true,
      message: 'Giveaway deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting giveaway:', error);
    res.status(500).json({ message: 'Failed to delete giveaway' });
  }
});

module.exports = router;