import { describe, it, expect, beforeEach } from "@jest/globals";
import {
  ConsoleEmailService,
  SendGridEmailService,
  createEmailService,
  buildOrderConfirmationHtml,
  buildShippingNotificationHtml,
  buildDelayNotificationHtml,
  buildPasswordResetHtml,
  OrderConfirmationParams,
  ShippingNotificationParams,
  DelayNotificationParams,
  PasswordResetEmailParams,
} from "./email.service";

// ─── Test Data ─────────────────────────────────────────────────────────────────

const orderConfirmationParams: OrderConfirmationParams = {
  email: "customer@example.com",
  orderNumber: "ORD-12345",
  items: [
    { title: "The Great Gatsby", quantity: 1, price: 12.99 },
    { title: "1984", quantity: 2, price: 9.99 },
  ],
  total: 32.97,
  estimatedDeliveryStart: "2024-01-15",
  estimatedDeliveryEnd: "2024-01-20",
};

const shippingNotificationParams: ShippingNotificationParams = {
  email: "customer@example.com",
  orderNumber: "ORD-12345",
  trackingNumber: "1Z999AA10123456784",
  carrier: "UPS",
  estimatedDeliveryDate: "2024-01-18",
};

const delayNotificationParams: DelayNotificationParams = {
  email: "customer@example.com",
  orderNumber: "ORD-12345",
  newEstimatedDeliveryDate: "2024-01-25",
};

const passwordResetParams: PasswordResetEmailParams = {
  email: "customer@example.com",
  resetToken: "abc123-reset-token",
};

// ─── ConsoleEmailService Tests ─────────────────────────────────────────────────

describe("ConsoleEmailService", () => {
  let service: ConsoleEmailService;

  beforeEach(() => {
    service = new ConsoleEmailService();
  });

  it("should log order confirmation email", async () => {
    await service.sendOrderConfirmation(orderConfirmationParams);

    expect(service.sentEmails).toHaveLength(1);
    expect(service.sentEmails[0].to).toBe("customer@example.com");
    expect(service.sentEmails[0].subject).toBe(
      "Order Confirmation - ORD-12345"
    );
    expect(service.sentEmails[0].html).toContain("ORD-12345");
    expect(service.sentEmails[0].html).toContain("The Great Gatsby");
    expect(service.sentEmails[0].html).toContain("$32.97");
    expect(service.sentEmails[0].sentAt).toBeInstanceOf(Date);
  });

  it("should log shipping notification email", async () => {
    await service.sendShippingNotification(shippingNotificationParams);

    expect(service.sentEmails).toHaveLength(1);
    expect(service.sentEmails[0].to).toBe("customer@example.com");
    expect(service.sentEmails[0].subject).toBe(
      "Your Order ORD-12345 Has Shipped"
    );
    expect(service.sentEmails[0].html).toContain("1Z999AA10123456784");
    expect(service.sentEmails[0].html).toContain("UPS");
    expect(service.sentEmails[0].html).toContain("2024-01-18");
  });

  it("should log delay notification email", async () => {
    await service.sendDelayNotification(delayNotificationParams);

    expect(service.sentEmails).toHaveLength(1);
    expect(service.sentEmails[0].to).toBe("customer@example.com");
    expect(service.sentEmails[0].subject).toBe(
      "Delivery Update - Order ORD-12345"
    );
    expect(service.sentEmails[0].html).toContain("2024-01-25");
    expect(service.sentEmails[0].html).toContain("delayed");
  });

  it("should log password reset email with correct link", async () => {
    await service.sendPasswordResetEmail(passwordResetParams);

    expect(service.sentEmails).toHaveLength(1);
    expect(service.sentEmails[0].to).toBe("customer@example.com");
    expect(service.sentEmails[0].subject).toBe("Password Reset Request");
    expect(service.sentEmails[0].html).toContain(
      "http://localhost:3000/auth/reset-password/abc123-reset-token"
    );
    expect(service.sentEmails[0].html).toContain("60 minutes");
  });

  it("should accumulate multiple sent emails", async () => {
    await service.sendOrderConfirmation(orderConfirmationParams);
    await service.sendShippingNotification(shippingNotificationParams);
    await service.sendDelayNotification(delayNotificationParams);
    await service.sendPasswordResetEmail(passwordResetParams);

    expect(service.sentEmails).toHaveLength(4);
  });

  it("should use BASE_URL env var for password reset link when set", async () => {
    const originalBaseUrl = process.env.BASE_URL;
    process.env.BASE_URL = "https://bookstore.example.com";

    await service.sendPasswordResetEmail(passwordResetParams);

    expect(service.sentEmails[0].html).toContain(
      "https://bookstore.example.com/auth/reset-password/abc123-reset-token"
    );

    process.env.BASE_URL = originalBaseUrl;
  });
});

