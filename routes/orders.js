import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import mongoose from 'mongoose';
import Order from '../models/Order.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';
import { sendOrderConfirmationEmail, sendShippingEmail, sendCancellationEmail, sendAdminNewOrderAlert } from '../services/emailService.js';

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ordersFilePath = path.join(__dirname, '..', 'data', 'orders.json');

function dbReady() {
  return mongoose.connection.readyState === 1;
}

function generateOrderNumber() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `A5X-${ts}-${rand}`;
}

async function getNextOrderNumber() {
  // Use timestamp-based unique order numbers to avoid duplicates
  // This ensures every order has a truly unique number
  if (dbReady()) {
    try {
      // Find the last order and extract its number
      const lastOrder = await mongoose.model('Order').findOne().sort({ createdAt: -1 });
      if (lastOrder && lastOrder.orderNumber) {
        // Try to parse sequential number (e.g., A5X-000123)
        const match = lastOrder.orderNumber.match(/^A5X-(\d+)$/);
        if (match) {
          const nextNum = parseInt(match[1]) + 1;
          const candidate = `A5X-${String(nextNum).padStart(6, '0')}`;
          // Check if this number already exists (safety check)
          const exists = await mongoose.model('Order').findOne({ orderNumber: candidate });
          if (!exists) return candidate;
        }
      }
      // If we couldn't get sequential, fall back to timestamp-based
      return generateOrderNumber();
    } catch (err) {
      console.error('Error generating order number:', err);
      return generateOrderNumber();
    }
  }
  
  // JSON fallback — use timestamp-based to avoid duplicates
  return generateOrderNumber();
}

async function readOrdersFallback() {
  try {
    const data = await fs.readFile(ordersFilePath, 'utf8');
    return JSON.parse(data);
  } catch {
    return [];
  }
}

async function writeOrdersFallback(orders) {
  await fs.writeFile(ordersFilePath, JSON.stringify(orders, null, 2));
}

