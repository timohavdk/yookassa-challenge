import { Global, Module } from '@nestjs/common';
import { APP_CONFIG } from './app-config';
import { appConfig } from './load-config';

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useValue: appConfig }],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
