export const EmailTokenType = {
  Verify: 'verify_email',
  Reset: 'password_reset',
} as const;

export type EmailTokenType = (typeof EmailTokenType)[keyof typeof EmailTokenType];

export interface EmailTokenSnapshot {
  id: string;
  userId: string;
  type: EmailTokenType;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
}

function copyDate(value: Date | null): Date | null {
  return value ? new Date(value.getTime()) : null;
}

export class EmailToken {
  private constructor(private readonly state: EmailTokenSnapshot) {}

  static issue(input: {
    id: string;
    userId: string;
    type: EmailTokenType;
    tokenHash: string;
    expiresAt: Date;
  }): EmailToken {
    return new EmailToken({
      id: input.id,
      userId: input.userId,
      type: input.type,
      tokenHash: input.tokenHash,
      expiresAt: new Date(input.expiresAt.getTime()),
      usedAt: null,
    });
  }

  static restore(snapshot: EmailTokenSnapshot): EmailToken {
    return new EmailToken({
      ...snapshot,
      expiresAt: new Date(snapshot.expiresAt.getTime()),
      usedAt: copyDate(snapshot.usedAt),
    });
  }

  toSnapshot(): EmailTokenSnapshot {
    return {
      ...this.state,
      expiresAt: new Date(this.state.expiresAt.getTime()),
      usedAt: copyDate(this.state.usedAt),
    };
  }

  get id(): string {
    return this.state.id;
  }

  get userId(): string {
    return this.state.userId;
  }

  get type(): EmailTokenType {
    return this.state.type;
  }

  get tokenHash(): string {
    return this.state.tokenHash;
  }

  isUsable(now: Date): boolean {
    return this.state.usedAt === null && this.state.expiresAt.getTime() > now.getTime();
  }

  markUsed(now: Date): void {
    this.state.usedAt = now;
  }
}
