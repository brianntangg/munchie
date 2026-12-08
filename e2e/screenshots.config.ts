import base from './playwright.config';
import { defineConfig } from '@playwright/test';

// Retakes the README user-guide screenshots (docs/images) against a running stack: npm run screenshots
export default defineConfig({ ...base, testDir: './screenshots', retries: 0 });
