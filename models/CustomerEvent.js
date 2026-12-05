import mongoose from 'mongoose';

/**
 * CustomerEvent Model
 * Tracks all customer actions for event-driven automation
 * Used for: abandoned cart detection, behavior-based emails, analytics
 */

const customerEventSchema = new mongoose.Schema(
  {
    // Customer identification
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null, // null for guest users
      index: true
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      index: true // For quick lookups by email
    },
    sessionId: {
      type: String,
      default: null,
      index: true // Track anonymous sessions
    },

    // Event details
    eventType: {
      type: String,
      required: true,
      enum: [
        // User events
        'user_signup',
        'user_login',
        'user_logout',
        'profile_updated',
        
        // Shopping events
        'product_viewed',
        'product_added_to_cart',
        'product_removed_from_cart',
        'cart_updated',
        'checkout_started',
        'checkout_abandoned',
        'checkout_completed',
        
        // Order events
        'order_placed',
        'order_confirmed',
        'order_shipped',
        'order_delivered',
        'order_cancelled',
        
        // Engagement events
        'email_opened',
        'email_clicked',
        'review_submitted',
        'support_contacted',
        'page_visited'
      ],
      index: true
    },

    // Event data (flexible JSON for different event types)
    eventData: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
      // Examples:
      // cart_updated: { items: [...], subtotal: 1200, itemCount: 3 }
      // product_viewed: { productId: '...', name: 'Arduino Uno', price: 450 }
      // checkout_abandoned: { cartValue: 1500, itemCount: 5, checkoutUrl: '...' }
    },

    // Metadata
    source: {
      type: String,
      enum: ['web', 'api', 'admin', 'system', 'email'],
      default: 'web'
    },
    userAgent: {
      type: String,
      default: ''
    },
    ipAddress: {
      type: String,
      default: ''
    },
    referrer: {
      type: String,
      default: ''
    },

    // Tracking
    processed: {
      type: Boolean,
      default: false,
      index: true // For automation queue processing
    },
    processedAt: {
      type: Date,
      default: null
    },
    automationsTriggered: [{
      automationType: String,
      triggeredAt: Date,
      success: Boolean
    }]
  },
  { 
    timestamps: true,
    // Auto-delete events older than 90 days (optional cleanup)
    expireAfterSeconds: 90 * 24 * 60 * 60 
  }
);

// Indexes for performance
customerEventSchema.index({ email: 1, eventType: 1, createdAt: -1 });
customerEventSchema.index({ userId: 1, createdAt: -1 });
customerEventSchema.index({ processed: 1, createdAt: -1 });
customerEventSchema.index({ createdAt: -1 }); // For cleanup and analytics

// Static methods

/**
 * Track a customer event
 */
customerEventSchema.statics.track = async function(eventData) {
  try {
    const event = await this.create(eventData);
    console.log(`📊 Event tracked: ${eventData.eventType} for ${eventData.email}`);
    return event;
  } catch (error) {
    console.error(`❌ Failed to track event:`, error.message);
    return null;
  }
};

/**
 * Get unprocessed events for automation
 */
customerEventSchema.statics.getUnprocessed = async function(eventType = null, limit = 100) {
  const query = { processed: false };
  if (eventType) query.eventType = eventType;
  
  return this.find(query)
    .sort({ createdAt: 1 }) // Oldest first (FIFO)
    .limit(limit);
};

/**
 * Get user's recent events
 */
customerEventSchema.statics.getUserEvents = async function(email, limit = 50) {
  return this.find({ email })
    .sort({ createdAt: -1 })
    .limit(limit);
};

/**
 * Check if cart was abandoned
 * Returns true if checkout started but not completed within timeWindow
 */
customerEventSchema.statics.hasAbandonedCart = async function(email, timeWindowHours = 2) {
  const timeWindowMs = timeWindowHours * 60 * 60 * 1000;
  const cutoff = new Date(Date.now() - timeWindowMs);
  
  // Check for checkout_started without checkout_completed
  const checkoutStarted = await this.findOne({
    email,
    eventType: 'checkout_started',
    createdAt: { $gte: cutoff }
  }).sort({ createdAt: -1 });
  
  if (!checkoutStarted) return false;
  
  // Check if order was completed after checkout started
  const orderCompleted = await this.findOne({
    email,
    eventType: { $in: ['checkout_completed', 'order_placed'] },
    createdAt: { $gte: checkoutStarted.createdAt }
  });
  
  return !orderCompleted;
};

/**
 * Get cart abandonment details
 */
customerEventSchema.statics.getAbandonedCartDetails = async function(email) {
  const checkoutEvent = await this.findOne({
    email,
    eventType: 'checkout_started'
  }).sort({ createdAt: -1 });
  
  return checkoutEvent ? checkoutEvent.eventData : null;
};

/**
 * Mark event as processed
 */
customerEventSchema.methods.markProcessed = async function(automationResults = []) {
  this.processed = true;
  this.processedAt = new Date();
  if (automationResults.length > 0) {
    this.automationsTriggered.push(...automationResults);
  }
  return this.save();
};

/**
 * Get user's last activity date
 */
customerEventSchema.statics.getLastActivity = async function(email) {
  const lastEvent = await this.findOne({ email })
    .sort({ createdAt: -1 })
    .select('createdAt eventType');
  
  return lastEvent;
};

export default mongoose.models.CustomerEvent || mongoose.model('CustomerEvent', customerEventSchema);
