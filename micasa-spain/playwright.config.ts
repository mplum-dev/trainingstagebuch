import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

if (existsSync(".env.test.local")) process.loadEnvFile(".env.test.local");
const T = process.env, live = Boolean(T.TEST_SUPABASE_URL);
const chrome = existsSync("/opt/pw-browsers/chromium") ? { launchOptions: { executablePath: "/opt/pw-browsers/chromium" } } : {};
const device = (name: string) => ({ ...devices[name], browserName: "chromium" as const, defaultBrowserType: undefined, ...chrome });

// Ohne lokales Supabase laufen nur die Demo-Tests. NEXT_PUBLIC_-Werte landen beim Bauen im Programm, deshalb baut der Test selbst.
const env = {
  ...(live ? { NEXT_PUBLIC_SUPABASE_URL: T.TEST_SUPABASE_URL!, NEXT_PUBLIC_SUPABASE_ANON_KEY: T.TEST_SUPABASE_ANON_KEY!, SUPABASE_SERVICE_ROLE_KEY: T.TEST_SUPABASE_SERVICE_KEY! } : {}),
  NEXT_PUBLIC_APP_URL: "http://localhost:3000", NEXT_PUBLIC_COMMUNITY_LIVE: "true", ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: "http://127.0.0.1:4010", CRON_SECRET: "cron-test",
};
export default defineConfig({
  testDir: "tests/e2e", workers: 3, retries: 0, timeout: 45_000, reporter: "list", expect: { timeout: 8000 },
  use: { baseURL: "http://localhost:3000", locale: "de-DE", timezoneId: "Europe/Madrid", actionTimeout: 10_000, trace: "off" },
  projects: [
    { name: "iphone", use: device("iPhone 15"), testIgnore: /live/ },
    { name: "ipad", use: device("iPad (gen 7)"), testMatch: /layout/ },
    { name: "desktop", use: { ...device("Desktop Chrome"), viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    { command: "npm run build && npm start", url: "http://localhost:3000", timeout: 240_000, env, reuseExistingServer: true },
    { command: "node tests/mock-anthropic.mjs serve", url: "http://127.0.0.1:4010", reuseExistingServer: true },
  ],
});
