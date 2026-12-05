import mongoose from 'mongoose';

/**
 * AutomationLog Model
 * Audit trail for all automated emails sent
 * Used for: tracking, debugging, preventing duplicates, analytics
 */

const automationLogSchema = new mongoose.Schema(
  {
    // Recipient details
    recipientEmail: {
      type: String,
      required: true,
      lowercase: true,
      index: true
    },
    recipientName: {
      type: String,
      default: ''
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },

    // Email details
    emailType: {
      type: String,
      required: true,
      enum: [
        'welcome',
        'order_confirmation',
        'order_shipped',
        'order_delivered',
        'order_cancelled',
        'review_request',
        'abandoned_cart',
        'win_back',
        'product_announcement',
        'personalized_recommendation',
        'admin_alert',
        'custom_campaign'
      ],
      index: true
    },
    subject: {
      type: String,
      required: true
    },
    templateVersion: {
      type: String,
      default: 'v1'
    },

    // Campaign/Trigger info
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Campaign',
      default: null,
      index: true
    },
    triggerEvent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerEvent',
      default: null
    },
    triggerType: {
      type: String,
      enum: ['manual', 'scheduled', 'event_driven', 'api'],
      default: 'event_driven'
    },

    // Related entities
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
      index: true
    },
    productIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product'
    }],

    // Delivery status
    status: {
      type: String,
      enum: ['pending', 'sent', 'failed', 'bounced', 'opened', 'clicked'],
      default: 'pending',
      index: true
    },
    provider: {
      type: String,
      enum: ['resend', 'gmail_smtp', 'manual'],
      default: 'resend'
    },
    providerMessageId: {
      type: String,
      default: ''
    },

    // Timestamps
    sentAt: {
      type: Date,
      default: null
    },
    openedAt: {
      type: Date,
      default: null
    },
    clickedAt: {
      type: Date,
      default: null
    },
    bouncedAt: {
      type: Date,
      default: null
    },

    // Error tracking
    error: {
      message: String,
      code: String,
      provider: String
    },
    retryCount: {
      type: Number,
      default: 0
    },
    nextRetryAt: {
      type: Date,
      default: null
    },

    // Engagement tracking
    opened: {
      type: Boolean,
      default: false
    },
    clicked: {
      type: Boolean,
      default: false
    },
    unsubscribed: {
      type: Boolean,
      default: false
    },

    // Metadata
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
      // Store additional context: cart items, products featured, etc.
    }
  },
  { 
    timestamps: true,
    // Auto-delete logs older than 1 year (optional)
    // expireAfterSeconds: 365 * 24 * 60 * 60
  }
);

// Indexes for performance and queries
automationLogSchema.index({ recipientEmail: 1, emailType: 1, createdAt: -1 });
automationLogSchema.index({ status: 1, nextRetryAt: 1 }); // For retry queue
automationLogSchema.index({ campaignId: 1, status: 1 }); // Campaign analytics
automationLogSchema.index({ emailType: 1, sentAt: -1 }); // Email type analytics
automationLogSchema.index({ createdAt: -1 }); // General sorting

// Static methods

/**
 * Log email send attempt
 */
automationLogSchema.statics.logEmail = async function(emailData) {
  try {
    const log = await this.create({
      recipientEmail: emailData.to,
      recipientName: emailData.name || '',
      userId: emailData.userId || null,
      emailType: emailData.emailType,
      subject: emailData.subject,
      status: 'pending',
      provider: emailData.provider || 'resend',
      orderId: emailData.orderId || null,
      productIds: emailData.productIds || [],
      campaignId: emailData.campaignId || null,
      triggerEvent: emailData.triggerEvent || null,
      triggerType: emailData.triggerType || 'event_driven',
      metadata: emailData.metadata || {}
    });
    
    console.log(`📧 Email logged: ${emailData.emailType} to ${emailData.to} (ID: ${log._id})`);
    return log;
  } catch (error) {
    console.error(`❌ Failed to log email:`, error.message);
    return null;
  }
};

/**
 * Mark email as sent successfully
 */
automationLogSchema.statics.markSent = async function(logId, providerMessageId = '') {
  return this.findByIdAndUpdate(
    logId,
    {
      status: 'sent',
      sentAt: new Date(),
      providerMessageId
    },
    { new: true }
  );
};

/**
 * Mark email as failed
 */
automationLogSchema.statics.markFailed = async function(logId, error = {}) {
  const log = await this.findById(logId).select('retryCount');
  if (!log) return null;
  
  const shouldRetry = log.retryCount < 3;
  
  return this.findByIdAndUpdate(
    logId,
    {
      status: 'failed',
      error: {
        message: error.message || 'Unknown error',
        code: error.code || 'UNKNOWN',
        provider: error.provider || ''
      },
      retryCount: log.retryCount + 1,
      nextRetryAt: shouldRetry ? new Date(Date.now() + 15 * 60 * 1000) : null // Retry after 15min
    },
    { new: true }
  );
};

/**
 * Check if email was recently sent (prevent duplicates)
 */
automationLogSchema.statics.wasRecentlySent = async function(email, emailType, hoursWindow = 24) {
  const cutoff = new Date(Date.now() - hoursWindow * 60 * 60 * 1000);
  
  const existingLog = await this.findOne({
    recipientEmail: email.toLowerCase(),
    emailType,
    status: { $in: ['sent', 'pending'] },
    createdAt: { $gte: cutoff }
  });
  
  return !!existingLog;
};

/**
 * Get emails pending retry
 */
automationLogSchema.statics.getPendingRetries = async function(limit = 50) {
  return this.find({
    status: 'failed',
    nextRetryAt: { $lte: new Date() },
    retryCount: { $lt: 3 }
  })
    .limit(limit)
    .sort({ nextRetryAt: 1 });
};

/**
 * Get campaign analytics
 */
automationLogSchema.statics.getCampaignStats = async function(campaignId) {
  return this.aggregate([
    { $match: { campaignId: new mongoose.Types.ObjectId(campaignId) } },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);
};

/**
 * Get email type analytics for date range
 */
automationLogSchema.statics.getEmailTypeStats = async function(startDate, endDate) {
  return this.aggregate([
    {
      $match: {
        createdAt: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: '$emailType',
        sent: {
          $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] }
        },
        failed: {
          $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] }
        },
        opened: {
          $sum: { $cond: ['$opened', 1, 0] }
        },
        clicked: {
          $sum: { $cond: ['$clicked', 1, 0] }
        },
        total: { $sum: 1 }
      }
    },
    { $sort: { total: -1 } }
  ]);
};

/**
 * Mark email as opened (tracking pixel)
 */
automationLogSchema.methods.markOpened = async function() {
  if (!this.opened) {
    this.opened = true;
    this.openedAt = new Date();
    this.status = 'opened';
    return this.save();
  }
  return this;
};

/**
 * Mark email as clicked (link tracking)
 */
automationLogSchema.methods.markClicked = async function() {
  if (!this.clicked) {
    this.clicked = true;
    this.clickedAt = new Date();
    if (this.status === 'sent') {
      this.status = 'clicked';
    }
    return this.save();
  }
  return this;
};

export default mongoose.models.AutomationLog || mongoose.model('AutomationLog', automationLogSchema);
