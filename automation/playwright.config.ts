import { defineConfig, devices } from '@playwright/test';

const qaPreflight = process.env.QA_PREFLIGHT === '1';
const regression = process.env.QA_REGRESSION === '1';
const qa = qaPreflight || regression;
const localBuild = process.env.QA_LOCAL_BUILD === '1';
if (qa && localBuild) throw new Error('Choose either local build or live QA');
const proxyPort = process.env.QA_PROXY_PORT ?? '';
if (qa && proxyPort !== '8080') {
    throw new Error('Set QA_PROXY_PORT to the authorized local Cloud Run proxy port.');
}

/**
 * Playwright Configuration for Lourdes Garden Enterprise
 * See https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
    testDir: './tests',
    ...(qa ? {
        testMatch: regression
            ? ['**/qa-regression.spec.ts','**/qa-access.spec.ts','**/checkout/checkout-security.spec.ts']
            : '**/qa-access.spec.ts',
        // Reuse only the five in-memory checkout cases from the existing suite.
        ...(regression ? { grep: /qa-(regression|access)\.spec\.ts|checkout-security\.spec\.ts (server prices|repeat guest orders|reject invalid quantities|reject missing lines|inactive sessions)/ } : {}),
        outputDir: regression ? 'test-results/qa-regression' : 'test-results/qa-proxy-access',
        timeout: 60000,
    } : { testIgnore: ['**/qa-access.spec.ts', '**/qa-regression.spec.ts'] }),

    /* Run tests in files in parallel */
    fullyParallel: true,

    /* Fail the build on CI if you accidentally left test.only in the source code */
    forbidOnly: !!process.env.CI,

    /* Retry on CI only */
    retries: qa ? 0 : process.env.CI ? 2 : 0,

    /* Opt out of parallel tests on CI */
    workers: qa || process.env.CI ? 1 : undefined,

    /* Reporter to use */
    reporter: qa ? [
        ['html', { outputFolder: regression ? 'playwright-report/qa' : 'playwright-report/access', open: 'never' }],
        ['json', { outputFile: regression ? 'test-results/qa.json' : 'test-results/access.json' }],
        ['list'],
    ] : [
        ['html', { outputFolder: 'playwright-report' }],
        ['json', { outputFile: 'test-results/results.json' }],
        ['junit', { outputFile: 'test-results/junit.xml' }],
        ['list']
    ],

    /* Shared settings for all the projects below */
    use: {
        /* Base URL to use in actions like `await page.goto('/')` */
        baseURL: qa
            ? `http://127.0.0.1:${proxyPort}`
            : 'http://localhost:3000',
        ...(qa ? { serviceWorkers: 'block' as const } : {}),

        /* Collect trace when retrying the failed test */
        // QA evidence is allowlisted by the fixture. Raw network traces include cookies.
        trace: qa ? 'off' : 'on-first-retry',

        /* Screenshot on failure */
        screenshot: regression ? 'off' : 'only-on-failure',

        /* Video on failure */
        video: qa ? 'off' : 'retain-on-failure',

        /* Timeout for each action */
        actionTimeout: 10000,
    },

    /* Configure projects for major browsers */
    projects: [
        {
            name: 'chromium',
            use: {
                ...devices['Desktop Chrome'],
                viewport: { width: 1920, height: 1080 }
            },
        },

        {
            name: 'firefox',
            use: {
                ...devices['Desktop Firefox'],
                viewport: { width: 1920, height: 1080 }
            },
        },

        {
            name: 'webkit',
            use: {
                ...devices['Desktop Safari'],
                viewport: { width: 1920, height: 1080 }
            },
        },

        /* Test against mobile viewports */
        {
            name: 'mobile-chrome',
            use: { ...devices['Pixel 5'] },
        },
        {
            name: 'mobile-safari',
            use: { ...devices['iPhone 12'] },
        },

        /* Test against tablet viewports */
        {
            name: 'tablet',
            use: { ...devices['iPad Pro'] },
        },
    ],

    /* Run your local dev server before starting the tests */
    webServer: qa ? undefined : {
        command: localBuild ? 'cd .. && node automation/scripts/local-auth-server.mjs' : 'cd .. && npm run dev',
        url: localBuild ? 'http://127.0.0.1:3000' : 'http://localhost:3000',
        reuseExistingServer: !localBuild && !process.env.CI,
        timeout: 120000,
    },
});
