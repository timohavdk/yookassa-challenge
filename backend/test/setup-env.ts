import 'reflect-metadata';
import { TEST_DATABASE_URL } from './postgres';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.FRONTEND_URL = 'http://localhost:3000';
process.env.DEV_MAILBOX = '1';
process.env.SESSION_TTL_DAYS = '7';
process.env.PORT = '3001';
process.env.SMTP_HOST = '';
