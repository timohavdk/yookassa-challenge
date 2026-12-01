import { Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { ApiException } from '../common/api.exception';

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

@Injectable()
export class MailService {
  private readonly mailbox = new Map<string, MailMessage>();
  private smtpUnreachable = false;

  async send(to: string, subject: string, text: string): Promise<void> {
    const printed = `[mail] to=${to} subject=${subject}\n${text}`;

    if (!process.env.SMTP_HOST || this.smtpUnreachable) {
      console.log(printed);
    } else {
      try {
        await this.deliver(to, subject, text);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        if (process.env.NODE_ENV === 'production') {
          console.error(`[mail] ${detail}`);
          throw new ApiException(502, 'mail_failed', 'Не удалось отправить письмо');
        }
        this.smtpUnreachable = true;
        console.error(`[mail] SMTP недоступен (${detail}), письмо записано в лог`);
        console.log(printed);
      }
    }

    if (
      process.env.DEV_MAILBOX === '1' &&
      process.env.NODE_ENV !== 'production'
    ) {
      this.mailbox.set(to.trim().toLowerCase(), { to, subject, text });
    }
  }

  private async deliver(to: string, subject: string, text: string): Promise<void> {
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465 || process.env.SMTP_SECURE === '1',
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
    await transporter.sendMail({
      from: process.env.MAIL_FROM || 'noreply@localhost',
      to,
      subject,
      text,
    });
  }

  getLast(email: string): MailMessage | null {
    return this.mailbox.get(email.trim().toLowerCase()) ?? null;
  }
}
