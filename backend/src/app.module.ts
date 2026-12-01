import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { DevMailboxModule } from './dev/dev-mailbox.module';
import { OnboardingModule } from './onboarding/onboarding.module';

const devMailbox =
  process.env.NODE_ENV !== 'production' && process.env.DEV_MAILBOX === '1';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres' as const,
        url: process.env.DATABASE_URL,
        autoLoadEntities: true,
        synchronize: process.env.NODE_ENV !== 'production',
      }),
    }),
    AuthModule,
    OnboardingModule,
    ...(devMailbox ? [DevMailboxModule] : []),
  ],
})
export class AppModule {}
