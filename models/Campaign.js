import mongoose from 'mongoose';

/**
 * Campaign Model
 * Marketing campaigns and email broadcasts
 * Used for: product announcements, win-back campaigns, newsletters
 */

const campaignSchema = new mongoose.Schema(
  {
    // Campaign basics
    name: {
      type: String,
      required: true,
      trim: true,
      index: true
    },
    description: {
      type: String,
      default: ''
    },
    type: {
      type: String,
      required: true,
      enum: [
        'product_announcement',    // New product launch
        'win_back',                // Re-engage inactive customers
        'newsletter',              // Regular updates
        'seasonal',                // Holiday/seasonal promotions
        'abandoned_cart_sequence', // Multi-email cart recovery
        'review_request_sequence', // Post-delivery review requests
        'onboarding_sequence',     // Welcome series for new users
        'custom'                   // Custom one-off campaigns
      ],
      index: true
    },

    // Campaign status
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'active', 'paused', 'completed', 'archived'],
      default: 'draft',
      index: true
    },

    // Email content
    emailTemplate: {
      subject: {
        type: String,
        required: true
      },
      preheader: {
        type: String,
        default: ''
      },
      htmlBody: {
        type: String,
        required: true
      },
      textBody: {
        type: String,
        default: ''
      },
      templateVersion: {
        type: String,
        default: 'v1'
      }
    },

    // Targeting
    targetAudience: {
      includeAllUsers: {
        type: Boolean,
        default: false
      },
      userSegment: {
        type: String,
        enum: ['all', 'active', 'inactive', 'new', 'vip', 'custom'],
        default: 'all'
      },
      customFilters: {
        // Flexible filtering
        hasOrdered: { type: Boolean, default: null },
        minOrders: { type: Number, default: 0 },
        lastOrderDaysAgo: { type: Number, default: null },
        inactiveDays: { type: Number, default: null },
        tags: [String],
        excludeEmails: [String]
      },
      estimatedRecipients: {
        type: Number,
        default: 0
      }
    },

    // Scheduling
    schedule: {
      type: {
        type: String,
        enum: ['immediate', 'scheduled', 'recurring'],
        default: 'immediate'
      },
      scheduledFor: {
        type: Date,
        default: null,
        index: true
      },
      recurring: {
        enabled: { type: Boolean, default: false },
        frequency: {
          type: String,
          enum: ['daily', 'weekly', 'monthly'],
          default: null
        },
        dayOfWeek: { type: Number, min: 0, max: 6, default: null }, // 0=Sunday
        dayOfMonth: { type: Number, min: 1, max: 31, default: null },
        timeOfDay: { type: String, default: '10:00' }, // HH:MM format
        nextRunAt: { type: Date, default: null }
      }
    },

    // Campaign metrics
    metrics: {
      totalSent: { type: Number, default: 0 },
      delivered: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      opened: { type: Number, default: 0 },
      clicked: { type: Number, default: 0 },
      unsubscribed: { type: Number, default: 0 },
      revenue: { type: Number, default: 0 }, // Track sales from campaign
      openRate: { type: Number, default: 0 }, // Percentage
      clickRate: { type: Number, default: 0 }, // Percentage
      conversionRate: { type: Number, default: 0 } // Percentage
    },

    // Related data
    productIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product'
    }],
    couponCode: {
      type: String,
      default: ''
    },

    // Execution tracking
    lastSentAt: {
      type: Date,
      default: null
    },
    sentCount: {
      type: Number,
      default: 0
    },
    
    // Creator/owner
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    
    // Settings
    settings: {
      respectUnsubscribe: { type: Boolean, default: true },
      respectEmailPreferences: { type: Boolean, default: true },
      throttleRate: { type: Number, default: 100 }, // Emails per minute
      trackOpens: { type: Boolean, default: true },
      trackClicks: { type: Boolean, default: true }
    }
  },
  { timestamps: true }
);

// Indexes
campaignSchema.index({ status: 1, 'schedule.scheduledFor': 1 });
campaignSchema.index({ type: 1, status: 1 });
campaignSchema.index({ createdBy: 1, createdAt: -1 });
campaignSchema.index({ 'schedule.recurring.nextRunAt': 1 });

// Virtual for open rate percentage
campaignSchema.virtual('openRatePercent').get(function() {
  if (this.metrics.delivered === 0) return 0;
  return ((this.metrics.opened / this.metrics.delivered) * 100).toFixed(2);
});

