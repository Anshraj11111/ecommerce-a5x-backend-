/**
 * Cart Abandonment Testing Script
 * Phase 2C
 * 
 * Tests the complete cart abandonment flow
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CustomerEvent from './models/CustomerEvent.js';
import AutomationLog from './models/AutomationLog.js';
import User from './models/User.js';
import { triggerAbandonedCartJob } from './services/cronScheduler.js';

dotenv.config();

async function testCartAbandonment() {
  try {
    console.log('🧪 Starting Cart Abandonment Tests...\n');

    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // ============================================================
    // TEST 1: Check Recent Checkout Events
    // ============================================================
    console.log('📊 TEST 1: Recent Checkout Events');
    console.log('═'.repeat(50));
    
    const recentCheckouts = await CustomerEvent.find({
      eventType: 'checkout_started'
    }).sort({ createdAt: -1 }).limit(5);
    
    console.log(`Found ${recentCheckouts.length} checkout events:`);
    recentCheckouts.forEach((event, i) => {
      const user = event.userId ? event.userId.toString().slice(-6) : 'unknown';
      const value = event.metadata?.cartValue || 0;
      const processed = event.processed ? '✅' : '❌';
      const age = Math.round((Date.now() - event.createdAt) / (1000 * 60));
      console.log(`  ${i+1}. User: ...${user} | Value: ₹${value} | Age: ${age}min | Processed: ${processed}`);
    });
    console.log('');

    // ============================================================
    // TEST 2: Check Completed Orders
    // ============================================================
    console.log('📊 TEST 2: Recent Order Completions');
    console.log('═'.repeat(50));
    
    const recentCompletions = await CustomerEvent.find({
      eventType: 'checkout_completed'
    }).sort({ createdAt: -1 }).limit(5);
    
    console.log(`Found ${recentCompletions.length} order completions:`);
    recentCompletions.forEach((event, i) => {
      const user = event.userId ? event.userId.toString().slice(-6) : 'unknown';
      const orderId = event.metadata?.orderNumber || 'unknown';
      const age = Math.round((Date.now() - event.createdAt) / (1000 * 60));
      console.log(`  ${i+1}. User: ...${user} | Order: ${orderId} | Age: ${age}min ago`);
    });
    console.log('');

    // ============================================================
    // TEST 3: Abandoned Cart Statistics
    // ============================================================
    console.log('📊 TEST 3: Abandoned Cart Statistics');
    console.log('═'.repeat(50));
    
    const totalCheckouts = await CustomerEvent.countDocuments({ eventType: 'checkout_started' });
    const totalCompletions = await CustomerEvent.countDocuments({ eventType: 'checkout_completed' });
    const unprocessedAbandoned = await CustomerEvent.countDocuments({
      eventType: 'checkout_started',
      processed: false
    });
    
    const abandonmentRate = totalCheckouts > 0 
      ? ((totalCheckouts - totalCompletions) / totalCheckouts * 100).toFixed(2)
      : 0;
    
    console.log(`Total checkouts started: ${totalCheckouts}`);
    console.log(`Total orders completed: ${totalCompletions}`);
    console.log(`Abandonment rate: ${abandonmentRate}%`);
    console.log(`Unprocessed abandoned carts: ${unprocessedAbandoned}`);
    console.log('');

    // ============================================================
    // TEST 4: Email Log Statistics
    // ============================================================
    console.log('📊 TEST 4: Email Log Statistics');
    console.log('═'.repeat(50));
    
    const emailStats = await AutomationLog.aggregate([
      { $match: { emailType: 'abandoned_cart' } },
      { $group: {
          _id: '$status',
          count: { $sum: 1 }
      }}
    ]);
    
    console.log('Abandoned cart emails:');
    if (emailStats.length === 0) {
      console.log('  No emails sent yet');
    } else {
      emailStats.forEach(stat => {
        console.log(`  ${stat._id}: ${stat.count}`);
      });
    }
    
    const recentEmails = await AutomationLog.find({
      emailType: 'abandoned_cart'
    }).sort({ createdAt: -1 }).limit(3);
    
    if (recentEmails.length > 0) {
      console.log('\nRecent emails:');
      recentEmails.forEach((email, i) => {
        const age = Math.round((Date.now() - email.createdAt) / (1000 * 60));
        console.log(`  ${i+1}. To: ${email.to} | Status: ${email.status} | ${age}min ago`);
      });
    }
    console.log('');

    // ============================================================
    // TEST 5: Create Test Abandoned Cart (Optional)
    // ============================================================
    const createTest = process.argv.includes('--create-test');
    
    if (createTest) {
      console.log('🧪 TEST 5: Creating Test Abandoned Cart');
      console.log('═'.repeat(50));
      
      // Find or create test user
      let testUser = await User.findOne({ email: 'test-abandon@a5x.in' });
      if (!testUser) {
        testUser = await User.create({
          username: 'test-abandon',
          email: 'test-abandon@a5x.in',
          name: 'Test User',
          password: 'test1234',
          emailPreferences: {
            marketingEmails: true,
            orderUpdates: true,
            abandonedCart: true,
            reviewRequests: true,
            winBackCampaigns: true,
            recommendations: true
          }
        });
        console.log('✅ Created test user: test-abandon@a5x.in');
      } else {
        console.log('✅ Found existing test user');
      }
      
      // Create abandoned cart event (1 hour old)
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      
      const testEvent = await CustomerEvent.create({
        userId: testUser._id,
        email: testUser.email,
        eventType: 'checkout_started',
        eventData: {
          cartItems: [
            { name: 'ESP32 DevKit', price: 350, quantity: 2 },
            { name: 'Arduino Uno R3', price: 450, quantity: 1 }
          ],
          cartValue: 1150,
          timestamp: oneHourAgo
        },
        processed: false,
        createdAt: oneHourAgo
      });
      
      console.log('✅ Created test abandoned cart event');
      console.log(`   Event ID: ${testEvent._id}`);
      console.log(`   User: ${testUser.email}`);
      console.log(`   Cart Value: ₹${testEvent.eventData.cartValue}`);
      console.log(`   Age: 1 hour`);
      console.log('');
    }

    // ============================================================
    // TEST 6: Manual Cron Trigger (Optional)
    // ============================================================
    const runCron = process.argv.includes('--run-cron');
    
    if (runCron) {
      console.log('🤖 TEST 6: Running Abandoned Cart Job');
      console.log('═'.repeat(50));
      
      const result = await triggerAbandonedCartJob();
      
      console.log('\n✅ Job completed!');
      console.log(`   Emails sent: ${result.emailsSent}`);
      console.log(`   Skipped: ${result.skipped}`);
      console.log(`   Total processed: ${result.total}`);
      console.log('');
    }

    // ============================================================
    // TEST 7: Eligibility Check
    // ============================================================
    console.log('📊 TEST 7: Eligible for Recovery Email');
    console.log('═'.repeat(50));
    
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    
    const eligibleEvents = await CustomerEvent.find({
      eventType: 'checkout_started',
      processed: false,
      createdAt: { $gte: twoHoursAgo, $lte: thirtyMinAgo }
    });
    
    console.log(`Found ${eligibleEvents.length} carts eligible for recovery:`);
    
    for (const event of eligibleEvents) {
      const user = await User.findById(event.userId);
      if (user) {
        const age = Math.round((Date.now() - event.createdAt) / (1000 * 60));
        const canSend = user.canReceiveEmail('abandoned_cart');
        const recentlySent = await AutomationLog.wasRecentlySent(user.email, 'abandoned_cart', 24);
        
        console.log(`  - ${user.email}`);
        console.log(`    Cart: ₹${event.metadata?.cartValue || 0} | Age: ${age}min`);
        console.log(`    Can receive: ${canSend ? '✅' : '❌'} | Recently sent: ${recentlySent ? '❌' : '✅'}`);
      }
    }
    
    if (eligibleEvents.length === 0) {
      console.log('  No carts eligible at this time');
      console.log('  (Need carts between 30 min and 2 hours old)');
    }
    console.log('');

    // ============================================================
    // Summary
    // ============================================================
    console.log('✅ All Tests Complete!\n');
    console.log('📝 Summary:');
    console.log(`   Total checkouts: ${totalCheckouts}`);
    console.log(`   Abandoned: ${unprocessedAbandoned}`);
    console.log(`   Eligible for email: ${eligibleEvents.length}`);
    console.log('');
    
    console.log('💡 Usage:');
    console.log('   node test-cart-abandonment.js                    # Run all checks');
    console.log('   node test-cart-abandonment.js --create-test      # Create test cart');
    console.log('   node test-cart-abandonment.js --run-cron         # Trigger cron job');
    console.log('   node test-cart-abandonment.js --create-test --run-cron  # Both');
    console.log('');

  } catch (error) {
    console.error('❌ Test failed:', error);
  } finally {
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB');
  }
}

// Run tests
testCartAbandonment();
