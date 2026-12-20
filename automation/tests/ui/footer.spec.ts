import { test, expect } from '@playwright/test';
import { BasePage } from '../../pages/BasePage';

for (const path of ['/', '/products', '/gallery', '/contact']) {
    test('QA-UI-001 footer fits without horizontal scrolling on ' + path, async ({page, baseURL}) => {
        test.setTimeout(90000);
        expect(baseURL).toBe('http://localhost:3000');
        const view = new BasePage(page);
        // Render the real local layout without requesting remote content or a database.
        await page.route('**/*', route => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.origin !== baseURL || request.method() !== 'GET') return route.abort();
            if (url.pathname.startsWith('/api/')) {
                const json = url.pathname === '/api/products' ? { products: [] }
                    : url.pathname === '/api/gallery' ? { images: [] } : {};
                return route.fulfill({json});
            }
            return route.continue();
        });
        await page.setViewportSize({width:768,height:1024});
        await page.goto(path);
        await expect(view.footerInfoEmail).toBeVisible();
        await expect(view.footerInfoEmail).toHaveAttribute('href', /^mailto:/);
        for (const language of ['ENGLISH','தமிழ்']) {
            if (language === 'தமிழ்') await view.languageToggle.click();
            await expect(view.languageToggle).toHaveText(language);
            for (const width of [768, 820, 960, 1024, 1280, 1440, 390]) {
                await test.step(language + ' at ' + width + 'px', async () => {
                    await page.setViewportSize({width,height:1024});
                    const bounds = await view.footerInfoEmail.evaluate(async link => {
                        await document.fonts.ready;
                        const root = document.documentElement;
                        const box = link.getBoundingClientRect();
                        return {
                            overflow: root.scrollWidth - root.clientWidth,
                            overhang: box.right - root.clientWidth,
                            clipped: link.scrollWidth - link.clientWidth,
                        };
                    });
                    expect(bounds.overflow).toBeLessThanOrEqual(1);
                    expect(bounds.overhang).toBeLessThanOrEqual(1);
                    expect(bounds.clipped).toBeLessThanOrEqual(1);
                });
            }
            await page.setViewportSize({width:768,height:1024});
        }
    });
}
