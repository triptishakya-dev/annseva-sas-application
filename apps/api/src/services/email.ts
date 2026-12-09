export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
};

export interface EmailAdapter {
  send(message: EmailMessage): Promise<void>;
}

/** Local development email adapter that logs delivery events without external SMTP credentials. */
export function createConsoleEmailAdapter(): EmailAdapter {
  return {
    async send(message) {
      const domain = message.to.split('@')[1] ?? 'unknown';
      console.info(
        `[email:dev] queued notification email to *@${domain} (${message.subject})`,
      );
    },
  };
}

/** Optional HTTP webhook email adapter when EMAIL_WEBHOOK_URL is configured. */
export function createWebhookEmailAdapter(
  webhookUrl: string,
  fromAddress = 'no-reply@annaconnect.local',
): EmailAdapter {
  return {
    async send(message) {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: fromAddress,
          to: message.to,
          subject: message.subject,
          text: message.text,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new Error(`Email webhook returned HTTP ${res.status}`);
      }
    },
  };
}
