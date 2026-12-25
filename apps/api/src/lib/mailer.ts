import nodemailer from "nodemailer";
import { config } from "../config/env.js";
import { escapeHtml } from "./html.js";
import { logger } from "./logger.js";

type Email = { to: string; subject: string; html: string; text: string };

const createTransport = () => {
  const { host, port, secure, user, pass } = config.smtp;
  if (!user || !pass) {
    logger.warn("SMTP_USER/SMTP_PASS are not configured; emails will probably fail to send.");
  }
  return nodemailer.createTransport({ host, port, secure, auth: user && pass ? { user, pass } : undefined });
};

export const sendEmail = async ({ to, subject, html, text }: Email) => {
  const info = await createTransport().sendMail({ from: config.smtp.from, to, subject, text, html });
  logger.info({ messageId: info.messageId }, "Email sent");
  return info;
};

export const sendPasswordResetEmail = async (email: string, resetCode: string, recipientName = "User") => {
  const safeName = escapeHtml(recipientName);
  const subject = "Password Reset Code - CMRIT Makerspace";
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
