import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { MailModule } from '../mail/mail.module';
import { MailService } from '../mail/mail.service';
import { appConfig } from '../config/load-config';
import { AuthenticateSession } from './application/authenticate-session';
import { ConfirmPasswordReset } from './application/confirm-password-reset';
import { LoginThrottle } from './application/login-throttle';
import { LoginUser } from './application/login-user';
import { LogoutSession } from './application/logout-session';
import {
  MemoryRateGate,
  RESET_REQUEST_GATE,
  VERIFY_RESEND_GATE,
} from './application/memory-rate-gate';
import {
  AUTH_REPOSITORIES,
  AUTH_RUNTIME,
  CLOCK,
  ID_GENERATOR,
  MAILER,
  PASSWORD_HASHER,
  TOKEN_GENERATOR,
  UNIT_OF_WORK,
} from './application/ports';
import { RegisterUser } from './application/register-user';
import { RequestPasswordReset } from './application/request-password-reset';
import { ResendVerification } from './application/resend-verification';
import { VerifyEmail } from './application/verify-email';
import { AuthController } from './http/auth.controller';
import { SessionGuard } from './http/session.guard';
import { BcryptPasswordHasher } from './infrastructure/bcrypt-password-hasher';
import { NodeIdGenerator } from './infrastructure/node-id-generator';
import { NodeTokenGenerator } from './infrastructure/node-token-generator';
import { SystemClock } from './infrastructure/system-clock';
import { BusinessOrm } from './infrastructure/persistence/business.orm-entity';
import { EmailTokenOrm } from './infrastructure/persistence/email-token.orm-entity';
import { SessionOrm } from './infrastructure/persistence/session.orm-entity';
import { TypeOrmAuthGateway } from './infrastructure/persistence/typeorm-auth-gateway';
import { TypeOrmUnitOfWork } from './infrastructure/persistence/typeorm-unit-of-work';
import { UserOrm } from './infrastructure/persistence/user.orm-entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserOrm, BusinessOrm, SessionOrm, EmailTokenOrm]),
    MailModule,
  ],
  controllers: [AuthController],
  providers: [
    RegisterUser,
    ResendVerification,
    VerifyEmail,
    LoginUser,
    RequestPasswordReset,
    ConfirmPasswordReset,
    LogoutSession,
    AuthenticateSession,
    LoginThrottle,
    SessionGuard,
    BcryptPasswordHasher,
    NodeTokenGenerator,
    NodeIdGenerator,
    SystemClock,
    TypeOrmUnitOfWork,
    { provide: PASSWORD_HASHER, useExisting: BcryptPasswordHasher },
    { provide: TOKEN_GENERATOR, useExisting: NodeTokenGenerator },
    { provide: ID_GENERATOR, useExisting: NodeIdGenerator },
    { provide: CLOCK, useExisting: SystemClock },
    { provide: UNIT_OF_WORK, useExisting: TypeOrmUnitOfWork },
    { provide: MAILER, useExisting: MailService },
    { provide: VERIFY_RESEND_GATE, useClass: MemoryRateGate },
    { provide: RESET_REQUEST_GATE, useClass: MemoryRateGate },
    {
      provide: AUTH_REPOSITORIES,
      inject: [DataSource],
      useFactory: (dataSource: DataSource) => new TypeOrmAuthGateway(dataSource.manager),
    },
    {
      provide: AUTH_RUNTIME,
      useValue: {
        frontendUrl: appConfig.frontendUrl,
        sessionTtlMs: appConfig.sessionTtlMs,
      },
    },
  ],
  exports: [SessionGuard, AuthenticateSession],
})
export class AuthModule {}
