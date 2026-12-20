import { test as base, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export const origin = 'http://127.0.0.1:8080';
export const tag = () => 'QA-AUTO-' + randomUUID().slice(0, 12);
export const test = base.extend<{ diagnostics: string[] }>({
    diagnostics: [async ({ page, baseURL }, use, info) => {
        expect(process.env.QA_REGRESSION).toBe('1');
        expect(baseURL).toBe(origin);
        const problems: string[] = [];
        const events: string[] = [];
        const pathOf = (url: string) => new URL(url).pathname.replace(/\/[^/]{20,}/g, '/[id]');
        await page.context().route('**/*', route => {
            const req = route.request();
            if (new URL(req.url()).origin !== origin || !['GET','HEAD'].includes(req.method())) {
                return route.abort();
            }
            return route.continue();
        });
        page.on('pageerror', err => problems.push('Page exception: ' + err.name));
        page.on('console', msg => {
            if (msg.type() !== 'error') return;
            const url = msg.location().url;
            if (url && !url.startsWith(origin + '/')) return;
            const code = msg.text().match(/Minified React error #\d+|Failed to fetch products|CLIENT_FETCH_ERROR/)?.[0];
            if (msg.text().startsWith('Failed to load resource')) return; // counted by response/requestfailed
            problems.push(code ?? ('Console error ' + (url ? pathOf(url) : 'inline')));
        });
        page.on('requestfailed', req => {
            if (req.url().startsWith(origin + '/api/') && req.failure()?.errorText !== 'net::ERR_ABORTED') {
                problems.push('API request failed ' + pathOf(req.url()));
            }
        });
        page.on('response', res => {
            if (!res.url().startsWith(origin + '/')) return;
            const path = pathOf(res.url());
            if (path.startsWith('/api/') || res.request().isNavigationRequest()) events.push(res.status() + ' ' + path);
            if (res.status() >= 400) problems.push(res.status() + ' ' + path);
        });
        await use(problems);
        if (problems.length || info.status !== info.expectedStatus) {
            await info.attach('sanitized-events', {body: Buffer.from([...events,...problems].join('\n')), contentType:'text/plain'});
            if (!page.isClosed() && page.url().startsWith(origin + '/') && !info.titlePath.some(t=>t.includes('[private]'))) {
                if (info.title.includes('responsive')) {
                    await page.getByTestId('footer-info-email').evaluate(el => el.scrollIntoView({block:'center'}),undefined,{timeout:1500}).catch(()=>{});
                    await page.evaluate(()=>window.scrollTo(0,window.scrollY));
                }
                const image = await page.screenshot({ mask: [page.locator('input, textarea, [contenteditable], tbody')], timeout: 4000 }).catch(() => null);
                if (image) await info.attach('masked-page', {body:image, contentType:'image/png'});
            }
        }
        expect([...new Set(problems)], 'Unexpected browser errors or failed responses').toEqual([]);
    }, {auto:true}],
});

export async function checkWidth(page: Page) {
    const width = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        emailRight: Math.round(document.querySelector('[data-testid=footer-info-email]')?.getBoundingClientRect().right ?? 0),
        viewport: innerWidth,
    }));
    expect.soft(width.overflow, new URL(page.url()).pathname + ' ' + JSON.stringify(width)).toBeLessThanOrEqual(1);
}
export { expect };
