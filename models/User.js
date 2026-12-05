import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    username: { 
      type: String, 
      required: true, 
      unique: true, 
      trim: true,
      minlength: 3,
      maxlength: 30
    },
    name: {
      type: String,
      trim: true,
      default: ''
    },
    email: { 
      type: String, 
      required: true, 
      unique: true, 
      lowercase: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    },
    phone: {
      type: String,
      default: ''
    },
    password: { 
      type: String, 
      required: false,
      minlength: 8,
      select: false
    },
    googleId: {
      type: String,
      default: null
    },
    avatar: {
      type: String,
      default: ''
    },
    address: {
      street: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      pincode: { type: String, default: '' },
      landmark: { type: String, default: '' }
    },
    role: { 
      type: String, 
      enum: ["user", "admin"], 
      default: "user"
    },
    isActive: { 
      type: Boolean, 
      default: true
    },
    lastLogin: { 
      type: Date, 
      default: null
    },
    loginAttempts: { 
      type: Number, 
      default: 0
    },
    lockUntil: { 
      type: Date, 
      default: null
    },
    
    // Email preferences and subscription management
    emailPreferences: {
      // Global unsubscribe (opt-out of all marketing emails)
      unsubscribedAll: {
        type: Boolean,
        default: false,
        index: true
      },
      unsubscribedAt: {
        type: Date,
        default: null
      },
      
      // Granular email type preferences
      marketing: {
        type: Boolean,
        default: true // Product announcements, promotions
      },
      transactional: {
        type: Boolean,
        default: true // Order updates, shipping (should always be true)
      },
      newsletter: {
        type: Boolean,
        default: true // Weekly/monthly newsletters
      },
      recommendations: {
        type: Boolean,
        default: true // Personalized product suggestions
      },
      reviews: {
        type: Boolean,
        default: true // Review requests after purchase
      },
      abandonedCart: {
        type: Boolean,
        default: true // Cart abandonment reminders
      },
      
      // Frequency preference
      frequency: {
        type: String,
        enum: ['immediate', 'daily_digest', 'weekly_digest', 'minimal'],
        default: 'immediate'
      },
      
      // Last preference update
      lastUpdated: {
        type: Date,
        default: Date.now
      }
    }
  },
  { timestamps: true }
);

// Hash password before saving
userSchema.pre("save", async function(next) {
  if (!this.isModified("password")) return next();
  if (!this.password) return next(); // Skip for Google OAuth users
  
  try {
    const salt = await bcrypt.genSalt(parseInt(process.env.BCRYPT_ROUNDS || 10));
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Method to compare passwords
userSchema.methods.comparePassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Method to handle login attempts — locks after 10 failed attempts for 5 minutes
userSchema.methods.incLoginAttempts = function() {
  // Reset attempts if lock has expired
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $set: { loginAttempts: 1, lockUntil: null }
    });
  }

  const newAttempts = (this.loginAttempts || 0) + 1;

  // Lock only after 10 failed attempts
  if (newAttempts >= 10) {
    return this.updateOne({
      $set: { loginAttempts: newAttempts, lockUntil: Date.now() + 5 * 60 * 1000 } // 5 minutes
    });
  }

  return this.updateOne({
    $set: { loginAttempts: newAttempts }
  });
};

// Method to reset login attempts
userSchema.methods.resetLoginAttempts = function() {
  return this.updateOne({
    $set: { loginAttempts: 0, lockUntil: null, lastLogin: Date.now() }
  });
};

// Check if account is locked
userSchema.methods.isLocked = function() {
  return this.lockUntil && this.lockUntil > Date.now();
};

// Email preference methods

/**
 * Check if user can receive a specific email type
 */
userSchema.methods.canReceiveEmail = function(emailType) {
  // Always allow transactional emails (order updates, shipping, etc.)
  const transactionalTypes = ['order_confirmation', 'order_shipped', 'order_delivered', 'order_cancelled'];
  if (transactionalTypes.includes(emailType)) {
    return true;
  }
  
  // Check global unsubscribe
  if (this.emailPreferences?.unsubscribedAll) {
    return false;
  }
  
  // Check specific email type preference
  const preferenceMap = {
    'product_announcement': 'marketing',
    'win_back': 'marketing',
    'newsletter': 'newsletter',
    'personalized_recommendation': 'recommendations',
    'review_request': 'reviews',
    'abandoned_cart': 'abandonedCart'
  };
  
  const preferenceKey = preferenceMap[emailType];
  if (preferenceKey && this.emailPreferences) {
    return this.emailPreferences[preferenceKey] !== false;
  }
  
  return true; // Default to allowing if not explicitly disabled
};

/**
 * Unsubscribe from all marketing emails
 */
userSchema.methods.unsubscribeAll = function() {
  if (!this.emailPreferences) {
    this.emailPreferences = {};
  }
  this.emailPreferences.unsubscribedAll = true;
  this.emailPreferences.unsubscribedAt = new Date();
  this.emailPreferences.lastUpdated = new Date();
  return this.save();
};

/**
 * Resubscribe to emails
 */
userSchema.methods.resubscribe = function() {
  if (!this.emailPreferences) {
    this.emailPreferences = {};
  }
  this.emailPreferences.unsubscribedAll = false;
  this.emailPreferences.unsubscribedAt = null;
  this.emailPreferences.lastUpdated = new Date();
  return this.save();
};

/**
 * Update specific email preferences
 */
userSchema.methods.updateEmailPreferences = function(preferences) {
  if (!this.emailPreferences) {
    this.emailPreferences = {};
  }
  
  Object.assign(this.emailPreferences, preferences);
  this.emailPreferences.lastUpdated = new Date();
  return this.save();
};

export default mongoose.models.User || mongoose.model("User", userSchema);
