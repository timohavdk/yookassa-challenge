import { INestApplication } from '@nestjs/common';
import { createAuthValidationPipe } from './auth/http/auth-validation';
import { appConfig } from './config/load-config';
import { ApiExceptionFilter } from './common/api-exception.filter';

function corsOrigins(frontendUrl: string): string[] {
  const origins = new Set<string>([frontendUrl]);
  try {
    const url = new URL(frontendUrl);
    if (url.hostname === 'localhost') url.hostname = '127.0.0.1';
    else if (url.hostname === '127.0.0.1') url.hostname = 'localhost';
    origins.add(url.origin);
  } catch {
    origins.add('http://127.0.0.1:3000');
  }
  return [...origins];
}

export function configureApp(app: INestApplication) {
  app.enableCors({
    origin: corsOrigins(appConfig.frontendUrl),
    credentials: true,
  });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalPipes(createAuthValidationPipe());
  return app;
}
