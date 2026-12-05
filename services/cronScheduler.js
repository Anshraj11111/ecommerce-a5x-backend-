/**
 * Cron Job Scheduler
 * Phase 2C Implementation
 * 
 * Handles scheduled tasks for email automation:
 * - Abandoned cart recovery (hourly)
 * - Review request follow-ups (daily)
 * - Win-back campaigns (daily)
 * - Campaign execution (every 15 minutes)
 */

import cron from 'node-cron';
import { processAbandonedCarts } from './cartAbandonmentService.js';
import { processReviewRequests } from './reviewRequestService.js';
import { processWinBackCampaigns } from './winBackService.js';
import logger from '../utils/logger.js';

// Track last execution times to prevent overlapping runs
let lastAbandonedCartRun = null;
let lastReviewRequestRun = null;
let lastWinBackRun = null;
let isProcessingCarts = false;
let isProcessingReviews = false;
let isProcessingWinBack = false;

/**
 * Initialize all cron jobs
 */
export function initCronJobs() {
  console.log('⏰ Initializing cron scheduler...');

  // ============================================================
  // 1. ABANDONED CART RECOVERY - Every hour at :00
  // ============================================================
  cron.schedule('0 * * * *', async () => {
    if (isProcessingCarts) {
      console.log('⚠️ Abandoned cart job already running, skipping...');
      return;
    }

    try {
      isProcessingCarts = true;
      const startTime = Date.now();
      
      console.log('\n🛒 Starting abandoned cart recovery job...');
      logger.info('Cron: Abandoned cart recovery started');

      const result = await processAbandonedCarts();

      const duration = Date.now() - startTime;
      lastAbandonedCartRun = new Date();

      console.log(`✅ Abandoned cart job completed in ${duration}ms`);
      console.log(`   - Emails sent: ${result.emailsSent}`);
      console.log(`   - Skipped: ${result.skipped}`);
      console.log(`   - Total: ${result.total}`);

      logger.info('Cron: Abandoned cart recovery completed', {
        duration,
        emailsSent: result.emailsSent,
        skipped: result.skipped,
        total: result.total
      });

    } catch (error) {
      console.error('❌ Abandoned cart cron job failed:', error);
      logger.error('Cron: Abandoned cart recovery failed', {
        error: error.message,
        stack: error.stack
      });
    } finally {
      isProcessingCarts = false;
    }
  });

  // ============================================================
  // 2. REVIEW REQUESTS - Daily at 10:00 AM
  // ============================================================
  cron.schedule('0 10 * * *', async () => {
    if (isProcessingReviews) {
      console.log('⚠️ Review request job already running, skipping...');
      return;
    }

    try {
      isProcessingReviews = true;
      const startTime = Date.now();
      
      console.log('\n⭐ Starting review request job...');
      logger.info('Cron: Review request job started');

      const result = await processReviewRequests();

      const duration = Date.now() - startTime;
      lastReviewRequestRun = new Date();

      console.log(`✅ Review request job completed in ${duration}ms`);
      console.log(`   - Emails sent: ${result.emailsSent}`);
      console.log(`   - Skipped: ${result.skipped}`);
      console.log(`   - Total: ${result.total}`);

      logger.info('Cron: Review request job completed', {
        duration,
        emailsSent: result.emailsSent,
        skipped: result.skipped,
        total: result.total
      });

    } catch (error) {
      console.error('❌ Review request cron job failed:', error);
      logger.error('Cron: Review request job failed', {
        error: error.message,
        stack: error.stack
      });
    } finally {
      isProcessingReviews = false;
    }
  });

  // ============================================================
  // 3. WIN-BACK CAMPAIGNS - Daily at 11:00 AM
  // ============================================================
  cron.schedule('0 11 * * *', async () => {
    if (isProcessingWinBack) {
      console.log('⚠️ Win-back campaign job already running, skipping...');
      return;
    }

    try {
      isProcessingWinBack = true;
      const startTime = Date.now();
      
      console.log('\n🎯 Starting win-back campaign job...');
      logger.info('Cron: Win-back campaign started');

      const result = await processWinBackCampaigns();

      const duration = Date.now() - startTime;
      lastWinBackRun = new Date();

      console.log(`✅ Win-back campaign job completed in ${duration}ms`);
      console.log(`   - Emails sent: ${result.emailsSent}`);
      console.log(`   - Skipped: ${result.skipped}`);
      console.log(`   - Total: ${result.total}`);

      logger.info('Cron: Win-back campaign completed', {
        duration,
        emailsSent: result.emailsSent,
        skipped: result.skipped,
        total: result.total
      });

    } catch (error) {
      console.error('❌ Win-back campaign cron job failed:', error);
      logger.error('Cron: Win-back campaign failed', {
        error: error.message,
        stack: error.stack
      });
    } finally {
      isProcessingWinBack = false;
    }
  });

  // ============================================================
  // 4. CAMPAIGN EXECUTION - Every 15 minutes
  // ============================================================
  cron.schedule('*/15 * * * *', async () => {
    try {
      console.log('\n📧 Checking scheduled campaigns...');
      logger.info('Cron: Campaign execution check started');

      // TODO: Implement in Phase 2D
      // - Find campaigns ready to send
      // - Execute campaigns
      // - Update metrics
      
      console.log('⚠️ Campaign execution not yet implemented (Phase 2D)');

    } catch (error) {
      console.error('❌ Campaign execution cron job failed:', error);
      logger.error('Cron: Campaign execution failed', {
        error: error.message,
        stack: error.stack
      });
    }
  });

  console.log('✅ Cron scheduler initialized');
  console.log('   - Abandoned cart recovery: Every hour at :00 ✅');
  console.log('   - Review requests: Daily at 10:00 AM ✅');
  console.log('   - Win-back campaigns: Daily at 11:00 AM ✅');
  console.log('   - Campaign execution: Every 15 minutes ⏸️');
  console.log('');
}

