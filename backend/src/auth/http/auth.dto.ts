import { Allow } from 'class-validator';
import { Transform } from 'class-transformer';
import { normalizeEmail } from '../domain/email-address';
import { IsAccountEmail, IsRegisterPassword } from './password.decorators';

function asText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export class RegisterDto {
  @Transform(({ value }) => (typeof value === 'string' ? normalizeEmail(value) : ''))
  @IsAccountEmail()
  email!: string;

  @Transform(({ value }) => asText(value))
  @Allow()
  password!: string;

  @Transform(({ value }) => asText(value))
  @IsRegisterPassword()
  passwordConfirmation!: string;
}

export class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? normalizeEmail(value) : ''))
  @Allow()
  email!: string;

  @Transform(({ value }) => asText(value))
  @Allow()
  password!: string;
}

export class EmailDto {
  @Transform(({ value }) => (typeof value === 'string' ? normalizeEmail(value) : ''))
  @Allow()
  email!: string;
}

export class VerifyEmailDto {
  @Transform(({ value }) => asText(value))
  @Allow()
  token!: string;
}

export class ConfirmPasswordResetDto {
  @Transform(({ value }) => asText(value))
  @Allow()
  token!: string;

  @Transform(({ value }) => asText(value))
  @Allow()
  password!: string;
}
