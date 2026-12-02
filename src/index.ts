import 'dotenv/config';
import type { Express } from 'express';
import { createLazyExpressApp } from './runtime.js';

const app: Express = createLazyExpressApp();

export default app;
