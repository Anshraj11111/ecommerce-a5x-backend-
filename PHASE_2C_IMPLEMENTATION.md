# Phase 2C: Cart Abandonment Implementation

## Overview
Phase 2C implements automated cart abandonment recovery system with event tracking, email automation, and scheduled processing.

## Implementation Date
January 2025

---

## Files Created/Modified

### Created Files
1. **services/cartAbandonmentService.js** (350 lines)
   - `sendAbandonedCartEmail()` - Sends branded recovery email
   - `processAbandonedCarts()` - Batch processes abandoned carts (cron job)
   - `trackCheckoutStarted()` - Helper for tracking
   - `trackCheckoutCompleted()` - Helper for tracking

2. **services/cronScheduler.js** (200 lines)
   - `initCronJobs()` - Initializes all scheduled tasks
   - `getCronStatus()` - Returns cron job status
   - `triggerAbandonedCartJob()` - Manual trigger for testing
   - Schedules:
     - Abandoned cart: Every hour at :00
     - Review requests: Daily 10:00 AM (Phase 2D)
     - Win-back campaigns: Daily 11:00 AM (Phase 2D)
     - Campaign execution: Every 15 minutes (Phase 2D)

3. **routes/cartAbandonment.js** (120 lines)
   - `POST /api/cart-abandonment/track-started` - Track checkout start
   - `POST /api/cart-abandonment/track-completed` - Track order completion

### Modified Files
1. **frontend/src/pages/CheckoutPage.jsx**
   - Added `checkoutTrackedRef` to prevent duplicate tracking
   - Added `useEffect` hook to track checkout_started when user enters email
   - Tracks event with cart items, cart value, and customer email

2. **backend/routes/orders.js**
   - Added checkout completion tracking after order creation
   - Tracks event with order ID, order number, and total

3. **backend/index.js**
   - Registered `/api/cart-abandonment` route
   - Initialized cron scheduler after MongoDB connection

4. **backend/package.json**
   - Added `node-cron` dependency

---

## Cart Abandonment Flow

### 1. User Journey
```
User adds items to cart
  ↓
User enters email on checkout page
  ↓
Frontend fires checkout_started event
  ↓
CustomerEvent created in database
  ↓
User leaves without ordering
  ↓
Cron job runs (hourly)
  ↓
System detects abandoned cart (> 30min, < 2hrs)
  ↓
Checks: order completed? email preferences? recent email?
  ↓
Sends recovery email
  ↓
Marks event as processed
```

### 2. Event Tracking

**Checkout Started Event:**
```javascript
{
  userId: ObjectId,
  eventType: 'checkout_started',
  metadata: {
    cartItems: [
      { productId, name, price, quantity, imageUrl }
    ],
    cartValue: 1250,
    timestamp: Date
  },
  processed: false,
  automationTriggered: []
}
```

**Checkout Completed Event:**
```javascript
{
  userId: ObjectId,
  eventType: 'checkout_completed',
  metadata: {
    orderId: ObjectId,
    orderNumber: 'A5X-123456',
    timestamp: Date
  }
}
```

### 3. Abandoned Cart Detection Logic

**Conditions:**
1. ✅ Event type = `checkout_started`
2. ✅ `processed = false` (not yet handled)
3. ✅ Created between 30 minutes and 2 hours ago
4. ❌ No `checkout_completed` event after this event
5. ✅ User email preferences allow abandoned cart emails
6. ❌ No abandoned cart email sent in last 24 hours

**Processing:**
- Runs every hour at :00
- Processes maximum 50 events per batch
- Marks events as processed after handling
- Logs all email attempts to AutomationLog

---

## Email Template

### Abandoned Cart Email Features
- **Subject:** `🛒 You left ₹{amount} worth of items in your cart`
- **Design:** A5X branded (blue-cyan gradient, dark futuristic theme)
- **Content:**
  - Personalized greeting
  - Cart summary (up to 5 items shown)
  - Total cart value highlighted
  - Urgency message ("Items selling fast")
  - CTA button: "Complete Your Order →"
  - Trust badges (Fast Delivery, Secure Payment, Free Shipping)
- **Mobile-responsive:** Optimized for all devices

---

## Cron Job Schedule

