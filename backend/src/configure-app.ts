import { INestApplication } from '@nestjs/common';
import { createAuthValidationPipe } from './auth/http/auth-validation';
import { ApiExceptionFilter } from './common/api-exception.filter';

export function configureApp(app: INestApplication) {
  app.enableCors({
    origin: 'http://localhost:3000',
    credentials: true,
  });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalPipes(createAuthValidationPipe());
  return app;
}
