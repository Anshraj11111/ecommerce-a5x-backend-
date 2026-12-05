import CustomerEvent from '../models/CustomerEvent.js';
import AutomationLog from '../models/AutomationLog.js';
import User from '../models/User.js';
import { sendEmailSafely } from './emailService.js';

/**
 * Cart Abandonment Service
 * Detects abandoned carts and sends recovery emails
 */

/**
 * Send abandoned cart recovery email
 */
export async function sendAbandonedCartEmail(event) {
  try {
    const user = await User.findById(event.userId);
    const email = user ? user.email : event.eventData?.email;
    
    if (!email) {
      throw new Error('No email address found');
    }
    
    console.log(`🛒 Sending abandoned cart email to ${email}...`);
    
    // Get cart details from event eventData
    const cartValue = event.eventData?.cartValue || 0;
    const items = event.eventData?.cartItems || [];
    const checkoutUrl = '/checkout';
    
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
    .cart-box { background: rgba(0,245,255,0.08); border-radius: 12px; padding: 20px; margin: 20px 0; border: 1px solid rgba(0,245,255,0.3); }
    .item { padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.1); display: flex; justify-content: space-between; align-items: center; }
    .item:last-child { border-bottom: none; }
    .item-name { color: #fff; font-weight: 600; }
    .item-details { font-size: 13px; color: #94a3b8; margin-top: 4px; }
    .total-box { background: rgba(0,102,255,0.1); border-radius: 8px; padding: 16px; margin: 20px 0; display: flex; justify-content: space-between; align-items: center; }
    .total-label { color: #cbd5e1; font-size: 16px; }
    .total-amount { color: #00f5ff; font-size: 24px; font-weight: 900; }
    .cta-btn { display: inline-block; background: linear-gradient(135deg, #0066FF, #00f5ff); color: white !important; padding: 14px 32px; border-radius: 10px; text-decoration: none; font-weight: 700; font-size: 16px; margin-top: 20px; box-shadow: 0 4px 16px rgba(0,245,255,0.4); text-align: center; }
    .footer { text-align: center; padding: 20px; background: rgba(0,102,255,0.05); color: #94a3b8; font-size: 12px; border-top: 1px solid rgba(0,245,255,0.15); }
    .urgency { background: rgba(255,165,0,0.1); border-left: 4px solid #ffa500; border-radius: 0 8px 8px 0; padding: 12px 16px; margin: 20px 0; color: #ffd700; font-size: 14px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🛒 You Left Items in Your Cart</h1>
      <p>Complete your order before they're gone!</p>
    </div>
    <div class="body">
      <p style="font-size:16px; color:#fff;">Hi there!</p>
      
      <p style="color:#cbd5e1; line-height:1.6;">
        We noticed you left some amazing robotics components in your cart. 
        Don't miss out — your items are waiting for you!
      </p>

      <div class="cart-box">
        <h3 style="margin:0 0 16px; color:#00f5ff;">Your Cart (${items.length} item${items.length !== 1 ? 's' : ''})</h3>
        ${items.slice(0, 5).map(item => `
          <div class="item">
            <div>
              <div class="item-name">${item.name || item.productName || 'Product'}</div>
              <div class="item-details">Qty: ${item.quantity || item.qty || 1} × ₹${item.price || 0}</div>
            </div>
            <div style="color:#00f5ff; font-weight:700;">₹${(item.price || 0) * (item.quantity || item.qty || 1)}</div>
          </div>
        `).join('')}
        ${items.length > 5 ? `<p style="font-size:13px; color:#94a3b8; margin-top:12px;">+ ${items.length - 5} more item(s)</p>` : ''}
      </div>

      <div class="total-box">
        <div class="total-label">Cart Total:</div>
        <div class="total-amount">₹${cartValue.toLocaleString('en-IN')}</div>
      </div>

      <div class="urgency">
        ⏰ <strong>Hurry!</strong> Items in your cart are selling fast. Complete your order now to secure these products.
      </div>

      <div style="text-align:center; margin:32px 0;">
        <a href="https://shop.a5x.in${checkoutUrl}" class="cta-btn">Complete Your Order →</a>
      </div>

      <div style="background:rgba(0,245,255,0.08); border-radius:8px; padding:16px; margin:24px 0;">
        <div style="display:flex; gap:16px; flex-wrap:wrap;">
          <div style="flex:1; min-width:150px;">
            <div style="font-size:24px; margin-bottom:4px;">📦</div>
            <div style="color:#fff; font-weight:600; font-size:13px;">Fast Delivery</div>
            <div style="color:#94a3b8; font-size:12px;">3-5 business days</div>
          </div>
          <div style="flex:1; min-width:150px;">
            <div style="font-size:24px; margin-bottom:4px;">✅</div>
            <div style="color:#fff; font-weight:600; font-size:13px;">Secure Payment</div>
            <div style="color:#94a3b8; font-size:12px;">COD & Online</div>
          </div>
          <div style="flex:1; min-width:150px;">
            <div style="font-size:24px; margin-bottom:4px;">🎁</div>
            <div style="color:#fff; font-weight:600; font-size:13px;">Free Shipping</div>
            <div style="color:#94a3b8; font-size:12px;">On orders ≥ ₹999</div>
          </div>
        </div>
      </div>

      <p style="color:#94a3b8; font-size:14px; line-height:1.6; margin-top:24px;">
        Need help? Reply to this email or visit our website.<br>
        We're here to help you complete your order! 🤖
      </p>

      <p style="margin-top:24px; color:#cbd5e1;">
        Best regards,<br>
        <strong style="color:#00f5ff;">The A5X Industries Team</strong>
      </p>
    </div>
    <div class="footer">
      <p style="color:#fff;"><strong>A5X Industries</strong> — Premium Robotics Components</p>
      <p style="margin-top:8px;">This is an automated reminder about your cart.</p>
    </div>
  </div>
</body>
</html>`;

    // Send email
    await sendEmailSafely({
      from: process.env.EMAIL_FROM || `A5X Industries <${process.env.EMAIL_USER}>`,
      to: email,
      replyTo: process.env.EMAIL_USER,
      subject: `🛒 You left ₹${cartValue.toLocaleString('en-IN')} worth of items in your cart`,
      html
    });

    console.log(`✅ Abandoned cart email delivered to ${email}`);
    return { success: true };
  } catch (err) {
    console.error(`❌ ABANDONED CART EMAIL FAILED:`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Process abandoned carts and send recovery emails
 * This should be called by a cron job every hour
 */
export async function processAbandonedCarts(hoursWindow = 2) {
  console.log(`\n🔍 Processing abandoned carts (${hoursWindow}hr window)...`);
  
  try {
    const cutoffTime = new Date(Date.now() - hoursWindow * 60 * 60 * 1000);
    const minDelayTime = new Date(Date.now() - 30 * 60 * 1000); // At least 30min old
    
    // Find unprocessed checkout_started events
    const checkoutEvents = await CustomerEvent.find({
      eventType: 'checkout_started',
      processed: false,
      createdAt: { $gte: cutoffTime, $lte: minDelayTime }
    }).sort({ createdAt: 1 }).limit(50); // Process 50 at a time
    
    console.log(`📊 Found ${checkoutEvents.length} checkout events to process`);
    
    let emailsSent = 0;
    let skipped = 0;
    
    for (const event of checkoutEvents) {
      try {
        // Get user
        const user = await User.findById(event.userId);
        if (!user) {
          await event.markProcessed([{
            automationType: 'abandoned_cart_check',
            triggeredAt: new Date(),
            success: false,
            note: 'User not found'
          }]);
          skipped++;
          continue;
        }
        
        // Check if order was completed
        const orderCompleted = await CustomerEvent.findOne({
          userId: event.userId,
          eventType: { $in: ['checkout_completed', 'order_placed'] },
          createdAt: { $gte: event.createdAt }
        });
        
        if (orderCompleted) {
          // Order completed, mark as processed
          await event.markProcessed([{
            automationType: 'abandoned_cart_check',
            triggeredAt: new Date(),
            success: true,
            note: 'Order completed'
          }]);
          skipped++;
          continue;
        }
        
        // Check user preferences
        if (!user.canReceiveEmail('abandoned_cart')) {
          await event.markProcessed([{
            automationType: 'abandoned_cart_check',
            triggeredAt: new Date(),
            success: false,
            note: 'User preferences: abandoned cart emails disabled'
          }]);
          skipped++;
          continue;
        }
        
        // Check if email already sent recently (duplicate prevention)
        const alreadySent = await AutomationLog.wasRecentlySent(
          user.email,
          'abandoned_cart',
          24 // Don't send more than once in 24 hours
        );
        
        if (alreadySent) {
          await event.markProcessed([{
            automationType: 'abandoned_cart_check',
            triggeredAt: new Date(),
            success: false,
            note: 'Email already sent in last 24 hours'
          }]);
          skipped++;
          continue;
        }
        
        // Log email attempt
        const log = await AutomationLog.logEmail({
          to: user.email,
          name: user.name || 'Customer',
          userId: event.userId,
          emailType: 'abandoned_cart',
          subject: `🛒 You left ₹${event.eventData?.cartValue || 0} in your cart`,
          triggerEvent: event._id,
          triggerType: 'event_driven',
          metadata: {
            cartValue: event.eventData?.cartValue || 0,
            itemCount: event.eventData?.cartItems?.length || 0,
            hoursAbandoned: ((Date.now() - event.createdAt) / (1000 * 60 * 60)).toFixed(1)
          }
        });
        
        // Send abandoned cart email
        const result = await sendAbandonedCartEmail(event);
        
        if (result.success) {
          await AutomationLog.markSent(log._id);
          await event.markProcessed([{
            automationType: 'abandoned_cart',
            triggeredAt: new Date(),
            success: true
          }]);
          emailsSent++;
          console.log(`  ✅ Sent to ${user.email}`);
        } else {
          await AutomationLog.markFailed(log._id, { message: result.error });
          console.log(`  ❌ Failed for ${user.email}: ${result.error}`);
        }
        
      } catch (error) {
        console.error(`  ❌ Error processing event ${event._id}:`, error.message);
        await event.markProcessed([{
          automationType: 'abandoned_cart',
          triggeredAt: new Date(),
          success: false,
          note: error.message
        }]);
      }
    }
    
    console.log(`\n📧 Abandoned cart processing complete:`);
    console.log(`  - Emails sent: ${emailsSent}`);
    console.log(`  - Skipped: ${skipped}`);
    console.log(`  - Total processed: ${checkoutEvents.length}\n`);
    
    return { emailsSent, skipped, total: checkoutEvents.length };
  } catch (error) {
    console.error(`❌ Abandoned cart processing failed:`, error.message);
    return { error: error.message, emailsSent: 0, skipped: 0, total: 0 };
  }
}

/**
 * Track checkout started event (called from frontend)
 */
export async function trackCheckoutStarted(checkoutData) {
  try {
    const event = await CustomerEvent.track({
      email: checkoutData.email,
      userId: checkoutData.userId || null,
      sessionId: checkoutData.sessionId || null,
      eventType: 'checkout_started',
      eventData: {
        cartValue: checkoutData.cartValue || 0,
        itemCount: checkoutData.itemCount || 0,
        items: checkoutData.items || [],
        checkoutUrl: '/checkout',
        customerName: checkoutData.customerName || ''
      },
      source: 'web',
      userAgent: checkoutData.userAgent || '',
      ipAddress: checkoutData.ipAddress || ''
    });
    
    console.log(`📊 Checkout started tracked for ${checkoutData.email}`);
    return event;
  } catch (error) {
    console.error(`❌ Failed to track checkout started:`, error.message);
    return null;
  }
}

/**
 * Track checkout completed event (called after order placement)
 */
export async function trackCheckoutCompleted(orderData) {
  try {
    const event = await CustomerEvent.track({
      email: orderData.customerEmail,
      userId: orderData.userId || null,
      eventType: 'checkout_completed',
      eventData: {
        orderId: orderData.orderId,
        orderNumber: orderData.orderNumber,
        total: orderData.total,
        paymentMethod: orderData.paymentMethod
      },
      source: 'web'
    });
    
    console.log(`📊 Checkout completed tracked for ${orderData.customerEmail}`);
    return event;
  } catch (error) {
    console.error(`❌ Failed to track checkout completed:`, error.message);
    return null;
  }
}