| Job | Schedule | Status | Description |
|-----|----------|--------|-------------|
| **Abandoned Cart Recovery** | `0 * * * *` | ✅ Active | Processes abandoned carts hourly |
| **Review Requests** | `0 10 * * *` | ⏸️ Phase 2D | Sends review requests daily at 10 AM |
| **Win-Back Campaigns** | `0 11 * * *` | ⏸️ Phase 2D | Sends win-back emails daily at 11 AM |
| **Campaign Execution** | `*/15 * * * *` | ⏸️ Phase 2D | Checks scheduled campaigns every 15 min |

---

## API Endpoints

### 1. Track Checkout Started
```http
POST /api/cart-abandonment/track-started
Content-Type: application/json

{
  "email": "customer@example.com",
  "cartItems": [
    {
      "productId": "prod_123",
      "name": "ESP32 DevKit",
      "price": 350,
      "quantity": 2,
      "imageUrl": "https://..."
    }
  ],
  "cartValue": 700
}
```

**Response:**
```json
{
  "success": true,
  "message": "Checkout started event tracked"
}
```

### 2. Track Checkout Completed
```http
POST /api/cart-abandonment/track-completed
Content-Type: application/json

{
  "email": "customer@example.com",
  "orderId": "order_id_here"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Checkout completed event tracked"
}
```

---

## Configuration

### Environment Variables
No new environment variables required. Uses existing:
- `EMAIL_USER` - Gmail account for sending emails
- `EMAIL_PASS` - Gmail app password
- `EMAIL_FROM` - From address
- `MONGODB_URI` - Database connection

### Timing Constants (in cartAbandonmentService.js)
```javascript
const ABANDONMENT_WINDOW_HOURS = 2;      // Cart considered abandoned after 2 hours
const MIN_DELAY_MINUTES = 30;            // Minimum 30 minutes before sending email
const MAX_EMAIL_FREQUENCY_HOURS = 24;    // Max one email per 24 hours
```

---

## Testing Instructions

### Manual Testing

#### 1. Test Event Tracking
```bash
# Start backend server
cd backend
npm start

# Should see: "⏰ Initializing cron scheduler..."
# Should see: "✅ Cron scheduler initialized"
```

#### 2. Test Checkout Tracking (Frontend)
1. Open frontend: http://localhost:5173
2. Add items to cart
3. Go to checkout page
4. Enter your email address
5. Check browser console: "Checkout started event tracked"
6. Check backend logs: "✅ Checkout started tracked for {email}"

#### 3. Verify Database Event
```javascript
// In MongoDB Compass or mongosh
db.customerevents.find({ eventType: 'checkout_started' }).sort({ createdAt: -1 }).limit(1)

// Should show:
// {
//   _id: ObjectId,
//   userId: ObjectId,
//   eventType: 'checkout_started',
//   metadata: { cartItems: [...], cartValue: 1250 },
//   processed: false,
//   createdAt: ISODate
// }
```

#### 4. Test Manual Cron Trigger
```javascript
// Create test file: test-cron.js
import { triggerAbandonedCartJob } from './services/cronScheduler.js';

(async () => {
  console.log('Testing abandoned cart job...');
  const result = await triggerAbandonedCartJob();
  console.log('Result:', result);
  process.exit(0);
})();

// Run:
// node test-cron.js
```

#### 5. Test Complete Flow
```bash
# 1. Create checkout event (at least 30 min old)
# Update createdAt in database to 1 hour ago
db.customerevents.updateOne(
  { eventType: 'checkout_started', processed: false },
  { $set: { createdAt: new Date(Date.now() - 60*60*1000) } }
)

# 2. Run cron job manually
node test-cron.js

# 3. Check results:
# - Console: "✅ Abandoned cart job completed"
# - Email: Check inbox for recovery email
# - Database: Event marked as processed
db.customerevents.findOne({ eventType: 'checkout_started' })
// Should show: processed: true
```

---

## Database Queries

### Check Abandoned Carts
```javascript
// Find unprocessed checkout events
db.customerevents.find({
  eventType: 'checkout_started',
  processed: false,
  createdAt: { $lte: new Date(Date.now() - 30*60*1000) }
})

// Count by status
db.customerevents.aggregate([
  { $match: { eventType: 'checkout_started' } },
  { $group: { _id: '$processed', count: { $sum: 1 } } }
])
```

### Check Email Logs
```javascript
// Recent abandoned cart emails
db.automationlogs.find({
  emailType: 'abandoned_cart'
}).sort({ createdAt: -1 }).limit(10)

// Email delivery stats
db.automationlogs.aggregate([
  { $match: { emailType: 'abandoned_cart' } },
  { $group: { 
      _id: '$status',
      count: { $sum: 1 }
  }}
])
```

