import { config as loadDotenv } from 'dotenv';
import { resolve } from 'path';
import { AppConfig } from './app-config';
import { envSchema, toAppConfig, ValidatedEnv } from './env.schema';

loadDotenv({ path: resolve(process.cwd(), '.env') });

const { value, error } = envSchema.validate(process.env, {
  abortEarly: false,
  allowUnknown: true,
  convert: true,
});

if (error) {
  throw new Error(`Invalid environment: ${error.message}`);
}

export const appConfig: AppConfig = toAppConfig(value as ValidatedEnv);
