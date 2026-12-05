import express from 'express';
import mongoose from 'mongoose';
import AutomationLog from '../models/AutomationLog.js';
import Order from '../models/Order.js';
import DiscountCode from '../models/DiscountCode.js';
import { getCronStatus } from '../services/cronScheduler.js';
import { authenticateToken, authorizeRole } from '../middleware/auth.js';

const router = express.Router();

// Get email automation statistics (Admin only)
router.get('/emails', authenticateToken, authorizeRole(['admin']), async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const daysAgo = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Total emails by status
    const totalStats = await AutomationLog.aggregate([
      { $match: { createdAt: { $gte: daysAgo } } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    // Emails by type
    const byType = await AutomationLog.aggregate([
      { $match: { createdAt: { $gte: daysAgo } } },
      {
        $group: {
          _id: '$emailType',
          sent: {
            $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] }
          },
          failed: {
            $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] }
          },
          total: { $sum: 1 }
        }
      }
    ]);

    // Calculate totals
    const stats = {
      total: 0,
      sent: 0,
      failed: 0,
      pending: 0
    };

    totalStats.forEach(stat => {
      stats[stat._id] = stat.count;
      stats.total += stat.count;
    });

    // Calculate success rate
    const successRate = stats.total > 0 
      ? Math.round((stats.sent / stats.total) * 100) 
      : 0;

    return res.json({
      success: true,
      stats: {
        ...stats,
        successRate: `${successRate}%`
      },
      byType: byType.map(type => ({
        type: type._id,
        sent: type.sent,
        failed: type.failed,
        total: type.total,
        successRate: type.total > 0 
          ? `${Math.round((type.sent / type.total) * 100)}%` 
          : '0%'
      })),
      period: `Last ${days} days`
    });

  } catch (error) {
    console.error('Get email stats error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching email statistics'
    });
  }
});

// Get recent automation logs (Admin only)
router.get('/recent-logs', authenticateToken, authorizeRole(['admin']), async (req, res) => {
  try {
    const { limit = 50, type, status } = req.query;

    const query = {};
    if (type) query.emailType = type;
    if (status) query.status = status;

    const logs = await AutomationLog.find(query)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .select('to emailType status sentAt failureReason metadata createdAt');

    return res.json({
      success: true,
      logs,
      count: logs.length
    });

  } catch (error) {
    console.error('Get recent logs error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching automation logs'
    });
  }
});

// Get discount code statistics (Admin only)
router.get('/discounts', authenticateToken, authorizeRole(['admin']), async (req, res) => {
  try {
    const discounts = await DiscountCode.find()
      .sort({ usesCount: -1 });

    // Calculate revenue impact for each code
    const discountStats = await Promise.all(
      discounts.map(async (discount) => {
        // Find orders that used this code
        const orders = await Order.find({ 
          discountCode: discount.code 
        });

        const totalRevenue = orders.reduce((sum, order) => sum + order.total, 0);
        const totalDiscountGiven = orders.reduce((sum, order) => sum + (order.discountAmount || 0), 0);

        return {
          code: discount.code,
          type: discount.type,
          value: discount.value,
          usesCount: discount.usesCount,
          usageLimit: discount.usageLimit,
          isActive: discount.isActive,
          orders: orders.length,
          revenue: totalRevenue,
          discountGiven: totalDiscountGiven,
          avgOrderValue: orders.length > 0 ? Math.round(totalRevenue / orders.length) : 0
        };
      })
    );

    // Calculate totals
    const totals = {
      totalCodes: discounts.length,
      activeCodes: discounts.filter(d => d.isActive).length,
      totalUses: discounts.reduce((sum, d) => sum + d.usesCount, 0),
      totalRevenue: discountStats.reduce((sum, d) => sum + d.revenue, 0),
      totalDiscountGiven: discountStats.reduce((sum, d) => sum + d.discountGiven, 0)
    };

    return res.json({
      success: true,
      discounts: discountStats,
      totals
    });

  } catch (error) {
    console.error('Get discount stats error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching discount statistics'
    });
  }
});

