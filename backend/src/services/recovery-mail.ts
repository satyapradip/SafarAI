import nodemailer from 'nodemailer';
import { config } from '../config/index.js';

export interface RecoveryMailer {
  origin: string;
  deliver(to: string, resetUrl: URL): Promise<void>;
}

export function configuredRecoveryMailer(): RecoveryMailer | undefined {
  const { RECOVERY_SMTP_HOST: host, RECOVERY_SMTP_PORT: port, RECOVERY_EMAIL_FROM: from,
    RECOVERY_PUBLIC_ORIGIN: origin, RECOVERY_SMTP_USER: user, RECOVERY_SMTP_PASSWORD: pass } = config;
  if (!host || !from || !origin) return undefined;
  const transport = nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: true, auth: user && pass ? { user, pass } : undefined,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  return { origin, async deliver(to, url) {
    await transport.sendMail({ from, to, subject: 'Reset your SafarAI password',
      text: `Use this link within 15 minutes to choose a new password.\n\n${url.href}\n\nIf you did not request this, you can ignore this email.` });
  } };
}