// Create new order (Public)
router.post('/', async (req, res) => {
  try {
    const {
      customerName,
      customerEmail,
      customerPhone,
      address,
      items,
      subtotal,
      shippingCost,
      tax,
      discountCode,
      discountAmount,
      total,
      paymentMethod,
      customerNotes
    } = req.body;

    // Validate required fields
    if (!customerName || !customerEmail || !customerPhone || !address || !items || items.length === 0) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // If discount code is provided, increment its usage count
    if (discountCode && discountAmount && discountAmount > 0) {
      try {
        const DiscountCode = mongoose.model('DiscountCode');
        const discount = await DiscountCode.findOne({ code: discountCode.toUpperCase() });
        if (discount) {
          await discount.incrementUsage();
          console.log(`✅ Discount code ${discountCode} usage incremented to ${discount.usesCount + 1}`);
        }
      } catch (discountError) {
        console.error('❌ Failed to increment discount usage:', discountError);
        // Don't block order creation if discount tracking fails
      }
    }

    const orderNumber = await getNextOrderNumber();
    const now = new Date().toISOString();

    // Use MongoDB if connected, otherwise fall back to JSON file
    if (dbReady()) {
      const order = new Order({
        orderNumber,
        customerName, customerEmail, customerPhone, address, items,
        subtotal, shippingCost: shippingCost || 0, tax: tax || 0, 
        discountCode: discountCode || undefined,
        discountAmount: discountAmount || 0,
        total,
        paymentMethod: paymentMethod || 'cod', customerNotes
      });
      await order.save();

      // Send order confirmation email to customer (async, non-blocking)
      sendOrderConfirmationEmail(order).catch(err => {
        console.error(`❌ Order confirmation email failed for ${order.customerEmail}:`, err.message);
        // Email failure doesn't block order creation - logged only
      });

      // Alert admin immediately when new order arrives
      sendAdminNewOrderAlert(order).catch(e => {
        console.error(`❌ ADMIN ALERT FAILED for order #${order.orderNumber}:`, {
          error: e.message,
          customerEmail: order.customerEmail,
          total: order.total,
          timestamp: new Date().toISOString()
        });
        // TODO: Add fallback notification (SMS, webhook, etc.)
      });

      // Track checkout completion for abandoned cart recovery
      try {
        const CustomerEvent = mongoose.model('CustomerEvent');
        const User = mongoose.model('User');
        const user = await User.findOne({ email: order.customerEmail });
        if (user) {
          await CustomerEvent.create({
            userId: user._id,
            email: user.email,
            eventType: 'checkout_completed',
            eventData: {
              orderId: order._id,
              orderNumber: order.orderNumber,
              timestamp: new Date()
            }
          });
          console.log(`✅ Checkout completed tracked for ${order.customerEmail}`);
        }
      } catch (trackError) {
        console.error('❌ Failed to track checkout completion:', trackError);
        // Don't block order creation if tracking fails
      }

      return res.status(201).json({
        success: true,
        message: 'Order placed successfully',
        order: { orderNumber: order.orderNumber, orderId: order._id, total: order.total, status: order.status }
      });
    }

    // JSON fallback — works even when MongoDB is unavailable
    const orders = await readOrdersFallback();
    const newOrder = {
      _id: `order-${Date.now()}`,
      orderNumber,
      customerName, customerEmail, customerPhone, address, items,
      subtotal, shippingCost: shippingCost || 0, tax: tax || 0, total,
      paymentMethod: paymentMethod || 'cod',
      customerNotes: customerNotes || '',
      status: 'pending',
      paymentStatus: 'pending',
      createdAt: now,
      updatedAt: now
    };
    orders.unshift(newOrder);
    await writeOrdersFallback(orders);

    // Send order confirmation email to customer (async, non-blocking)
    sendOrderConfirmationEmail(newOrder).catch(err => {
      console.error(`❌ Order confirmation email failed for ${newOrder.customerEmail}:`, err.message);
      // Email failure doesn't block order creation - logged only
    });

    // Alert admin immediately when new order arrives
    sendAdminNewOrderAlert(newOrder).catch(e => {
      console.error(`❌ ADMIN ALERT FAILED for order #${newOrder.orderNumber}:`, {
        error: e.message,
        customerEmail: newOrder.customerEmail,
        total: newOrder.total,
        timestamp: new Date().toISOString()
      });
      // TODO: Add fallback notification (SMS, webhook, etc.)
    });

    return res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order: { orderNumber: newOrder.orderNumber, orderId: newOrder._id, total: newOrder.total, status: newOrder.status }
    });
  } catch (error) {
    console.error('Error creating order:', error);
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(e => e.message);
      return res.status(400).json({ error: 'Validation failed', details: messages });
    }
    res.status(500).json({ error: 'Failed to create order', detail: error.message });
  }
});

// Get all orders (filtered by user email for customer view, all orders for admin view)
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { status, page = 1, limit = 20, viewAs } = req.query;
    const skip = (page - 1) * limit;
    const isAdmin = req.user.role === 'admin';
    
    console.log('📦 Orders GET Request:', {
      userEmail: req.user.email,
      userRole: req.user.role,
      isAdmin,
      viewAs,
      willFilterByEmail: viewAs === 'customer' || !isAdmin
    });

    if (dbReady()) {
      const query = {};
      
      // If viewAs=customer OR not admin, filter by user's email
      // This allows admins to view their own orders as customers
      if (viewAs === 'customer' || !isAdmin) {
        query.customerEmail = req.user.email;
        console.log('🔍 Filtering orders by email:', req.user.email);
      } else {
        console.log('👑 Admin view - showing all orders');
      }
      
      // Apply status filter if provided
      if (status) {
        query.status = status;
      }
      
      const orders = await Order.find(query).sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit));
      const total = await Order.countDocuments(query);
      
      console.log('✅ Returning', orders.length, 'orders');
      
      return res.json({ orders, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) } });
    }

    // JSON fallback
    let orders = await readOrdersFallback();
    
    // Filter by user email if viewAs=customer OR not admin
    if (viewAs === 'customer' || !isAdmin) {
      orders = orders.filter(o => o.customerEmail === req.user.email);
    }
    
    if (status) orders = orders.filter(o => o.status === status);
    const total = orders.length;
    const paginated = orders.slice(skip, skip + parseInt(limit));
    res.json({ orders: paginated, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    console.error('Error fetching orders:', error);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// Get single order by ID (User can view their own order, Admin can view any)
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';
    
    if (dbReady()) {
      const order = await Order.findById(req.params.id);
      if (!order) return res.status(404).json({ error: 'Order not found' });
      
      // If not admin, verify order belongs to user
      if (!isAdmin && order.customerEmail !== req.user.email) {
        return res.status(403).json({ error: 'Access denied' });
      }
      
      return res.json(order);
    }

    const orders = await readOrdersFallback();
    const order = orders.find(o => o._id === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    // If not admin, verify order belongs to user
    if (!isAdmin && order.customerEmail !== req.user.email) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    res.json(order);
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ error: 'Failed to fetch order' });
  }
});

