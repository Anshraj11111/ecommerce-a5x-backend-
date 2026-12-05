import express from 'express';
import DiscountCode from '../models/DiscountCode.js';

const router = express.Router();

// Validate discount code
router.post('/validate', async (req, res) => {
  try {
    const { code, cartValue, items = [] } = req.body;

    if (!code) {
      return res.status(400).json({
        success: false,
        valid: false,
        message: 'Discount code is required'
      });
    }

    if (!cartValue || cartValue <= 0) {
      return res.status(400).json({
        success: false,
        valid: false,
        message: 'Valid cart value is required'
      });
    }

    // Find discount code (case-insensitive)
    const discount = await DiscountCode.findOne({ 
      code: code.toUpperCase() 
    });

    if (!discount) {
      return res.json({
        success: true,
        valid: false,
        discount: 0,
        message: 'Invalid discount code'
      });
    }

    // Check if code is valid
    const validationResult = discount.isValid();
    if (!validationResult.valid) {
      return res.json({
        success: true,
        valid: false,
        discount: 0,
        message: validationResult.reason
      });
    }

    // Calculate discount amount
    const calculation = discount.calculateDiscount(cartValue, items);
    
    if (!calculation.applicable) {
      return res.json({
        success: true,
        valid: false,
        discount: 0,
        message: calculation.reason
      });
    }

    // Success - discount applicable
    return res.json({
      success: true,
      valid: true,
      discount: calculation.amount,
      code: discount.code,
      type: discount.type,
      value: discount.value,
      message: `Discount of ₹${calculation.amount} applied successfully!`
    });

  } catch (error) {
    console.error('Discount validation error:', error);
    return res.status(500).json({
      success: false,
      valid: false,
      message: 'Error validating discount code'
    });
  }
});

// Get discount details (admin)
router.get('/:code', async (req, res) => {
  try {
    const discount = await DiscountCode.findOne({ 
      code: req.params.code.toUpperCase() 
    });

    if (!discount) {
      return res.status(404).json({
        success: false,
        message: 'Discount code not found'
      });
    }

    return res.json({
      success: true,
      discount
    });

  } catch (error) {
    console.error('Get discount error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching discount code'
    });
  }
});

// Create new discount code (admin)
router.post('/', async (req, res) => {
  try {
    const discountData = {
      code: req.body.code.toUpperCase(),
      type: req.body.type,
      value: req.body.value,
      minOrderValue: req.body.minOrderValue || 0,
      maxDiscount: req.body.maxDiscount || null,
      usageLimit: req.body.usageLimit || null,
      validFrom: req.body.validFrom || Date.now(),
      validUntil: req.body.validUntil || null,
      isActive: req.body.isActive !== undefined ? req.body.isActive : true,
      applicableCategories: req.body.applicableCategories || [],
      description: req.body.description || ''
    };

    const discount = new DiscountCode(discountData);
    await discount.save();

    return res.status(201).json({
      success: true,
      message: 'Discount code created successfully',
      discount
    });

  } catch (error) {
    console.error('Create discount error:', error);
    
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: 'Discount code already exists'
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Error creating discount code'
    });
  }
});

// Seed initial discount codes
router.post('/seed', async (req, res) => {
  try {
    const codes = [
      {
        code: 'WELCOME15',
        type: 'percentage',
        value: 15,
        minOrderValue: 500,
        maxDiscount: 500,
        description: 'Welcome back! 15% off on orders above ₹500',
        isActive: true
      },
      {
        code: 'FIRST10',
        type: 'percentage',
        value: 10,
        minOrderValue: 300,
        maxDiscount: 300,
        description: 'First order discount - 10% off',
        isActive: true
      },
      {
        code: 'SAVE100',
        type: 'fixed',
        value: 100,
        minOrderValue: 1000,
        description: 'Flat ₹100 off on orders above ₹1000',
        isActive: true
      }
    ];

    const results = [];
    
    for (const codeData of codes) {
      const existing = await DiscountCode.findOne({ code: codeData.code });
      
      if (!existing) {
        const discount = new DiscountCode(codeData);
        await discount.save();
        results.push({ code: codeData.code, status: 'created' });
      } else {
        results.push({ code: codeData.code, status: 'already exists' });
      }
    }

    return res.json({
      success: true,
      message: 'Discount codes seeded',
      results
    });

  } catch (error) {
    console.error('Seed discounts error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error seeding discount codes'
    });
  }
});

// List all discount codes (admin)
router.get('/', async (req, res) => {
  try {
    const discounts = await DiscountCode.find().sort({ createdAt: -1 });

    return res.json({
      success: true,
      count: discounts.length,
      discounts
    });

  } catch (error) {
    console.error('List discounts error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching discount codes'
    });
  }
});

export default router;
