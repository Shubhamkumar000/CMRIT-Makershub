import nodemailer from 'nodemailer';

const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/**
 * Send email using Nodemailer & SMTP credentials from environment variables.
 * 
 * Config environment variables:
 * - SMTP_HOST (default: smtp.gmail.com)
 * - SMTP_PORT (default: 587)
 * - SMTP_SECURE (default: false)
 * - SMTP_USER or EMAIL_USER
 * - SMTP_PASS or EMAIL_PASS
 * - SMTP_FROM or EMAIL_FROM
 */
export const sendEmail = async ({ to, subject, html, text }) => {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER || process.env.EMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;
  const from = process.env.SMTP_FROM || process.env.EMAIL_FROM || '"CMRIT Makerspace" <noreply@cmrit.ac.in>';

  if (!user || !pass) {
    console.warn('⚠️ SMTP_USER/EMAIL_USER or SMTP_PASS/EMAIL_PASS not configured in environment variables.');
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined
  });

  const mailOptions = {
    from,
    to,
    subject,
    text,
    html
  };

  const info = await transporter.sendMail(mailOptions);
  console.log(`📧 Email sent to ${to}: ${info.messageId}`);
  return info;
};

export const sendPasswordResetEmail = async (email, resetCode, recipientName = 'User') => {
  const subject = 'Password Reset Code - CMRIT Makerspace';
  const safeName = escapeHtml(recipientName);
  
  const text = `Hello ${recipientName},\n\nYour password reset verification code is: ${resetCode}\n\nThis code will expire in 15 minutes. If you did not request a password reset, please ignore this email.\n\nBest regards,\nCMRIT Makerspace Team`;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
      <h2 style="color: #0284c7; text-align: center;">CMRIT Makerspace</h2>
      <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
      <p style="font-size: 16px; color: #333;">Hello <strong>${safeName}</strong>,</p>
      <p style="font-size: 15px; color: #555;">You requested a password reset for your account. Please use the following 6-digit verification code to complete your password reset:</p>
      
      <div style="text-align: center; margin: 30px 0;">
        <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #0284c7; background: #f0f9ff; padding: 12px 24px; border-radius: 8px; border: 1px dashed #0284c7; display: inline-block;">
          ${resetCode}
        </span>
      </div>

      <p style="font-size: 14px; color: #777;">This code is valid for <strong>15 minutes</strong>.</p>
      <p style="font-size: 14px; color: #777;">If you did not request this password reset, please ignore this email or contact support.</p>
      <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
      <p style="font-size: 12px; color: #aaa; text-align: center;">&copy; ${new Date().getFullYear()} CMRIT Makerspace. All rights reserved.</p>
    </div>
  `;

  return sendEmail({ to: email, subject, text, html });
};