// Update order status (Admin only)
router.patch('/:id/status', authenticateToken, authorizeRole(['admin']), async (req, res) => {
  try {
    const { status, trackingNumber, courierPartner, adminNotes } = req.body;
    const now = new Date();

    if (dbReady()) {
      const order = await Order.findById(req.params.id);
      if (!order) return res.status(404).json({ error: 'Order not found' });

      if (status) {
        order.status = status;
        
        // Set timestamps and estimated delivery
        if (status === 'confirmed' && !order.confirmedAt) {
          order.confirmedAt = now;
          // Estimate delivery: 5-7 days from confirmation
          const estimatedDays = 6; // average of 5-7
          order.estimatedDelivery = new Date(now.getTime() + estimatedDays * 24 * 60 * 60 * 1000);
        }
        else if (status === 'shipped' && !order.shippedAt) {
          order.shippedAt = now;
          // Update estimate: 3-5 days from shipping
          if (!order.estimatedDelivery) {
            const estimatedDays = 4; // average of 3-5
            order.estimatedDelivery = new Date(now.getTime() + estimatedDays * 24 * 60 * 60 * 1000);
          }
        }
        else if (status === 'out_for_delivery' && !order.outForDeliveryAt) {
          order.outForDeliveryAt = now;
          // Update estimate: delivery today or tomorrow
          if (!order.estimatedDelivery || order.estimatedDelivery < now) {
            order.estimatedDelivery = new Date(now.getTime() + 1 * 24 * 60 * 60 * 1000);
          }
        }
        else if (status === 'delivered' && !order.deliveredAt) {
          order.deliveredAt = now;
          order.estimatedDelivery = now; // actual delivery date
        }
        else if (status === 'cancelled' && !order.cancelledAt) {
          order.cancelledAt = now;
        }
      }
      
      if (trackingNumber) order.trackingNumber = trackingNumber;
      if (courierPartner) order.courierPartner = courierPartner;
      if (adminNotes) order.adminNotes = adminNotes;

      await order.save();

      // Send email immediately — don't await so response is fast
      if (status === 'confirmed') {
        sendOrderConfirmationEmail(order).catch(e => {
          console.error(`❌ CONFIRMATION EMAIL FAILED for order #${order.orderNumber}:`, {
            error: e.message,
            customerEmail: order.customerEmail,
            total: order.total,
            timestamp: new Date().toISOString()
          });
        });
      } else if (status === 'shipped') {
        sendShippingEmail(order).catch(e => {
          console.error(`❌ SHIPPING EMAIL FAILED for order #${order.orderNumber}:`, {
            error: e.message,
            customerEmail: order.customerEmail,
            trackingNumber: order.trackingNumber,
            timestamp: new Date().toISOString()
          });
        });
      } else if (status === 'cancelled') {
        sendCancellationEmail(order, adminNotes || '').catch(e => {
          console.error(`❌ CANCELLATION EMAIL FAILED for order #${order.orderNumber}:`, {
            error: e.message,
            customerEmail: order.customerEmail,
            reason: adminNotes,
            timestamp: new Date().toISOString()
          });
        });
      }

      return res.json({ success: true, message: 'Order updated successfully', order });
    }

    // JSON fallback
    const orders = await readOrdersFallback();
    const idx = orders.findIndex(o => o._id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Order not found' });

    const order = { ...orders[idx] };
    if (status) {
      order.status = status;
      if (status === 'confirmed' && !order.confirmedAt) order.confirmedAt = now.toISOString();
      else if (status === 'shipped' && !order.shippedAt) order.shippedAt = now.toISOString();
      else if (status === 'delivered' && !order.deliveredAt) order.deliveredAt = now.toISOString();
      else if (status === 'cancelled' && !order.cancelledAt) order.cancelledAt = now.toISOString();
    }
    if (trackingNumber) order.trackingNumber = trackingNumber;
    if (adminNotes) order.adminNotes = adminNotes;
    order.updatedAt = now.toISOString();

    orders[idx] = order;
    await writeOrdersFallback(orders);

    // Send email immediately — don't await
    if (status === 'confirmed') {
      sendOrderConfirmationEmail(order).catch(e => {
        console.error(`❌ CONFIRMATION EMAIL FAILED for order #${order.orderNumber}:`, {
          error: e.message,
          customerEmail: order.customerEmail,
          total: order.total,
          timestamp: new Date().toISOString()
        });
      });
    } else if (status === 'shipped') {
      sendShippingEmail(order).catch(e => {
        console.error(`❌ SHIPPING EMAIL FAILED for order #${order.orderNumber}:`, {
          error: e.message,
          customerEmail: order.customerEmail,
          trackingNumber: order.trackingNumber,
          timestamp: new Date().toISOString()
        });
      });
    } else if (status === 'cancelled') {
      sendCancellationEmail(order, adminNotes || '').catch(e => {
        console.error(`❌ CANCELLATION EMAIL FAILED for order #${order.orderNumber}:`, {
          error: e.message,
          customerEmail: order.customerEmail,
          reason: adminNotes,
          timestamp: new Date().toISOString()
        });
      });
    }

    return res.json({ success: true, message: 'Order updated successfully', order });
  } catch (error) {
    console.error('Error updating order:', error);
    res.status(500).json({ error: 'Failed to update order', detail: error.message });
  }
});

// Delete order (Admin only)
router.delete('/:id', authenticateToken, authorizeRole(['admin']), async (req, res) => {
  try {
    if (dbReady()) {
      const order = await Order.findByIdAndDelete(req.params.id);
      if (!order) return res.status(404).json({ error: 'Order not found' });
      return res.json({ success: true, message: 'Order deleted successfully' });
    }

    const orders = await readOrdersFallback();
    const idx = orders.findIndex(o => o._id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Order not found' });
    orders.splice(idx, 1);
    await writeOrdersFallback(orders);
    res.json({ success: true, message: 'Order deleted successfully' });
  } catch (error) {
    console.error('Error deleting order:', error);
    res.status(500).json({ error: 'Failed to delete order' });
  }
});

// Helper function to send order confirmation SMS
async function sendOrderConfirmationSMS(order) {
  try {
    console.log(`📱 SMS to ${order.customerPhone}:`);
    const smsContent = `A5X Industries: Your order #${order.orderNumber} (₹${order.total}) has been confirmed! We'll notify you once shipped. Thank you!`;
    console.log(smsContent);
    
    // TODO: Integrate with Twilio or MSG91 for real SMS
    // Example Twilio code (commented):
    // await twilioClient.messages.create({
    //   body: smsContent,
    //   from: process.env.TWILIO_PHONE,
    //   to: order.customerPhone
    // });
    
  } catch (error) {
    console.error('Error sending SMS:', error);
  }
}

// Helper function to send shipping SMS
async function sendShippingSMS(order) {
  try {
    console.log(`📱 SMS to ${order.customerPhone}:`);
    const smsContent = `A5X Industries: Your order #${order.orderNumber} has been shipped! ${order.trackingNumber ? `Track: ${order.trackingNumber}` : 'Delivery soon!'}`;
    console.log(smsContent);
    
    // TODO: Integrate with Twilio or MSG91 for real SMS
    
  } catch (error) {
    console.error('Error sending shipping SMS:', error);
  }
}

export default router;
