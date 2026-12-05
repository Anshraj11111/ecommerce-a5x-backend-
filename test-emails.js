/**
 * Email Testing Script — Phase 2A
 * Tests welcome email, order confirmation, and review request templates
 * 
 * Usage:
 * node test-emails.js welcome test@example.com TestUser
 * node test-emails.js order
 * node test-emails.js review
 */

import { sendWelcomeEmail, sendOrderConfirmationEmail, sendReviewRequestEmail } from './services/emailService.js';

const testWelcomeEmail = async (email, name) => {
  console.log('\n🧪 Testing Welcome Email...');
  console.log(`📧 Sending to: ${email}`);
  console.log(`👤 Name: ${name}\n`);
  
  try {
    await sendWelcomeEmail(email, name);
    console.log('\n✅ Welcome email test completed!');
  } catch (error) {
    console.error('\n❌ Welcome email test failed:', error.message);
  }
};

const testOrderConfirmationEmail = async (email) => {
  console.log('\n🧪 Testing Order Confirmation Email...');
  console.log(`📧 Sending to: ${email}\n`);
  
  const mockOrder = {
    orderNumber: 'A5X-TEST-001',
    customerName: 'Test Customer',
    customerEmail: email || 'test@example.com',
    customerPhone: '9876543210',
    items: [
      { name: 'Arduino Uno R3', quantity: 1, price: 450 },
      { name: 'HC-SR04 Ultrasonic Sensor', quantity: 2, price: 80 },
      { name: 'SG90 Micro Servo Motor', quantity: 3, price: 120 }
    ],
    subtotal: 850,
    shippingCost: 79,
    tax: 0,
    total: 929,
    paymentMethod: 'cod',
    address: {
      street: '123 Test Street, Test Building',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400001',
      landmark: 'Near Test Mall'
    },
    createdAt: new Date(),
    status: 'pending',
    _id: 'test-order-id-123'
  };
  
  try {
    await sendOrderConfirmationEmail(mockOrder);
    console.log('\n✅ Order confirmation email test completed!');
  } catch (error) {
    console.error('\n❌ Order confirmation email test failed:', error.message);
  }
};

const testReviewRequestEmail = async (email) => {
  console.log('\n🧪 Testing Review Request Email...');
  console.log(`📧 Sending to: ${email}\n`);
  
  const mockOrder = {
    orderNumber: 'A5X-TEST-002',
    customerName: 'Test Customer',
    customerEmail: email || 'test@example.com',
    items: [
      { name: 'Arduino Uno R3', quantity: 1, price: 450 },
      { name: 'ESP32 Development Board', quantity: 1, price: 650 },
      { name: 'DHT22 Temperature Sensor', quantity: 2, price: 150 },
      { name: 'L298N Motor Driver', quantity: 1, price: 180 }
    ],
    total: 1430,
    status: 'delivered',
    deliveredAt: new Date(),
    _id: 'test-order-id-456',
    orderId: 'test-order-id-456'
  };
  
  try {
    await sendReviewRequestEmail(mockOrder);
    console.log('\n✅ Review request email test completed!');
  } catch (error) {
    console.error('\n❌ Review request email test failed:', error.message);
  }
};

// Parse command line arguments
const command = process.argv[2];
const arg1 = process.argv[3];
const arg2 = process.argv[4];

console.log('\n' + '='.repeat(60));
console.log('  📧 A5X Email Testing Suite — Phase 2A');
console.log('='.repeat(60));

if (!command) {
  console.log('\nUsage:');
  console.log('  node test-emails.js welcome <email> <name>');
  console.log('  node test-emails.js order [email]');
  console.log('  node test-emails.js review [email]');
  console.log('\nExamples:');
  console.log('  node test-emails.js welcome john@example.com "John Doe"');
  console.log('  node test-emails.js order customer@example.com');
  console.log('  node test-emails.js review customer@example.com');
  console.log('\n');
  process.exit(0);
}

switch (command.toLowerCase()) {
  case 'welcome':
    if (!arg1 || !arg2) {
      console.error('\n❌ Error: Email and name required for welcome email test');
      console.log('Usage: node test-emails.js welcome <email> <name>');
      console.log('Example: node test-emails.js welcome test@example.com "Test User"\n');
      process.exit(1);
    }
    await testWelcomeEmail(arg1, arg2);
    break;
    
  case 'order':
  case 'confirmation':
    await testOrderConfirmationEmail(arg1);
    break;
    
  case 'review':
    await testReviewRequestEmail(arg1);
    break;
    
  default:
    console.error(`\n❌ Unknown command: ${command}`);
    console.log('Valid commands: welcome, order, review\n');
    process.exit(1);
}

console.log('\n' + '='.repeat(60) + '\n');
