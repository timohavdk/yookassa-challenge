export class UserSession {
  readonly id: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;

  private constructor(
    id: string,
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ) {
    this.id = id;
    this.userId = userId;
    this.tokenHash = tokenHash;
    this.expiresAt = expiresAt;
  }

  static open(input: {
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): UserSession {
    return new UserSession(
      input.id,
      input.userId,
      input.tokenHash,
      input.expiresAt,
    );
  }

  isExpired(now: Date): boolean {
    return this.expiresAt.getTime() <= now.getTime();
  }
}
