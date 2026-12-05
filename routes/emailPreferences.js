import express from 'express';
import User from '../models/User.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/email-preferences/:userId
 * Get user's current email preferences
 */
router.get('/:userId', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;
    
    // Users can only view their own preferences (or admins can view any)
    if (req.user.id !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const user = await User.findById(userId).select('email emailPreferences');
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json({
      email: user.email,
      preferences: user.emailPreferences || {
        unsubscribedAll: false,
        marketing: true,
        transactional: true,
        newsletter: true,
        recommendations: true,
        reviews: true,
        abandonedCart: true,
        frequency: 'immediate'
      }
    });
  } catch (error) {
    console.error('Error fetching email preferences:', error);
    res.status(500).json({ error: 'Failed to fetch preferences' });
  }
});

/**
 * PUT /api/email-preferences/:userId
 * Update user's email preferences
 */
router.put('/:userId', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.params;
    const { preferences } = req.body;
    
    // Users can only update their own preferences (or admins can update any)
    if (req.user.id !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Update preferences
    await user.updateEmailPreferences(preferences);
    
    console.log(`✅ Email preferences updated for ${user.email}`);
    
    res.json({
      message: 'Email preferences updated successfully',
      preferences: user.emailPreferences
    });
  } catch (error) {
    console.error('Error updating email preferences:', error);
    res.status(500).json({ error: 'Failed to update preferences' });
  }
});

/**
 * POST /api/email-preferences/unsubscribe
 * Unsubscribe from all marketing emails (public endpoint, no auth required)
 * Used in email footers with signed token
 */
router.post('/unsubscribe', async (req, res) => {
  try {
    const { email, token } = req.body;
    
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }
    
    // TODO: Verify token signature to prevent abuse (Phase 2D)
    // For now, allow direct unsubscribe by email
    
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ error: 'Email not found' });
    }
    
    await user.unsubscribeAll();
    
    console.log(`📧 User unsubscribed: ${email}`);
    
    res.json({
      message: 'You have been unsubscribed from all marketing emails',
      email: user.email
    });
  } catch (error) {
    console.error('Error unsubscribing user:', error);
    res.status(500).json({ error: 'Failed to unsubscribe' });
  }
});

/**
 * POST /api/email-preferences/resubscribe
 * Resubscribe to marketing emails
 */
router.post('/resubscribe', async (req, res) => {
  try {
    const { email, token } = req.body;
    
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }
    
    // TODO: Verify token signature (Phase 2D)
    
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ error: 'Email not found' });
    }
    
    await user.resubscribe();
    
    console.log(`📧 User resubscribed: ${email}`);
    
    res.json({
      message: 'You have been resubscribed to marketing emails',
      email: user.email
    });
  } catch (error) {
    console.error('Error resubscribing user:', error);
    res.status(500).json({ error: 'Failed to resubscribe' });
  }
});

/**
 * GET /api/email-preferences/unsubscribe-page
 * Render unsubscribe confirmation page (for email footer links)
 */
router.get('/unsubscribe-page', (req, res) => {
  const { email } = req.query;
  
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Unsubscribe - A5X Robotics</title>
      <style>
        body { 
          font-family: 'Space Grotesk', Arial, sans-serif; 
          background: linear-gradient(135deg, #02050b 0%, #0a0f1a 100%);
          color: #e0e7ff;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 100vh;
          margin: 0;
          padding: 20px;
        }
        .container { 
          max-width: 500px; 
          background: rgba(0,102,255,0.08);
          border: 1px solid rgba(0,245,255,0.2);
          border-radius: 16px; 
          padding: 40px;
          box-shadow: 0 8px 32px rgba(0,245,255,0.2);
          text-align: center;
        }
        h1 { 
          color: #00f5ff; 
          margin-bottom: 20px;
          font-size: 28px;
        }
        p { 
          line-height: 1.6; 
          margin-bottom: 24px;
          color: #cbd5e1;
        }
        .btn {
          display: inline-block;
          background: linear-gradient(135deg, #0066FF, #00f5ff);
          color: white;
          padding: 12px 32px;
          border-radius: 10px;
          text-decoration: none;
          font-weight: 700;
          border: none;
          cursor: pointer;
          margin: 10px;
          box-shadow: 0 4px 16px rgba(0,245,255,0.4);
        }
        .btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 20px rgba(0,245,255,0.6);
        }
        .btn-secondary {
          background: rgba(0,102,255,0.2);
          border: 1px solid rgba(0,245,255,0.3);
        }
        #message {
          margin-top: 20px;
          padding: 12px;
          border-radius: 8px;
          display: none;
        }
        .success {
          background: rgba(0,245,255,0.1);
          border: 1px solid rgba(0,245,255,0.3);
          color: #00f5ff;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>📧 Email Preferences</h1>
        <p>We're sorry to see you go! Click the button below to unsubscribe from all marketing emails.</p>
        <p><strong>Email:</strong> ${email || 'Not specified'}</p>
        
        <button class="btn" onclick="unsubscribe()">Unsubscribe</button>
        <a href="https://shop.a5x.in" class="btn btn-secondary">Back to Shop</a>
        
        <div id="message"></div>
        
        <p style="font-size: 12px; color: #94a3b8; margin-top: 32px;">
          Note: You'll still receive important order updates and account notifications.
        </p>
      </div>
      
      <script>
        async function unsubscribe() {
          const email = '${email}';
          if (!email) {
            alert('Email address not found');
            return;
          }
          
          try {
            const response = await fetch('/api/email-preferences/unsubscribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email })
            });
            
            const data = await response.json();
            
            const messageDiv = document.getElementById('message');
            messageDiv.style.display = 'block';
            messageDiv.className = response.ok ? 'success' : '';
            messageDiv.textContent = data.message || (response.ok ? 'Unsubscribed successfully!' : 'Failed to unsubscribe');
            
            if (response.ok) {
              setTimeout(() => {
                window.location.href = 'https://shop.a5x.in';
              }, 3000);
            }
          } catch (error) {
            alert('Failed to unsubscribe. Please try again.');
          }
        }
      </script>
    </body>
    </html>
  `);
});

export default router;
