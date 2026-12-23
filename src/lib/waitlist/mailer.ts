// Sending through Resend's REST API with plain fetch. Server only.
// Errors carry only the HTTP status, never the response body or the address.

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers: Record<string, string>;
  /** Resend drops a repeat with the same key (24 h), so a retry never sends twice. */
  idempotencyKey: string;
}

export interface Mailer {
  send(email: OutgoingEmail): Promise<void>;
}

export class MailerError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Resend send failed (${status})`);
    this.name = "MailerError";
    this.status = status;
  }
}

export class ResendMailer implements Mailer {
  private readonly apiKey: string;
  private readonly from: string;
  private readonly replyTo: string;
  private readonly fetch: typeof fetch;

  constructor(apiKey: string, from: string, replyTo: string, fetchImpl: typeof fetch = fetch) {
    this.apiKey = apiKey;
    this.from = from;
    this.replyTo = replyTo;
    this.fetch = fetchImpl;
  }

  async send(email: OutgoingEmail): Promise<void> {
    const res = await this.fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": email.idempotencyKey,
      },
      body: JSON.stringify({
        from: this.from,
        to: [email.to],
        reply_to: this.replyTo,
        subject: email.subject,
        text: email.text,
        html: email.html,
        headers: email.headers,
      }),
    });
    if (!res.ok) throw new MailerError(res.status);
  }
}
