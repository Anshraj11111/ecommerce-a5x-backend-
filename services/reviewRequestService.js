/**
 * Review Request Service
 * Phase 2D Implementation
 * 
 * Automatically sends review request emails to customers
 * 3-7 days after their order is delivered
 */

import Order from '../models/Order.js';
import AutomationLog from '../models/AutomationLog.js';
import User from '../models/User.js';
import { sendEmailSafely } from './emailService.js';

/**
 * Send review request email
 */
export async function sendReviewRequestEmail(order) {
  try {
    const user = await User.findOne({ email: order.customerEmail });
    
    if (!user) {
      console.log(`⚠️ User not found for ${order.customerEmail}`);
      return { success: false, error: 'User not found' };
    }
    
    console.log(`⭐ Sending review request to ${order.customerEmail}...`);
    
    // Create product list HTML
    const productsHTML = order.items.slice(0, 3).map(item => `
      <div class="product-item">
        <div class="product-details">
          <div class="product-name">${item.name}</div>
          <div class="product-info">Qty: ${item.quantity} × ₹${item.price}</div>
        </div>
      </div>
    `).join('');
    
    const moreItems = order.items.length > 3 ? `<p style="font-size:13px; color:#94a3b8; margin-top:12px;">+ ${order.items.length - 3} more item(s)</p>` : '';
    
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
    .order-box { background: rgba(0,245,255,0.08); border-radius: 12px; padding: 20px; margin: 20px 0; border: 1px solid rgba(0,245,255,0.3); }
    .order-number { color: #00f5ff; font-weight: 700; font-size: 16px; margin-bottom: 12px; }
    .product-item { padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.1); }
    .product-item:last-child { border-bottom: none; }
    .product-name { color: #fff; font-weight: 600; font-size: 14px; }
    .product-info { font-size: 13px; color: #94a3b8; margin-top: 4px; }
    .stars { text-align: center; margin: 24px 0; }
    .star-btn { display: inline-block; font-size: 32px; margin: 0 4px; cursor: pointer; text-decoration: none; transition: transform 0.2s; }
    .star-btn:hover { transform: scale(1.2); }
    .cta-btn { display: inline-block; background: linear-gradient(135deg, #0066FF, #00f5ff); color: white !important; padding: 14px 32px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 16px; margin-top: 20px; box-shadow: 0 4px 16px rgba(0,245,255,0.4); text-align: center; }
    .footer { text-align: center; padding: 20px; background: rgba(0,102,255,0.05); color: #94a3b8; font-size: 12px; border-top: 1px solid rgba(0,245,255,0.15); }
    .benefits { display: flex; gap: 16px; margin: 24px 0; flex-wrap: wrap; }
    .benefit { flex: 1; min-width: 150px; background: rgba(0,245,255,0.08); border-radius: 8px; padding: 16px; text-align: center; }
    .benefit-icon { font-size: 24px; margin-bottom: 8px; }
    .benefit-text { color: #fff; font-weight: 600; font-size: 13px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>⭐ How Was Your Experience?</h1>
      <p>Help others make informed decisions</p>
    </div>
    <div class="body">
      <p style="font-size:16px; color:#fff;">Hi ${order.customerName}!</p>
      
      <p style="color:#cbd5e1; line-height:1.6;">
        Thank you for your recent purchase from A5X Industries! We hope you're enjoying your new robotics components.
      </p>

      <div class="order-box">
        <div class="order-number">Order #${order.orderNumber}</div>
        ${productsHTML}
        ${moreItems}
      </div>

      <p style="color:#cbd5e1; line-height:1.6; margin-top:24px;">
        We'd love to hear about your experience! Your review helps other makers and robotics enthusiasts make confident purchasing decisions.
      </p>

      <div class="stars">
        <p style="color:#fff; font-size:14px; margin-bottom:16px;">Rate your experience:</p>
        <a href="https://shop.a5x.in/reviews?order=${order.orderNumber}&rating=5" class="star-btn">⭐</a>
        <a href="https://shop.a5x.in/reviews?order=${order.orderNumber}&rating=4" class="star-btn">⭐</a>
        <a href="https://shop.a5x.in/reviews?order=${order.orderNumber}&rating=3" class="star-btn">⭐</a>
        <a href="https://shop.a5x.in/reviews?order=${order.orderNumber}&rating=2" class="star-btn">⭐</a>
        <a href="https://shop.a5x.in/reviews?order=${order.orderNumber}&rating=1" class="star-btn">⭐</a>
      </div>

      <div style="text-align:center; margin:32px 0;">
        <a href="https://shop.a5x.in/reviews?order=${order.orderNumber}" class="cta-btn">Write Your Review →</a>
      </div>

      <div class="benefits">
        <div class="benefit">
          <div class="benefit-icon">🎁</div>
          <div class="benefit-text">Earn Reward Points</div>
        </div>
        <div class="benefit">
          <div class="benefit-icon">🤝</div>
          <div class="benefit-text">Help Our Community</div>
        </div>
        <div class="benefit">
          <div class="benefit-icon">💡</div>
          <div class="benefit-text">Share Your Expertise</div>
        </div>
      </div>

      <p style="color:#94a3b8; font-size:14px; line-height:1.6; margin-top:24px;">
        Your honest feedback helps us improve our products and service. Thank you for being part of the A5X community! 🤖
      </p>

      <p style="margin-top:24px; color:#cbd5e1;">
        Best regards,<br>
        <strong style="color:#00f5ff;">The A5X Industries Team</strong>
      </p>
    </div>
    <div class="footer">
      <p style="color:#fff;"><strong>A5X Industries</strong> — Premium Robotics Components</p>
      <p style="margin-top:8px;">This is a one-time review request for your recent order.</p>
    </div>
  </div>
</body>
</html>`;

    // Send email
    await sendEmailSafely({
      from: process.env.EMAIL_FROM || `A5X Industries <${process.env.EMAIL_USER}>`,
      to: order.customerEmail,
      replyTo: process.env.EMAIL_USER,
      subject: `⭐ How was your A5X order? Share your review!`,
      html
    });

    console.log(`✅ Review request email delivered to ${order.customerEmail}`);
    return { success: true };
  } catch (err) {
    console.error(`❌ REVIEW REQUEST EMAIL FAILED:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Process orders eligible for review requests
 * This should be called daily
 */
export async function processReviewRequests() {
  console.log('\n🔍 Processing review request job...');
  
  try {
    // Find orders delivered 3-7 days ago
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    
    const eligibleOrders = await Order.find({
      status: 'delivered',
      deliveredAt: { $gte: sevenDaysAgo, $lte: threeDaysAgo }
    }).limit(50); // Process 50 at a time
    
    console.log(`📊 Found ${eligibleOrders.length} orders eligible for review requests`);
    
    let emailsSent = 0;
    let skipped = 0;
    
    for (const order of eligibleOrders) {
      try {
        // Check if review request already sent
        const alreadySent = await AutomationLog.findOne({
          emailType: 'review_request',
          'metadata.orderNumber': order.orderNumber,
          status: 'sent'
        });
        
        if (alreadySent) {
          skipped++;
          continue;
        }
        
        // Check user preferences
        const user = await User.findOne({ email: order.customerEmail });
        if (user && !user.canReceiveEmail('review_request')) {
          skipped++;
          continue;
        }
        
        // Log email attempt
        const log = await AutomationLog.logEmail({
          to: order.customerEmail,
          name: order.customerName,
          userId: user?._id,
          emailType: 'review_request',
          subject: '⭐ How was your A5X order? Share your review!',
          triggerType: 'scheduled',
          metadata: {
            orderNumber: order.orderNumber,
            orderId: order._id,
            deliveredAt: order.deliveredAt,
            daysAfterDelivery: Math.round((Date.now() - order.deliveredAt) / (1000 * 60 * 60 * 24))
          }
        });
        
        // Send review request email
        const result = await sendReviewRequestEmail(order);
        
        if (result.success) {
          await AutomationLog.markSent(log._id);
          emailsSent++;
          console.log(`  ✅ Sent to ${order.customerEmail} (Order #${order.orderNumber})`);
        } else {
          await AutomationLog.markFailed(log._id, { message: result.error });
          console.log(`  ❌ Failed for ${order.customerEmail}: ${result.error}`);
        }
        
      } catch (error) {
        console.error(`  ❌ Error processing order ${order.orderNumber}:`, error.message);
      }
    }
    
    console.log(`\n📧 Review request processing complete:`);
    console.log(`  - Emails sent: ${emailsSent}`);
    console.log(`  - Skipped: ${skipped}`);
    console.log(`  - Total processed: ${eligibleOrders.length}\n`);
    
    return { emailsSent, skipped, total: eligibleOrders.length };
  } catch (error) {
    console.error(`❌ Review request processing failed:`, error.message);
    return { error: error.message, emailsSent: 0, skipped: 0, total: 0 };
  }
}