// ─── Template Builder Tests ────────────────────────────────────────────────────

describe("Email Template Builders", () => {
  describe("buildOrderConfirmationHtml", () => {
    it("should include order number", () => {
      const html = buildOrderConfirmationHtml(orderConfirmationParams);
      expect(html).toContain("ORD-12345");
    });

    it("should include all items", () => {
      const html = buildOrderConfirmationHtml(orderConfirmationParams);
      expect(html).toContain("The Great Gatsby");
      expect(html).toContain("1984");
    });

    it("should include total", () => {
      const html = buildOrderConfirmationHtml(orderConfirmationParams);
      expect(html).toContain("$32.97");
    });

    it("should include estimated delivery range", () => {
      const html = buildOrderConfirmationHtml(orderConfirmationParams);
      expect(html).toContain("2024-01-15");
      expect(html).toContain("2024-01-20");
    });
  });

  describe("buildShippingNotificationHtml", () => {
    it("should include tracking number and carrier", () => {
      const html = buildShippingNotificationHtml(shippingNotificationParams);
      expect(html).toContain("1Z999AA10123456784");
      expect(html).toContain("UPS");
    });

    it("should include estimated delivery date", () => {
      const html = buildShippingNotificationHtml(shippingNotificationParams);
      expect(html).toContain("2024-01-18");
    });
  });

  describe("buildDelayNotificationHtml", () => {
    it("should include new estimated delivery date", () => {
      const html = buildDelayNotificationHtml(delayNotificationParams);
      expect(html).toContain("2024-01-25");
    });

    it("should include order number", () => {
      const html = buildDelayNotificationHtml(delayNotificationParams);
      expect(html).toContain("ORD-12345");
    });
  });

  describe("buildPasswordResetHtml", () => {
    it("should include reset link with token", () => {
      const html = buildPasswordResetHtml(
        passwordResetParams,
        "http://localhost:3000"
      );
      expect(html).toContain(
        "http://localhost:3000/auth/reset-password/abc123-reset-token"
      );
    });

    it("should mention 60 minute expiry", () => {
      const html = buildPasswordResetHtml(
        passwordResetParams,
        "http://localhost:3000"
      );
      expect(html).toContain("60 minutes");
    });

    it("should use custom base URL", () => {
      const html = buildPasswordResetHtml(
        passwordResetParams,
        "https://mystore.com"
      );
      expect(html).toContain(
        "https://mystore.com/auth/reset-password/abc123-reset-token"
      );
    });
  });
});

// ─── Factory Tests ─────────────────────────────────────────────────────────────

describe("createEmailService", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalApiKey = process.env.SENDGRID_API_KEY;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    process.env.SENDGRID_API_KEY = originalApiKey;
  });

  it("should return ConsoleEmailService in development", () => {
    process.env.NODE_ENV = "development";
    delete process.env.SENDGRID_API_KEY;

    const service = createEmailService();
    expect(service).toBeInstanceOf(ConsoleEmailService);
  });

  it("should return ConsoleEmailService in test environment", () => {
    process.env.NODE_ENV = "test";
    delete process.env.SENDGRID_API_KEY;

    const service = createEmailService();
    expect(service).toBeInstanceOf(ConsoleEmailService);
  });

  it("should return ConsoleEmailService when production but no API key", () => {
    process.env.NODE_ENV = "production";
    delete process.env.SENDGRID_API_KEY;

    const service = createEmailService();
    expect(service).toBeInstanceOf(ConsoleEmailService);
  });

  it("should return SendGridEmailService in production with API key", () => {
    process.env.NODE_ENV = "production";
    process.env.SENDGRID_API_KEY = "SG.test-api-key";

    const service = createEmailService();
    expect(service).toBeInstanceOf(SendGridEmailService);
  });
});
