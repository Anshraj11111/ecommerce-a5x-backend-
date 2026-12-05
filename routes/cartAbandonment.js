/**
 * Cart Abandonment Tracking Routes
 * Phase 2C Implementation
 */

import express from 'express';
import CustomerEvent from '../models/CustomerEvent.js';
import User from '../models/User.js';

const router = express.Router();

/**
 * POST /api/cart-abandonment/track-started
 * Track when user starts checkout process
 */
router.post('/track-started', async (req, res) => {
  try {
    const { email, cartItems, cartValue } = req.body;

    if (!email || !cartItems || !Array.isArray(cartItems) || cartItems.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Email and cart items are required'
      });
    }

    // Find or create user record
    let user = await User.findOne({ email });
    if (!user) {
      // Create minimal user record for tracking
      user = await User.create({
        email,
        emailPreferences: {
          marketingEmails: true,
          orderUpdates: true,
          productAnnouncements: false,
          reviewRequests: true,
          winBackCampaigns: true,
          recommendations: true
        }
      });
    }

    // Create checkout_started event
    await CustomerEvent.create({
      userId: user._id,
      email: user.email,
      eventType: 'checkout_started',
      eventData: {
        cartItems,
        cartValue,
        timestamp: new Date()
      }
    });

    console.log(`✅ Checkout started tracked for ${email}`);

    res.json({
      success: true,
      message: 'Checkout started event tracked'
    });

  } catch (error) {
    console.error('❌ Track checkout error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to track checkout event'
    });
  }
});

/**
 * POST /api/cart-abandonment/track-completed
 * Track when user completes order (called from orders.js)
 */
router.post('/track-completed', async (req, res) => {
  try {
    const { email, orderId } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        error: 'Email is required'
      });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    // Create checkout_completed event
    await CustomerEvent.create({
      userId: user._id,
      email: user.email,
      eventType: 'checkout_completed',
      eventData: {
        orderId,
        timestamp: new Date()
      }
    });

    console.log(`✅ Checkout completed tracked for ${email}`);

    res.json({
      success: true,
      message: 'Checkout completed event tracked'
    });

  } catch (error) {
    console.error('❌ Track completed error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to track checkout completion'
    });
  }
});

export default router;
