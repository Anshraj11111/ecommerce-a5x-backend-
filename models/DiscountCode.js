import mongoose from 'mongoose';

const discountCodeSchema = new mongoose.Schema({
  // Code Information
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    index: true
  },
  
  // Discount Type
  type: {
    type: String,
    enum: ['percentage', 'fixed'],
    required: true
  },
  
  // Discount Value
  value: {
    type: Number,
    required: true,
    min: 0
  },
  
  // Constraints
  minOrderValue: {
    type: Number,
    default: 0,
    min: 0
  },
  
  maxDiscount: {
    type: Number,
    default: null // null means no cap
  },
  
  // Usage Limits
  usageLimit: {
    type: Number,
    default: null // null means unlimited
  },
  
  usesCount: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Validity Period
  validFrom: {
    type: Date,
    default: Date.now
  },
  
  validUntil: {
    type: Date,
    default: null // null means no expiry
  },
  
  // Status
  isActive: {
    type: Boolean,
    default: true
  },
  
  // Applicable Products/Categories
  applicableCategories: [{
    type: String
  }],
  
  // Description
  description: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

// Method to validate discount code
discountCodeSchema.methods.isValid = function() {
  const now = new Date();
  
  // Check if active
  if (!this.isActive) {
    return { valid: false, reason: 'This discount code is no longer active' };
  }
  
  // Check usage limit
  if (this.usageLimit && this.usesCount >= this.usageLimit) {
    return { valid: false, reason: 'This discount code has reached its usage limit' };
  }
  
  // Check validity period
  if (this.validFrom && now < this.validFrom) {
    return { valid: false, reason: 'This discount code is not yet valid' };
  }
  
  if (this.validUntil && now > this.validUntil) {
    return { valid: false, reason: 'This discount code has expired' };
  }
  
  return { valid: true };
};

// Method to calculate discount amount
discountCodeSchema.methods.calculateDiscount = function(cartValue, items = []) {
  // Check min order value
  if (cartValue < this.minOrderValue) {
    return {
      applicable: false,
      amount: 0,
      reason: `Minimum order value of ₹${this.minOrderValue} required`
    };
  }
  
  // Check applicable categories
  if (this.applicableCategories.length > 0) {
    const hasApplicableItem = items.some(item => 
      this.applicableCategories.includes(item.category)
    );
    
    if (!hasApplicableItem) {
      return {
        applicable: false,
        amount: 0,
        reason: 'No items in cart match this discount code'
      };
    }
  }
  
  // Calculate discount
  let discountAmount = 0;
  
  if (this.type === 'percentage') {
    discountAmount = Math.round((cartValue * this.value) / 100);
    
    // Apply max discount cap
    if (this.maxDiscount && discountAmount > this.maxDiscount) {
      discountAmount = this.maxDiscount;
    }
  } else {
    // Fixed discount
    discountAmount = this.value;
  }
  
  // Don't exceed cart value
  if (discountAmount > cartValue) {
    discountAmount = cartValue;
  }
  
  return {
    applicable: true,
    amount: discountAmount,
    reason: ''
  };
};

// Method to increment usage count
discountCodeSchema.methods.incrementUsage = async function() {
  this.usesCount += 1;
  await this.save();
};

const DiscountCode = mongoose.model('DiscountCode', discountCodeSchema);

export default DiscountCode;