/**
 * Get cron job status
 */
export function getCronStatus() {
  return {
    abandonedCartRecovery: {
      schedule: '0 * * * * (Every hour at :00)',
      lastRun: lastAbandonedCartRun,
      isRunning: isProcessingCarts,
      status: '✅ Active'
    },
    reviewRequests: {
      schedule: '0 10 * * * (Daily at 10:00 AM)',
      lastRun: lastReviewRequestRun,
      isRunning: isProcessingReviews,
      status: '✅ Active'
    },
    winBackCampaigns: {
      schedule: '0 11 * * * (Daily at 11:00 AM)',
      lastRun: lastWinBackRun,
      isRunning: isProcessingWinBack,
      status: '✅ Active'
    },
    campaignExecution: {
      schedule: '*/15 * * * * (Every 15 minutes)',
      status: '⏸️ Not implemented (Phase 2E)'
    }
  };
}

/**
 * Manually trigger abandoned cart job (for testing)
 */
export async function triggerAbandonedCartJob() {
  if (isProcessingCarts) {
    throw new Error('Abandoned cart job already running');
  }

  try {
    isProcessingCarts = true;
    console.log('🛒 Manually triggering abandoned cart job...');
    const result = await processAbandonedCarts();
    console.log('✅ Manual abandoned cart job completed:', result);
    return result;
  } finally {
    isProcessingCarts = false;
  }
}

/**
 * Manually trigger review request job (for testing)
 */
export async function triggerReviewRequestJob() {
  if (isProcessingReviews) {
    throw new Error('Review request job already running');
  }

  try {
    isProcessingReviews = true;
    console.log('⭐ Manually triggering review request job...');
    const result = await processReviewRequests();
    console.log('✅ Manual review request job completed:', result);
    return result;
  } finally {
    isProcessingReviews = false;
  }
}

/**
 * Manually trigger win-back campaign job (for testing)
 */
export async function triggerWinBackJob() {
  if (isProcessingWinBack) {
    throw new Error('Win-back job already running');
  }

  try {
    isProcessingWinBack = true;
    console.log('🎯 Manually triggering win-back campaign job...');
    const result = await processWinBackCampaigns();
    console.log('✅ Manual win-back job completed:', result);
    return result;
  } finally {
    isProcessingWinBack = false;
  }
}