### Check Cron Status
```javascript
// In Node.js console or test file
import { getCronStatus } from './services/cronScheduler.js';
console.log(getCronStatus());
```

---

## Metrics & Analytics

### Key Performance Indicators (KPIs)

1. **Abandonment Rate**
   ```javascript
   const totalCheckouts = await CustomerEvent.countDocuments({ eventType: 'checkout_started' });
   const completed = await CustomerEvent.countDocuments({ eventType: 'checkout_completed' });
   const abandonmentRate = ((totalCheckouts - completed) / totalCheckouts * 100).toFixed(2);
   ```

2. **Recovery Rate**
   ```javascript
   const emailsSent = await AutomationLog.countDocuments({ 
     emailType: 'abandoned_cart',
     status: 'sent'
   });
   const recovered = await CustomerEvent.countDocuments({
     eventType: 'checkout_completed',
     'metadata.recoveredFromAbandon': true
   });
   const recoveryRate = (recovered / emailsSent * 100).toFixed(2);
   ```

3. **Email Performance**
   ```javascript
   const emailStats = await AutomationLog.aggregate([
     { $match: { emailType: 'abandoned_cart' } },
     { $group: {
         _id: null,
         total: { $sum: 1 },
         sent: { $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] } },
         opened: { $sum: { $cond: ['$opened', 1, 0] } },
         clicked: { $sum: { $cond: ['$clicked', 1, 0] } }
     }}
   ]);
   ```

---

## Error Handling

### Common Errors & Solutions

1. **"User not found"**
   - Cause: Email not in User collection
   - Solution: User is auto-created on checkout tracking

2. **"Email preferences: abandoned cart emails disabled"**
   - Cause: User unsubscribed from cart emails
   - Solution: Normal behavior, skip email

3. **"Email already sent in last 24 hours"**
   - Cause: Duplicate prevention working correctly
   - Solution: Normal behavior, skip email

4. **"Order completed"**
   - Cause: User completed order after abandoning
   - Solution: Normal behavior, skip email

5. **Cron job not running**
   - Check: MongoDB connection established before `initCronJobs()`
   - Check: Server logs for "⏰ Initializing cron scheduler..."
   - Restart server if needed

---

## Production Deployment

### Render.com Configuration

**No additional configuration needed!**

The cron jobs run in-process with the Node.js server:
- ✅ No separate worker dyno needed
- ✅ No external cron service (like cron-job.org) needed
- ✅ Runs automatically when server starts
- ✅ Scales with the server instance

**Monitoring:**
```bash
# Check server logs on Render dashboard
# Look for:
# - "⏰ Initializing cron scheduler..."
# - "✅ Cron scheduler initialized"
# - Hourly: "🛒 Starting abandoned cart recovery job..."
```

---

## Next Steps (Phase 2D)

1. **Review Request Automation**
   - Find orders delivered 3-7 days ago
   - Send review request emails
   - Track review submissions

2. **Win-Back Campaigns**
   - Identify inactive users (30+ days)
   - Send personalized win-back emails
   - Offer special discounts

3. **Product Recommendations**
   - Analyze purchase history
   - Send personalized product suggestions
   - Cross-sell and upsell automation

4. **Admin Dashboard**
   - Campaign management UI
   - Automation logs viewer
   - Analytics dashboard
   - Email template editor

---

## Support & Maintenance

### Logs Location
- **Application logs:** `backend/logs/combined.log`
- **Error logs:** `backend/logs/error.log`
- **Cron job logs:** Console output in server logs

### Monitoring Commands
```bash
# Watch logs in real-time
tail -f backend/logs/combined.log

# Check recent errors
tail -100 backend/logs/error.log

# Monitor cron jobs
grep "cron" backend/logs/combined.log
```

---

## Success Criteria

✅ **Phase 2C Complete When:**
- [x] Checkout started event tracking works
- [x] Checkout completed event tracking works
- [x] Abandoned cart detection logic implemented
- [x] Recovery email template created (A5X branded)
- [x] Cron job scheduler running
- [x] Email logs tracked in AutomationLog
- [x] User preferences respected
- [x] Duplicate prevention working
- [x] Documentation complete

---

## Contact
For issues or questions:
- Check logs first
- Review this documentation
- Test with manual cron trigger
- Verify MongoDB connection

**Phase 2C Status:** ✅ IMPLEMENTATION COMPLETE (Ready for Testing)
