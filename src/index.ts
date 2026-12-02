import 'dotenv/config';
import { createLazyExpressApp } from './runtime.js';

const app = createLazyExpressApp();

export default app;
