import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { isValidEmail, normalizeEmail } from '../domain/email-address';
import { passwordProblem, PASSWORD_WEAK } from '../domain/password';

function asPassword(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function IsAccountEmail(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isAccountEmail',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          return typeof value === 'string' && isValidEmail(normalizeEmail(value));
        },
        defaultMessage() {
          return 'Некорректный email';
        },
      },
    });
  };
}

export function IsRegisterPassword(validationOptions?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isRegisterPassword',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(_value: unknown, args: ValidationArguments) {
          const dto = args.object as {
            password?: unknown;
            passwordConfirmation?: unknown;
          };
          return (
            passwordProblem(asPassword(dto.password), asPassword(dto.passwordConfirmation)) ===
            null
          );
        },
        defaultMessage(args: ValidationArguments) {
          const dto = args.object as {
            password?: unknown;
            passwordConfirmation?: unknown;
          };
          return (
            passwordProblem(asPassword(dto.password), asPassword(dto.passwordConfirmation)) ??
            PASSWORD_WEAK
          );
        },
      },
    });
  };
}