// Get cron job status (Admin only)
router.get('/cron-status', authenticateToken, authorizeRole(['admin']), async (req, res) => {
  try {
    const status = getCronStatus();

    return res.json({
      success: true,
      cronJobs: status
    });

  } catch (error) {
    console.error('Get cron status error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching cron job status'
    });
  }
});

// Get automation performance (Admin only)
router.get('/performance', authenticateToken, authorizeRole(['admin']), async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const daysAgo = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    // Cart abandonment performance
    const cartEmails = await AutomationLog.countDocuments({
      emailType: 'abandoned_cart',
      status: 'sent',
      createdAt: { $gte: daysAgo }
    });

    // Count recovered carts (orders placed after cart abandonment email)
    // This is simplified - would need better tracking in production
    const ordersAfterAbandonment = await Order.countDocuments({
      createdAt: { $gte: daysAgo }
    });

    // Review request performance
    const reviewEmails = await AutomationLog.countDocuments({
      emailType: 'review_request',
      status: 'sent',
      createdAt: { $gte: daysAgo }
    });

    // Win-back performance
    const winBackEmails = await AutomationLog.countDocuments({
      emailType: 'win_back',
      status: 'sent',
      createdAt: { $gte: daysAgo }
    });

    // Calculate estimated revenue impact
    const ordersWithDiscount = await Order.find({
      discountCode: { $exists: true, $ne: null },
      createdAt: { $gte: daysAgo }
    });

    const discountRevenue = ordersWithDiscount.reduce((sum, order) => sum + order.total, 0);

    return res.json({
      success: true,
      performance: {
        cartAbandonment: {
          emailsSent: cartEmails,
          estimatedRecoveryRate: '15-25%', // Industry average
          potentialRevenue: Math.round(cartEmails * 1200 * 0.2) // Rough estimate
        },
        reviewRequests: {
          emailsSent: reviewEmails,
          estimatedResponseRate: '10-15%'
        },
        winBack: {
          emailsSent: winBackEmails,
          estimatedReturnRate: '5-10%'
        },
        discountCodes: {
          ordersWithDiscount: ordersWithDiscount.length,
          revenue: discountRevenue
        }
      },
      period: `Last ${days} days`
    });

  } catch (error) {
    console.error('Get performance stats error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching performance statistics'
    });
  }
});

// Get dashboard overview (Admin only)
router.get('/overview', authenticateToken, authorizeRole(['admin']), async (req, res) => {
  try {
    const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const last7Days = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    // Emails sent in last 24 hours
    const emails24h = await AutomationLog.countDocuments({
      status: 'sent',
      sentAt: { $gte: last24Hours }
    });

    // Emails sent in last 7 days
    const emails7d = await AutomationLog.countDocuments({
      status: 'sent',
      sentAt: { $gte: last7Days }
    });

    // Active discount codes
    const activeCodes = await DiscountCode.countDocuments({
      isActive: true
    });

    // Total discount usage
    const totalDiscountUses = await DiscountCode.aggregate([
      { $group: { _id: null, total: { $sum: '$usesCount' } } }
    ]);

    // Orders with discounts
    const ordersWithDiscount = await Order.countDocuments({
      discountCode: { $exists: true, $ne: null }
    });

    // Failed emails in last 24 hours
    const failedEmails = await AutomationLog.countDocuments({
      status: 'failed',
      createdAt: { $gte: last24Hours }
    });

    return res.json({
      success: true,
      overview: {
        emails: {
          last24Hours: emails24h,
          last7Days: emails7d,
          failed24h: failedEmails
        },
        discounts: {
          activeCodes,
          totalUses: totalDiscountUses[0]?.total || 0,
          ordersWithDiscount
        },
        health: failedEmails === 0 ? 'Excellent' : failedEmails < 5 ? 'Good' : 'Needs Attention'
      }
    });

  } catch (error) {
    console.error('Get overview error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching overview'
    });
  }
});

export default router;
