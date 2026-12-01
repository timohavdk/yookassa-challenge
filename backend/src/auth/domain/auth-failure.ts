export type AuthFailureCode =
  | 'email_invalid'
  | 'password_invalid'
  | 'email_taken'
  | 'token_invalid'
  | 'invalid_credentials'
  | 'email_not_verified'
  | 'rate_limited'
  | 'unauthorized';

export class AuthFailure extends Error {
  constructor(
    readonly code: AuthFailureCode,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'AuthFailure';
  }
}

export function rateLimited(
  message: string,
  retryAfterSeconds: number,
): AuthFailure {
  return new AuthFailure('rate_limited', message, retryAfterSeconds);
}
