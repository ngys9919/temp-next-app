import sgMail from "@sendgrid/mail";

// ─── Interfaces ────────────────────────────────────────────────────────────────

export interface OrderConfirmationParams {
  email: string;
  orderNumber: string;
  items: { title: string; quantity: number; price: number }[];
  total: number;
  estimatedDeliveryStart: string;
  estimatedDeliveryEnd: string;
}

export interface ShippingNotificationParams {
  email: string;
  orderNumber: string;
  trackingNumber: string;
  carrier: string;
  estimatedDeliveryDate: string;
}

export interface DelayNotificationParams {
  email: string;
  orderNumber: string;
  newEstimatedDeliveryDate: string;
}

export interface PasswordResetEmailParams {
  email: string;
  resetToken: string;
}

export interface EmailService {
  sendOrderConfirmation(params: OrderConfirmationParams): Promise<void>;
  sendShippingNotification(params: ShippingNotificationParams): Promise<void>;
  sendDelayNotification(params: DelayNotificationParams): Promise<void>;
  sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<void>;
}

// ─── Email Templates ───────────────────────────────────────────────────────────

export function buildOrderConfirmationHtml(
  params: OrderConfirmationParams
): string {
  const itemsHtml = params.items
    .map(
      (item) =>
        `<tr>
          <td style="padding: 8px; border-bottom: 1px solid #eee;">${item.title}</td>
          <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center;">${item.quantity}</td>
          <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right;">$${item.price.toFixed(2)}</td>
        </tr>`
    )
    .join("");

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #333;">Order Confirmation</h1>
      <p>Thank you for your order!</p>
      <p><strong>Order Number:</strong> ${params.orderNumber}</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <thead>
          <tr style="background: #f5f5f5;">
            <th style="padding: 8px; text-align: left;">Item</th>
            <th style="padding: 8px; text-align: center;">Qty</th>
            <th style="padding: 8px; text-align: right;">Price</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>
      <p style="font-size: 18px;"><strong>Total: $${params.total.toFixed(2)}</strong></p>
      <p><strong>Estimated Delivery:</strong> ${params.estimatedDeliveryStart} – ${params.estimatedDeliveryEnd}</p>
    </div>
  `;
}

export function buildShippingNotificationHtml(
  params: ShippingNotificationParams
): string {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #333;">Your Order Has Shipped!</h1>
      <p>Great news! Your order <strong>${params.orderNumber}</strong> is on its way.</p>
      <div style="background: #f5f5f5; padding: 16px; border-radius: 8px; margin: 16px 0;">
        <p><strong>Carrier:</strong> ${params.carrier}</p>
        <p><strong>Tracking Number:</strong> ${params.trackingNumber}</p>
        <p><strong>Estimated Delivery:</strong> ${params.estimatedDeliveryDate}</p>
      </div>
    </div>
  `;
}

export function buildDelayNotificationHtml(
  params: DelayNotificationParams
): string {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #333;">Delivery Update</h1>
      <p>We're sorry, but your order <strong>${params.orderNumber}</strong> has been delayed.</p>
      <div style="background: #fff3cd; padding: 16px; border-radius: 8px; margin: 16px 0;">
        <p><strong>New Estimated Delivery:</strong> ${params.newEstimatedDeliveryDate}</p>
      </div>
      <p>We apologize for the inconvenience and appreciate your patience.</p>
    </div>
  `;
}

export function buildPasswordResetHtml(
  params: PasswordResetEmailParams,
  baseUrl: string
): string {
  const resetLink = `${baseUrl}/auth/reset-password/${params.resetToken}`;

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h1 style="color: #333;">Password Reset</h1>
      <p>You requested a password reset. Click the button below to set a new password:</p>
      <div style="text-align: center; margin: 24px 0;">
        <a href="${resetLink}" style="background: #0070f3; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
          Reset Password
        </a>
      </div>
      <p style="color: #666; font-size: 14px;">This link will expire in 60 minutes.</p>
      <p style="color: #666; font-size: 14px;">If you didn't request this, please ignore this email.</p>
    </div>
  `;
}

// ─── SendGrid Implementation ───────────────────────────────────────────────────

const FROM_EMAIL = "noreply@onlinebookstore.com";

export class SendGridEmailService implements EmailService {
  constructor() {
    const apiKey = process.env.SENDGRID_API_KEY;
    if (!apiKey) {
      throw new Error(
        "SENDGRID_API_KEY environment variable is not configured"
      );
    }
    sgMail.setApiKey(apiKey);
  }

  async sendOrderConfirmation(params: OrderConfirmationParams): Promise<void> {
    const html = buildOrderConfirmationHtml(params);
    await sgMail.send({
      to: params.email,
      from: FROM_EMAIL,
      subject: `Order Confirmation - ${params.orderNumber}`,
      html,
    });
  }

  async sendShippingNotification(
    params: ShippingNotificationParams
  ): Promise<void> {
    const html = buildShippingNotificationHtml(params);
    await sgMail.send({
      to: params.email,
      from: FROM_EMAIL,
      subject: `Your Order ${params.orderNumber} Has Shipped`,
      html,
    });
  }

  async sendDelayNotification(params: DelayNotificationParams): Promise<void> {
    const html = buildDelayNotificationHtml(params);
    await sgMail.send({
      to: params.email,
      from: FROM_EMAIL,
      subject: `Delivery Update - Order ${params.orderNumber}`,
      html,
    });
  }

  async sendPasswordResetEmail(
    params: PasswordResetEmailParams
  ): Promise<void> {
    const baseUrl = process.env.BASE_URL || "http://localhost:3000";
    const html = buildPasswordResetHtml(params, baseUrl);
    await sgMail.send({
      to: params.email,
      from: FROM_EMAIL,
      subject: "Password Reset Request",
      html,
    });
  }
}

// ─── Console Implementation (for development/testing) ──────────────────────────

export interface LoggedEmail {
  to: string;
  subject: string;
  html: string;
  sentAt: Date;
}

export class ConsoleEmailService implements EmailService {
  public sentEmails: LoggedEmail[] = [];

  async sendOrderConfirmation(params: OrderConfirmationParams): Promise<void> {
    const html = buildOrderConfirmationHtml(params);
    const subject = `Order Confirmation - ${params.orderNumber}`;
    this.log(params.email, subject, html);
  }

  async sendShippingNotification(
    params: ShippingNotificationParams
  ): Promise<void> {
    const html = buildShippingNotificationHtml(params);
    const subject = `Your Order ${params.orderNumber} Has Shipped`;
    this.log(params.email, subject, html);
  }

  async sendDelayNotification(params: DelayNotificationParams): Promise<void> {
    const html = buildDelayNotificationHtml(params);
    const subject = `Delivery Update - Order ${params.orderNumber}`;
    this.log(params.email, subject, html);
  }

  async sendPasswordResetEmail(
    params: PasswordResetEmailParams
  ): Promise<void> {
    const baseUrl = process.env.BASE_URL || "http://localhost:3000";
    const html = buildPasswordResetHtml(params, baseUrl);
    const subject = "Password Reset Request";
    this.log(params.email, subject, html);
  }

  private log(to: string, subject: string, html: string): void {
    const entry: LoggedEmail = { to, subject, html, sentAt: new Date() };
    this.sentEmails.push(entry);
    console.log(`[Email] To: ${to} | Subject: ${subject}`);
  }
}

// ─── Factory ───────────────────────────────────────────────────────────────────

export function createEmailService(): EmailService {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.SENDGRID_API_KEY
  ) {
    return new SendGridEmailService();
  }
  return new ConsoleEmailService();
}
