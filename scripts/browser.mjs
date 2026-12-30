// Shared browser launch for the test suites. Set ARCADA_CHROMIUM to a Chromium binary (and ARCADA_CHROMIUM_LIBS to its library folder) when the Playwright download is not available.
import { chromium } from '@playwright/test';

export function launchBrowser() {
  return chromium.launch({
    headless: true,
    executablePath: process.env.ARCADA_CHROMIUM || undefined,
    env: { ...process.env, ...(process.env.ARCADA_CHROMIUM_LIBS ? { LD_LIBRARY_PATH: process.env.ARCADA_CHROMIUM_LIBS } : {}) },
  });
}
