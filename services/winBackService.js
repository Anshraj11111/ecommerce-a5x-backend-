/**
 * Win-Back Campaign Service
 * Phase 2D Implementation
 * 
 * Re-engages inactive customers who haven't purchased in 30+ days
 * with personalized offers and product recommendations
 */

import User from '../models/User.js';
import Order from '../models/Order.js';
import AutomationLog from '../models/AutomationLog.js';
import Product from '../models/Product.js';
import { sendEmailSafely } from './emailService.js';

/**
 * Send win-back email
 */
export async function sendWinBackEmail(user, lastOrder) {
  try {
    console.log(`🎯 Sending win-back email to ${user.email}...`);
    
    // Calculate days since last purchase
    const daysSinceLastOrder = lastOrder 
      ? Math.round((Date.now() - lastOrder.createdAt) / (1000 * 60 * 60 * 24))
      : 0;
    
    // Get trending products for recommendations
    const trendingProducts = await Product.find({ inStock: true })
      .sort({ salesCount: -1 })
      .limit(3);
    
    const productsHTML = trendingProducts.map(product => `
      <div class="product-card">
        <div class="product-info">
          <div class="product-name">${product.name}</div>
          <div class="product-price">₹${product.price}</div>
          ${product.discount > 0 ? `<div class="product-discount">${product.discount}% OFF</div>` : ''}
        </div>
      </div>
    `).join('');
    
    // Create HTML email
    const html = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: 'Space Grotesk', Arial, sans-serif; background: #02050b; margin: 0; padding: 20px; }
    .container { max-width: 600px; margin: 0 auto; background: #0a0f1a; border-radius: 16px; overflow: hidden; box-shadow: 0 8px 32px rgba(0,245,255,0.2); border: 1px solid rgba(0,245,255,0.15); }
    .header { background: linear-gradient(135deg, #0066FF, #00f5ff); color: white; padding: 32px; text-align: center; position: relative; overflow: hidden; }
    .header::before { content: ''; position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: radial-gradient(circle at 50% 50%, rgba(255,255,255,0.1), transparent 70%); }
    .header h1 { margin: 0; font-size: 28px; position: relative; z-index: 1; font-weight: 900; }
    .header p { margin: 8px 0 0; opacity: 0.9; position: relative; z-index: 1; }
    .body { padding: 32px; color: #e0e7ff; }
    .discount-badge { background: linear-gradient(135deg, #ff6b6b, #ff8787); color: white; padding: 16px 24px; border-radius: 12px; text-align: center; margin: 24px 0; font-size: 24px; font-weight: 900; box-shadow: 0 4px 16px rgba(255,107,107,0.4); }
    .product-card { background: rgba(0,245,255,0.08); border-radius: 12px; padding: 16px; margin: 12px 0; border: 1px solid rgba(0,245,255,0.3); }
    .product-name { color: #fff; font-weight: 600; font-size: 15px; }
    .product-price { color: #00f5ff; font-weight: 700; font-size: 18px; margin-top: 4px; }
    .product-discount { display: inline-block; background: rgba(255,107,107,0.2); color: #ff6b6b; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: 700; margin-top: 4px; }
    .cta-btn { display: inline-block; background: linear-gradient(135deg, #0066FF, #00f5ff); color: white !important; padding: 14px 32px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 16px; margin-top: 20px; box-shadow: 0 4px 16px rgba(0,245,255,0.4); text-align: center; }
    .footer { text-align: center; padding: 20px; background: rgba(0,102,255,0.05); color: #94a3b8; font-size: 12px; border-top: 1px solid rgba(0,245,255,0.15); }
    .features { display: flex; gap: 16px; margin: 24px 0; flex-wrap: wrap; }
    .feature { flex: 1; min-width: 150px; text-align: center; }
    .feature-icon { font-size: 32px; margin-bottom: 8px; }
    .feature-text { color: #cbd5e1; font-size: 13px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🤖 We Miss You!</h1>
      <p>Come back and explore what's new</p>
    </div>
    <div class="body">
      <p style="font-size:16px; color:#fff;">Hi ${user.name || 'there'}!</p>
      
      <p style="color:#cbd5e1; line-height:1.6;">
        It's been a while since we've seen you at A5X Industries! We've been busy adding new products, improving our service, and building amazing things — and we'd love to have you back.
      </p>

      ${daysSinceLastOrder > 0 ? `
      <p style="color:#94a3b8; font-size:14px; margin:16px 0;">
        It's been <strong style="color:#00f5ff;">${daysSinceLastOrder} days</strong> since your last order. We've got some exciting updates for you!
      </p>
      ` : ''}

      <div class="discount-badge">
        🎁 Special Offer: 15% OFF
      </div>

      <p style="color:#cbd5e1; text-align:center; font-size:14px; margin-top:16px;">
        Use code <strong style="color:#00f5ff; font-size:18px;">WELCOME15</strong> at checkout
      </p>

      <h3 style="color:#00f5ff; margin-top:32px; margin-bottom:16px;">🔥 Trending Products</h3>
      
      ${productsHTML}

      <div style="text-align:center; margin:32px 0;">
        <a href="https://shop.a5x.in/shop" class="cta-btn">Start Shopping →</a>
      </div>

      <div class="features">
        <div class="feature">
          <div class="feature-icon">📦</div>
          <div class="feature-text">Fast Delivery<br>3-5 Days</div>
        </div>
        <div class="feature">
          <div class="feature-icon">✅</div>
          <div class="feature-text">Quality Products<br>Guaranteed</div>
        </div>
        <div class="feature">
          <div class="feature-icon">🎁</div>
          <div class="feature-text">Free Shipping<br>On ₹999+</div>
        </div>
      </div>

      <p style="color:#94a3b8; font-size:14px; line-height:1.6; margin-top:24px;">
        Join thousands of makers and robotics enthusiasts who trust A5X Industries for quality components and exceptional service. 🤖
      </p>

      <p style="margin-top:24px; color:#cbd5e1;">
        Looking forward to serving you again!<br>
        <strong style="color:#00f5ff;">The A5X Industries Team</strong>
      </p>
    </div>
    <div class="footer">
      <p style="color:#fff;"><strong>A5X Industries</strong> — Premium Robotics Components</p>
      <p style="margin-top:8px;">
        Not interested? <a href="https://shop.a5x.in/email-preferences/unsubscribe?email=${user.email}&type=win_back" style="color:#00f5ff;">Unsubscribe from win-back emails</a>
      </p>
    </div>
  </div>
</body>
</html>`;

    // Send email
    await sendEmailSafely({
      from: process.env.EMAIL_FROM || `A5X Industries <${process.env.EMAIL_USER}>`,
      to: user.email,
      replyTo: process.env.EMAIL_USER,
      subject: `🤖 We miss you! Here's 15% OFF to welcome you back`,
      html
    });

    console.log(`✅ Win-back email delivered to ${user.email}`);
    return { success: true };
  } catch (err) {
    console.error(`❌ WIN-BACK EMAIL FAILED:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Process inactive users for win-back campaigns
 * This should be called daily
 */
export async function processWinBackCampaigns() {
  console.log('\n🔍 Processing win-back campaigns...');
  
  try {
    // Find users with last order 30+ days ago
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    
    // Get users who have ordered before
    const usersWithOrders = await Order.aggregate([
      {
        $group: {
          _id: '$customerEmail',
          lastOrderDate: { $max: '$createdAt' },
          totalOrders: { $sum: 1 }
        }
      },
      {
        $match: {
          lastOrderDate: { $lte: thirtyDaysAgo }
        }
      },
      {
        $limit: 50 // Process 50 at a time
      }
    ]);
    
    console.log(`📊 Found ${usersWithOrders.length} inactive users`);
    
    let emailsSent = 0;
    let skipped = 0;
    
    for (const userOrder of usersWithOrders) {
      try {
        const user = await User.findOne({ email: userOrder._id });
        
        if (!user) {
          skipped++;
          continue;
        }
        
        // Check if win-back email already sent recently (don't spam)
        const recentlySent = await AutomationLog.wasRecentlySent(
          user.email,
          'win_back',
          90 // Don't send more than once in 90 days
        );
        
        if (recentlySent) {
          skipped++;
          continue;
        }
        
        // Check user preferences
        if (!user.canReceiveEmail('win_back')) {
          skipped++;
          continue;
        }
        
        // Get user's last order for personalization
        const lastOrder = await Order.findOne({ customerEmail: user.email })
          .sort({ createdAt: -1 });
        
        // Log email attempt
        const log = await AutomationLog.logEmail({
          to: user.email,
          name: user.name || 'Customer',
          userId: user._id,
          emailType: 'win_back',
          subject: '🤖 We miss you! Here\'s 15% OFF to welcome you back',
          triggerType: 'scheduled',
          metadata: {
            lastOrderDate: userOrder.lastOrderDate,
            totalOrders: userOrder.totalOrders,
            daysSinceLastOrder: Math.round((Date.now() - userOrder.lastOrderDate) / (1000 * 60 * 60 * 24))
          }
        });
        
        // Send win-back email
        const result = await sendWinBackEmail(user, lastOrder);
        
        if (result.success) {
          await AutomationLog.markSent(log._id);
          emailsSent++;
          console.log(`  ✅ Sent to ${user.email} (${Math.round((Date.now() - userOrder.lastOrderDate) / (1000 * 60 * 60 * 24))} days inactive)`);
        } else {
          await AutomationLog.markFailed(log._id, { message: result.error });
          console.log(`  ❌ Failed for ${user.email}: ${result.error}`);
        }
        
      } catch (error) {
        console.error(`  ❌ Error processing user ${userOrder._id}:`, error.message);
      }
    }
    
    console.log(`\n📧 Win-back campaign processing complete:`);
    console.log(`  - Emails sent: ${emailsSent}`);
    console.log(`  - Skipped: ${skipped}`);
    console.log(`  - Total processed: ${usersWithOrders.length}\n`);
    
    return { emailsSent, skipped, total: usersWithOrders.length };
  } catch (error) {
    console.error(`❌ Win-back campaign processing failed:`, error.message);
    return { error: error.message, emailsSent: 0, skipped: 0, total: 0 };
  }
}
