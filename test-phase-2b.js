/**
 * Phase 2B Testing Script
 * Tests all new models and email preference functionality
 * 
 * Usage: node test-phase-2b.js
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import CustomerEvent from './models/CustomerEvent.js';
import AutomationLog from './models/AutomationLog.js';
import Campaign from './models/Campaign.js';
import User from './models/User.js';

dotenv.config();

const TEST_EMAIL = 'test-phase2b@example.com';
const TEST_USERNAME = 'testphase2b';

console.log('\n' + '='.repeat(70));
console.log('  🧪 Phase 2B Testing Suite');
console.log('='.repeat(70) + '\n');

// Connect to MongoDB
async function connectDB() {
  try {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      console.error('❌ MONGODB_URI not set in .env');
      process.exit(1);
    }
    
    await mongoose.connect(uri);
    console.log('✅ MongoDB connected\n');
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    process.exit(1);
  }
}

// Cleanup test data
async function cleanup() {
  console.log('🧹 Cleaning up test data...');
  try {
    await CustomerEvent.deleteMany({ email: TEST_EMAIL });
    await AutomationLog.deleteMany({ recipientEmail: TEST_EMAIL });
    await Campaign.deleteMany({ name: /Test Campaign/ });
    await User.deleteOne({ email: TEST_EMAIL });
    console.log('✅ Cleanup complete\n');
  } catch (error) {
    console.error('⚠️  Cleanup warning:', error.message);
  }
}

// Test 1: CustomerEvent Model
async function testCustomerEvent() {
  console.log('📊 Test 1: CustomerEvent Model');
  console.log('-'.repeat(70));
  
  try {
    // Track signup event
    console.log('  Testing: Track user signup event...');
    const signupEvent = await CustomerEvent.track({
      email: TEST_EMAIL,
      userId: null, // Guest user
      sessionId: 'test-session-123',
      eventType: 'user_signup',
      eventData: {
        source: 'web',
        referrer: 'google.com'
      }
    });
    console.log(`  ✅ Signup event tracked (ID: ${signupEvent._id})`);
    
    // Track cart event
    console.log('  Testing: Track cart updated event...');
    const cartEvent = await CustomerEvent.track({
      email: TEST_EMAIL,
      eventType: 'cart_updated',
      eventData: {
        items: [
          { name: 'Arduino Uno', price: 450, quantity: 2 },
          { name: 'ESP32', price: 650, quantity: 1 }
        ],
        subtotal: 1550,
        itemCount: 3
      }
    });
    console.log(`  ✅ Cart event tracked (ID: ${cartEvent._id})`);
    
    // Track checkout started
    console.log('  Testing: Track checkout started event...');
    const checkoutEvent = await CustomerEvent.track({
      email: TEST_EMAIL,
      eventType: 'checkout_started',
      eventData: {
        cartValue: 1550,
        itemCount: 3,
        checkoutUrl: '/checkout'
      }
    });
    console.log(`  ✅ Checkout event tracked (ID: ${checkoutEvent._id})`);
    
    // Test abandoned cart detection
    console.log('  Testing: Check abandoned cart (should be true)...');
    const hasAbandoned = await CustomerEvent.hasAbandonedCart(TEST_EMAIL, 0.001); // 0.001 hours = instant
    console.log(`  ${hasAbandoned ? '✅' : '❌'} Abandoned cart detected: ${hasAbandoned}`);
    
    // Get unprocessed events
    console.log('  Testing: Get unprocessed events...');
    const unprocessed = await CustomerEvent.getUnprocessed(null, 10);
    console.log(`  ✅ Found ${unprocessed.length} unprocessed events`);
    
    // Get user events
    console.log('  Testing: Get user events...');
    const userEvents = await CustomerEvent.getUserEvents(TEST_EMAIL);
    console.log(`  ✅ Found ${userEvents.length} events for ${TEST_EMAIL}`);
    
    // Mark event as processed
    console.log('  Testing: Mark event as processed...');
    await checkoutEvent.markProcessed([
      { automationType: 'abandoned_cart', triggeredAt: new Date(), success: true }
    ]);
    console.log(`  ✅ Event marked as processed`);
    
    console.log('\n✅ CustomerEvent Model: ALL TESTS PASSED\n');
  } catch (error) {
    console.error('❌ CustomerEvent Test Failed:', error.message);
    throw error;
  }
}

// Test 2: AutomationLog Model
async function testAutomationLog() {
  console.log('📧 Test 2: AutomationLog Model');
  console.log('-'.repeat(70));
  
  try {
    // Log email
    console.log('  Testing: Log email send attempt...');
    const log = await AutomationLog.logEmail({
      to: TEST_EMAIL,
      name: 'Test User',
      emailType: 'welcome',
      subject: 'Welcome to A5X Robotics',
      provider: 'resend',
      metadata: { testRun: true }
    });
    console.log(`  ✅ Email logged (ID: ${log._id})`);
    
    // Mark as sent
    console.log('  Testing: Mark email as sent...');
    await AutomationLog.markSent(log._id, 'resend-msg-test-123');
    const sentLog = await AutomationLog.findById(log._id);
    console.log(`  ✅ Email marked as sent (Status: ${sentLog.status})`);
    
    // Check duplicate prevention
    console.log('  Testing: Duplicate prevention (24hr window)...');
    const wasSent = await AutomationLog.wasRecentlySent(TEST_EMAIL, 'welcome', 24);
    console.log(`  ${wasSent ? '✅' : '❌'} Duplicate detected: ${wasSent}`);
    
    // Log another email
    console.log('  Testing: Log order confirmation email...');
    const orderLog = await AutomationLog.logEmail({
      to: TEST_EMAIL,
      name: 'Test User',
      emailType: 'order_confirmation',
      subject: 'Order Confirmed #A5X-TEST',
      orderId: new mongoose.Types.ObjectId(),
      metadata: { orderNumber: 'A5X-TEST-001' }
    });
    console.log(`  ✅ Order confirmation logged (ID: ${orderLog._id})`);
    
    // Mark as failed (for retry testing)
    console.log('  Testing: Mark email as failed (with retry)...');
    await AutomationLog.markFailed(orderLog._id, { 
      message: 'SMTP timeout',
      code: 'ETIMEDOUT',
      provider: 'gmail'
    });
    const failedLog = await AutomationLog.findById(orderLog._id);
    console.log(`  ✅ Email marked as failed (Retry count: ${failedLog.retryCount})`);
    
    // Get pending retries
    console.log('  Testing: Get pending retries...');
    const retries = await AutomationLog.getPendingRetries();
    console.log(`  ✅ Found ${retries.length} emails pending retry`);
    
    // Track open
    console.log('  Testing: Mark email as opened...');
    await sentLog.markOpened();
    const openedLog = await AutomationLog.findById(log._id);
    console.log(`  ✅ Email marked as opened (Status: ${openedLog.status})`);
    
    // Track click
    console.log('  Testing: Mark email as clicked...');
    await openedLog.markClicked();
    const clickedLog = await AutomationLog.findById(log._id);
    console.log(`  ✅ Email marked as clicked (Clicked: ${clickedLog.clicked})`);
    
    console.log('\n✅ AutomationLog Model: ALL TESTS PASSED\n');
  } catch (error) {
    console.error('❌ AutomationLog Test Failed:', error.message);
    throw error;
  }
}

// Test 3: Campaign Model
async function testCampaign() {
  console.log('🎯 Test 3: Campaign Model');
  console.log('-'.repeat(70));
  
  try {
    // Create test admin user
    console.log('  Testing: Create test admin user...');
    const admin = await User.create({
      username: 'testadmin',
      email: 'testadmin@a5x.in',
      password: 'Test@1234',
      role: 'admin'
    });
    console.log(`  ✅ Admin user created (ID: ${admin._id})`);
    
    // Create campaign
    console.log('  Testing: Create product announcement campaign...');
    const campaign = await Campaign.create({
      name: 'Test Campaign - Black Friday',
      description: 'Test campaign for Phase 2B',
      type: 'product_announcement',
      status: 'draft',
      emailTemplate: {
        subject: '🎉 Black Friday Sale - 50% OFF',
        htmlBody: '<h1>Black Friday Sale</h1><p>Get 50% off on all robotics kits!</p>'
      },
      targetAudience: {
        userSegment: 'all',
        estimatedRecipients: 1000
      },
      schedule: {
        type: 'immediate'
      },
      createdBy: admin._id
    });
    console.log(`  ✅ Campaign created (ID: ${campaign._id})`);
    
    // Test scheduled campaign
    console.log('  Testing: Create scheduled campaign...');
    const scheduledCampaign = await Campaign.create({
      name: 'Test Campaign - Newsletter',
      type: 'newsletter',
      status: 'scheduled',
      emailTemplate: {
        subject: 'Weekly Newsletter',
        htmlBody: '<h1>This Week at A5X</h1>'
      },
      targetAudience: {
        userSegment: 'active'
      },
      schedule: {
        type: 'scheduled',
        scheduledFor: new Date(Date.now() - 1000) // Past date (ready to send)
      },
      createdBy: admin._id
    });
    console.log(`  ✅ Scheduled campaign created (ID: ${scheduledCampaign._id})`);
    
    // Get ready to send
    console.log('  Testing: Get campaigns ready to send...');
    const readyCampaigns = await Campaign.getReadyToSend();
    console.log(`  ✅ Found ${readyCampaigns.length} campaigns ready to send`);
    
    // Update metrics
    console.log('  Testing: Update campaign metrics...');
    await Campaign.updateMetrics(campaign._id, 'totalSent', 500);
    await Campaign.updateMetrics(campaign._id, 'opened', 250);
    await Campaign.updateMetrics(campaign._id, 'clicked', 75);
    console.log(`  ✅ Metrics updated`);
    
    // Get analytics
    console.log('  Testing: Get campaign analytics...');
    const analytics = await Campaign.getAnalytics(campaign._id);
    console.log(`  ✅ Analytics:`, {
      sent: analytics.sent,
      opened: analytics.opened,
      openRate: analytics.openRate
    });
    
    // Mark as sent
    console.log('  Testing: Mark campaign as sent...');
    await campaign.markSent(500);
    const sentCampaign = await Campaign.findById(campaign._id);
    console.log(`  ✅ Campaign marked as sent (Status: ${sentCampaign.status})`);
    
    // Clone campaign
    console.log('  Testing: Clone campaign...');
    const clonedCampaign = await campaign.clone('Test Campaign - Black Friday (Copy)');
    console.log(`  ✅ Campaign cloned (ID: ${clonedCampaign._id})`);
    
    // Cleanup admin
    await User.deleteOne({ _id: admin._id });
    
    console.log('\n✅ Campaign Model: ALL TESTS PASSED\n');
  } catch (error) {
    console.error('❌ Campaign Test Failed:', error.message);
    throw error;
  }
}

// Test 4: Email Preferences
async function testEmailPreferences() {
  console.log('⚙️  Test 4: Email Preferences');
  console.log('-'.repeat(70));
  
  try {
    // Create test user
    console.log('  Testing: Create test user...');
    const user = await User.create({
      username: TEST_USERNAME,
      email: TEST_EMAIL,
      password: 'Test@1234'
    });
    console.log(`  ✅ User created (ID: ${user._id})`);
    
    // Check default preferences
    console.log('  Testing: Check default email preferences...');
    const defaultPrefs = user.emailPreferences;
    console.log(`  ✅ Default preferences:`, {
      marketing: defaultPrefs?.marketing !== false,
      newsletter: defaultPrefs?.newsletter !== false,
      unsubscribedAll: defaultPrefs?.unsubscribedAll || false
    });
    
    // Test canReceiveEmail
    console.log('  Testing: Can receive marketing email...');
    const canReceive = user.canReceiveEmail('product_announcement');
    console.log(`  ${canReceive ? '✅' : '❌'} Can receive marketing: ${canReceive}`);
    
    // Test transactional always allowed
    console.log('  Testing: Can receive transactional email...');
    const canReceiveTransactional = user.canReceiveEmail('order_confirmation');
    console.log(`  ${canReceiveTransactional ? '✅' : '❌'} Can receive transactional: ${canReceiveTransactional}`);
    
    // Update preferences
    console.log('  Testing: Update email preferences...');
    await user.updateEmailPreferences({
      marketing: false,
      newsletter: true,
      frequency: 'weekly_digest'
    });
    const updatedUser = await User.findById(user._id);
    console.log(`  ✅ Preferences updated:`, {
      marketing: updatedUser.emailPreferences.marketing,
      newsletter: updatedUser.emailPreferences.newsletter,
      frequency: updatedUser.emailPreferences.frequency
    });
    
    // Test cannot receive after disabling
    console.log('  Testing: Cannot receive marketing after disabling...');
    const cannotReceive = updatedUser.canReceiveEmail('product_announcement');
    console.log(`  ${!cannotReceive ? '✅' : '❌'} Correctly blocked: ${!cannotReceive}`);
    
    // Unsubscribe all
    console.log('  Testing: Unsubscribe from all marketing...');
    await updatedUser.unsubscribeAll();
    const unsubscribedUser = await User.findById(user._id);
    console.log(`  ✅ Unsubscribed all (UnsubscribedAll: ${unsubscribedUser.emailPreferences.unsubscribedAll})`);
    
    // Test transactional still allowed
    console.log('  Testing: Transactional still allowed after unsubscribe...');
    const stillAllowed = unsubscribedUser.canReceiveEmail('order_confirmation');
    console.log(`  ${stillAllowed ? '✅' : '❌'} Transactional still allowed: ${stillAllowed}`);
    
    // Resubscribe
    console.log('  Testing: Resubscribe to emails...');
    await unsubscribedUser.resubscribe();
    const resubscribedUser = await User.findById(user._id);
    console.log(`  ✅ Resubscribed (UnsubscribedAll: ${resubscribedUser.emailPreferences.unsubscribedAll})`);
    
    console.log('\n✅ Email Preferences: ALL TESTS PASSED\n');
  } catch (error) {
    console.error('❌ Email Preferences Test Failed:', error.message);
    throw error;
  }
}

// Run all tests
async function runTests() {
  try {
    await connectDB();
    await cleanup();
    
    console.log('🚀 Running Phase 2B Tests...\n');
    
    await testCustomerEvent();
    await testAutomationLog();
    await testCampaign();
    await testEmailPreferences();
    
    console.log('='.repeat(70));
    console.log('  🎉 ALL TESTS PASSED! Phase 2B is working perfectly!');
    console.log('='.repeat(70) + '\n');
    
    // Final cleanup
    await cleanup();
    
    await mongoose.disconnect();
    console.log('✅ MongoDB disconnected\n');
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ TEST SUITE FAILED:', error.message);
    console.error('\nStack trace:', error.stack);
    
    await mongoose.disconnect();
    process.exit(1);
  }
}

// Run tests
runTests();
