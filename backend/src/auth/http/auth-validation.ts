import { ValidationError, ValidationPipe } from '@nestjs/common';
import { ApiException } from '../../common/api.exception';
import { EMAIL_INVALID } from '../domain/messages';
import { PASSWORD_WEAK } from '../domain/password';

function flatten(errors: ValidationError[]): ValidationError[] {
  const result: ValidationError[] = [];
  for (const error of errors) {
    result.push(error);
    if (error.children?.length) result.push(...flatten(error.children));
  }
  return result;
}

export function authValidationExceptionFactory(errors: ValidationError[]): ApiException {
  const flat = flatten(errors);
  if (flat.some((error) => error.property === 'email' && error.constraints)) {
    return new ApiException(422, 'email_invalid', EMAIL_INVALID);
  }
  const passwordError = flat.find(
    (error) =>
      (error.property === 'password' || error.property === 'passwordConfirmation') &&
      error.constraints,
  );
  const message = passwordError?.constraints
    ? Object.values(passwordError.constraints)[0]
    : PASSWORD_WEAK;
  return new ApiException(422, 'password_invalid', message);
}

export function createAuthValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: false,
    exceptionFactory: authValidationExceptionFactory,
  });
}
