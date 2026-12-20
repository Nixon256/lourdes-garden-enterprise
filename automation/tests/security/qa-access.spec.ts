import { test, expect } from '@playwright/test';
import { HomePage } from '../../pages/HomePage';

test('QA-AUTO preflight loads the live QA homepage', async ({ page, baseURL }, testInfo) => {
    expect(process.env.QA_PREFLIGHT === '1' || process.env.QA_REGRESSION === '1').toBe(true);
    const origin = `http://127.0.0.1:${process.env.QA_PROXY_PORT}`;
    expect(baseURL).toBe(origin);
    // Prevent redirects to other environments and any application writes.
    await page.route('**/*', route => {
        const request = route.request();
        if (new URL(request.url()).origin !== origin || !['GET', 'HEAD'].includes(request.method())) {
            return route.abort();
        }
        return route.continue();
    });
    const home = new HomePage(page);
    const response = await home.goto();
    await testInfo.attach('QA response metadata', {
        body: JSON.stringify({
            origin, status: response?.status(), server: response?.headers().server,
            date: response?.headers().date,
        }),
        contentType: 'application/json',
    });
    expect(response?.status(), 'QA must allow homepage access before regression').toBe(200);
    await expect(home.heroSection).toBeVisible();
    await expect(home.headerBrandLink).toBeVisible();
});