// Virtual for click rate percentage
campaignSchema.virtual('clickRatePercent').get(function() {
  if (this.metrics.opened === 0) return 0;
  return ((this.metrics.clicked / this.metrics.opened) * 100).toFixed(2);
});

// Static methods

/**
 * Get campaigns ready to send
 */
campaignSchema.statics.getReadyToSend = async function() {
  return this.find({
    status: 'scheduled',
    'schedule.scheduledFor': { $lte: new Date() }
  }).populate('createdBy', 'username email');
};

/**
 * Get active recurring campaigns due for next run
 */
campaignSchema.statics.getRecurringDue = async function() {
  return this.find({
    status: 'active',
    'schedule.recurring.enabled': true,
    'schedule.recurring.nextRunAt': { $lte: new Date() }
  });
};

/**
 * Update campaign metrics
 */
campaignSchema.statics.updateMetrics = async function(campaignId, metricType, increment = 1) {
  const updateField = `metrics.${metricType}`;
  const campaign = await this.findByIdAndUpdate(
    campaignId,
    { $inc: { [updateField]: increment } },
    { new: true }
  );
  
  // Recalculate rates
  if (campaign) {
    campaign.metrics.openRate = campaign.openRatePercent;
    campaign.metrics.clickRate = campaign.clickRatePercent;
    await campaign.save();
  }
  
  return campaign;
};

/**
 * Get campaign analytics summary
 */
campaignSchema.statics.getAnalytics = async function(campaignId) {
  const campaign = await this.findById(campaignId);
  if (!campaign) return null;
  
  return {
    name: campaign.name,
    type: campaign.type,
    status: campaign.status,
    sent: campaign.metrics.totalSent,
    delivered: campaign.metrics.delivered,
    opened: campaign.metrics.opened,
    clicked: campaign.metrics.clicked,
    openRate: `${campaign.openRatePercent}%`,
    clickRate: `${campaign.clickRatePercent}%`,
    revenue: campaign.metrics.revenue,
    sentAt: campaign.lastSentAt
  };
};

/**
 * Mark campaign as sent
 */
campaignSchema.methods.markSent = async function(recipientCount) {
  this.status = 'completed';
  this.lastSentAt = new Date();
  this.sentCount += 1;
  this.metrics.totalSent += recipientCount;
  
  // Update next run time for recurring campaigns
  if (this.schedule.recurring?.enabled) {
    this.status = 'active'; // Keep active for next run
    this.schedule.recurring.nextRunAt = this.calculateNextRun();
  }
  
  return this.save();
};

/**
 * Calculate next run time for recurring campaigns
 */
campaignSchema.methods.calculateNextRun = function() {
  if (!this.schedule.recurring?.enabled) return null;
  
  const now = new Date();
  const { frequency, dayOfWeek, dayOfMonth, timeOfDay } = this.schedule.recurring;
  const [hours, minutes] = (timeOfDay || '10:00').split(':').map(Number);
  
  let nextRun = new Date(now);
  
  switch (frequency) {
    case 'daily':
      nextRun.setDate(nextRun.getDate() + 1);
      nextRun.setHours(hours, minutes, 0, 0);
      break;
      
    case 'weekly':
      nextRun.setDate(nextRun.getDate() + ((7 + dayOfWeek - nextRun.getDay()) % 7 || 7));
      nextRun.setHours(hours, minutes, 0, 0);
      break;
      
    case 'monthly':
      nextRun.setMonth(nextRun.getMonth() + 1);
      nextRun.setDate(Math.min(dayOfMonth, new Date(nextRun.getFullYear(), nextRun.getMonth() + 1, 0).getDate()));
      nextRun.setHours(hours, minutes, 0, 0);
      break;
  }
  
  return nextRun;
};

/**
 * Clone campaign for reuse
 */
campaignSchema.methods.clone = async function(newName) {
  const cloned = new this.constructor({
    ...this.toObject(),
    _id: undefined,
    name: newName || `${this.name} (Copy)`,
    status: 'draft',
    metrics: {
      totalSent: 0,
      delivered: 0,
      failed: 0,
      opened: 0,
      clicked: 0,
      unsubscribed: 0,
      revenue: 0,
      openRate: 0,
      clickRate: 0,
      conversionRate: 0
    },
    lastSentAt: null,
    sentCount: 0,
    createdAt: undefined,
    updatedAt: undefined
  });
  
  return cloned.save();
};

export default mongoose.models.Campaign || mongoose.model('Campaign', campaignSchema);
