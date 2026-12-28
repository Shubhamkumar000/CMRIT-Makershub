import nodemailer, { type Transporter } from "nodemailer";
import { config } from "../config/env.js";
import { escapeHtml } from "./html.js";
import { logger } from "./logger.js";

export type Email = { to: string; subject: string; html: string; text: string };

// In-memory outbox used when EMAIL_TRANSPORT=memory (tests only).
const outbox: Email[] = [];
export const getOutbox = (): readonly Email[] => outbox;
export const clearOutbox = () => {
  outbox.length = 0;
};

let transporter: Transporter | null = null;
const getTransporter = () => {
  const { host, port, secure, user, pass } = config.smtp;
  transporter ??= nodemailer.createTransport({ host, port, secure, auth: user && pass ? { user, pass } : undefined });
  return transporter;
};

// Sends an email. Returns false (and logs a warning) when email is not set up, so callers can carry on.
export const sendEmail = async (email: Email): Promise<boolean> => {
  if (!config.email.enabled) {
    logger.warn({ subject: email.subject }, "Email is not set up (SMTP_USER/SMTP_PASS); email not sent");
    return false;
  }
  if (config.email.transport === "memory") {
    outbox.push(email);
    return true;
  }
  const info = await getTransporter().sendMail({ from: config.smtp.from, ...email });
  logger.info({ messageId: info.messageId, subject: email.subject }, "Email sent");
  return true;
};

const layout = (recipientName: string, bodyHtml: string) => `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
    <h2 style="color: #0284c7; text-align: center;">CMRIT MakerSpace</h2>
    <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
    <p style="font-size: 16px; color: #333;">Hello <strong>${escapeHtml(recipientName)}</strong>,</p>
    ${bodyHtml}
    <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
    <p style="font-size: 12px; color: #aaa; text-align: center;">&copy; ${new Date().getFullYear()} CMRIT MakerSpace</p>
  </div>`;

const codeBlock = (code: string) => `
  <div style="text-align: center; margin: 30px 0;">
    <span style="font-size: 32px; font-weight: bold; letter-spacing: 6px; color: #0284c7; background: #f0f9ff; padding: 12px 24px; border-radius: 8px; border: 1px dashed #0284c7; display: inline-block;">${code}</span>
  </div>`;

export const sendVerificationEmail = (to: string, link: string, recipientName: string) =>
  sendEmail({
    to,
    subject: "Verify your email - CMRIT MakerSpace",
    text: `Hello ${recipientName},\n\nConfirm this email address for your CMRIT MakerSpace account by opening this link:\n${link}\n\nThe link is valid for 24 hours. If you did not create an account, ignore this email.`,
    html: layout(
      recipientName,
      `<p style="font-size: 15px; color: #555;">Confirm this email address for your CMRIT MakerSpace account.</p>
       <div style="text-align: center; margin: 30px 0;">
         <a href="${escapeHtml(link)}" style="background: #0284c7; color: #fff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold;">Verify email</a>
       </div>
       <p style="font-size: 13px; color: #777;">Or open this link: ${escapeHtml(link)}</p>
       <p style="font-size: 13px; color: #777;">The link is valid for 24 hours. If you did not create an account, ignore this email.</p>`,
    ),
  });

export const sendPasswordCodeEmail = (to: string, code: string, recipientName: string, purpose: "reset" | "change") => {
  const intro = purpose === "reset" ? "You asked to reset your password." : "You asked to change your password.";
  return sendEmail({
    to,
    subject: purpose === "reset" ? "Password reset code - CMRIT MakerSpace" : "Password change code - CMRIT MakerSpace",
    text: `Hello ${recipientName},\n\n${intro} Your verification code is: ${code}\n\nThe code is valid for 15 minutes. If this wasn't you, ignore this email.`,
    html: layout(
      recipientName,
      `<p style="font-size: 15px; color: #555;">${intro} Use this 6-digit code:</p>
       ${codeBlock(code)}
       <p style="font-size: 14px; color: #777;">The code is valid for <strong>15 minutes</strong>. If this wasn't you, ignore this email.</p>`,
    ),
  });
};

// A short notice with an optional button (team invites, mentor requests, meeting links, incubation). Never throws:
// email is a courtesy on top of the in-app notification, so a mail failure must not fail the action.
export const sendNoticeEmail = async (notice: {
  to: string;
  recipientName: string;
  subject: string;
  paragraphs: string[];
  details?: Array<[label: string, value: string]>;
  action?: { label: string; url: string };
}): Promise<boolean> => {
  const { to, recipientName, subject, paragraphs, details = [], action } = notice;
  const text = [
    `Hello ${recipientName},`,
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...details.map(([label, value]) => `${label}: ${value}`),
    ...(action ? ["", `${action.label}: ${action.url}`] : []),
  ].join("\n");
  const detailRows = details
    .map(
      ([label, value]) =>
        `<tr><td style="padding: 4px 12px 4px 0; color: #777; font-size: 14px; vertical-align: top;">${escapeHtml(label)}</td><td style="padding: 4px 0; color: #222; font-size: 14px;">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  const html = layout(
    recipientName,
    `${paragraphs.map((p) => `<p style="font-size: 15px; color: #555;">${escapeHtml(p)}</p>`).join("")}
     ${detailRows ? `<table style="margin: 16px 0;">${detailRows}</table>` : ""}
     ${
       action
         ? `<div style="text-align: center; margin: 28px 0;"><a href="${escapeHtml(action.url)}" style="background: #0284c7; color: #fff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold;">${escapeHtml(action.label)}</a></div>
            <p style="font-size: 13px; color: #777;">Or open this link: ${escapeHtml(action.url)}</p>`
         : ""
     }`,
  );
  try {
    return await sendEmail({ to, subject: `${subject} - CMRIT MakerSpace`, text, html });
  } catch (error) {
    logger.error({ err: error, subject }, "Failed to send notice email");
    return false;
  }
};

// "Mon, 28 Dec 2026, 4:00 pm" in India time, for emails and notifications.
const IST_PARTS = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
export const formatIstDateTime = (date: Date) => {
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    IST_PARTS.formatToParts(date).find((p) => p.type === type)?.value ?? "";
  return `${part("weekday")}, ${part("day")} ${part("month")} ${part("year")}, ${part("hour")}:${part("minute")} ${part("dayPeriod").toLowerCase()}`;
};
