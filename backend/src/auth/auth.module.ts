import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailModule } from '../mail/mail.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { Business } from './entities/business.entity';
import { EmailToken } from './entities/email-token.entity';
import { Session } from './entities/session.entity';
import { User } from './entities/user.entity';
import { SessionGuard } from './session.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Business, Session, EmailToken]),
    MailModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, SessionGuard],
  exports: [AuthService, SessionGuard],
})
export class AuthModule {}
