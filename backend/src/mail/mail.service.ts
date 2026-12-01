import { Inject, Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import type { Mailer } from '../auth/application/ports';
import { MailDeliveryFailed } from './mail-delivery-failed';

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

@Injectable()
export class MailService implements Mailer {
  private readonly mailbox = new Map<string, MailMessage>();
  private smtpUnreachable = false;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async send(message: MailMessage): Promise<void> {
    const printed = `[mail] to=${message.to} subject=${message.subject}\n${message.text}`;

    if (!this.config.smtp.host || this.smtpUnreachable) {
      console.log(printed);
    } else {
      try {
        await this.deliver(message);
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        if (this.config.isProduction) {
          console.error(`[mail] ${detail}`);
          throw new MailDeliveryFailed();
        }
        this.smtpUnreachable = true;
        console.error(`[mail] SMTP недоступен (${detail}), письмо записано в лог`);
        console.log(printed);
      }
    }

    if (this.config.devMailbox) {
      this.mailbox.set(message.to.trim().toLowerCase(), message);
    }
  }

  private async deliver(message: MailMessage): Promise<void> {
    const { smtp } = this.config;
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    });
    await transporter.sendMail({
      from: smtp.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  }

  getLast(email: string): MailMessage | null {
    return this.mailbox.get(email.trim().toLowerCase()) ?? null;
  }
}
