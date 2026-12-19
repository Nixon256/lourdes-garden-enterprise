import { test, expect } from '@playwright/test'
import { availableStock, cleanHtml, productInput, slugBase } from '../../../lib/productInput'

const product = {
    name: 'Black Pepper', nameTa: 'மிளகு', sku: 'TEST-PEPPER', categoryId: 'test-category',
    status: 'ACTIVE', type: 'SPICE', unit: 'kg', currentStock: '8',
    basePrice: '10.00', retailPrice: '13.25', wholesalePrice: '', weight: '0.123',
    warehouse: 'Test', lowStockAlert: '0', reorderPoint: '5', isBestSeller: true,
    isNewArrival: true, keywords: ['pepper'], metaTitle: 'Pepper', metaDescription: 'Test',
}

test('product input preserves Tamil, zero alerts, SEO and optional numbers', () => {
    expect(productInput.parse(product)).toMatchObject({
        ...product, basePrice: 10, retailPrice: 13.25, currentStock: 8, weight: 0.123,
        wholesalePrice: null, lowStockAlert: 0, reorderPoint: 5,
    })
    expect(productInput.partial().parse({ nameTa: 'மிளகு' })).toEqual({ nameTa: 'மிளகு' })
})

test('reject invalid prices, quantities, flags and required fields', () => {
    for (const patch of [
        { sku: ' ' }, { name: '' }, { categoryId: '' }, { currentStock: '' },
        { currentStock: 1.5 }, { currentStock: -1 }, { currentStock: 2147483648 },
        { basePrice: '9.999' }, { retailPrice: 0 }, { wholesalePrice: -1 },
        { type: 'INVALID' }, { status: 'invalid' }, { isOrganic: 'false' }, { slug: 'bad/url' },
    ]) expect(productInput.safeParse({ ...product, ...patch }).success).toBe(false)
})

test('stock respects reservations and slug generation has a fallback', () => {
    expect(availableStock(7, 3)).toBe(4)
    expect(availableStock(2, 3)).toBeNull()
    expect(slugBase(' Fresh / Black Pepper! ', 'SKU')).toBe('fresh-black-pepper')
    expect(slugBase('மிளகு', 'TEST-PEPPER')).toBe('test-pepper')
})

test('retain formatting and safe links only', () => {
    const html = cleanHtml('<ul><li><strong>மிளகு</strong></li></ul><a href="https://example.org">ok</a><a href="javascript:void(0)">bad</a><script>bad()</script>')
    expect(html).toContain('<strong>மிளகு</strong>')
    expect(html).toContain('https://example.org')
    expect(html).not.toMatch(/javascript|script|bad\(\)/)
})

test('anonymous requests cannot read admin data or write products', async ({ request, baseURL }) => {
    test.skip(!baseURL || !['localhost','127.0.0.1'].includes(new URL(baseURL).hostname), 'Local requests only')
    for (const [method, path] of [
        ['GET','contact'], ['GET','orders'], ['GET','products/test-only'], ['PATCH','products/test-only'],
        ['POST','products'], ['POST','upload'], ['POST','gallery'],
    ]) {
        const res = await request.fetch('/api/' + path, { method, maxRedirects: 0 })
        expect([401, 403], path).toContain(res.status())
    }
})

test('cookie presence alone cannot authorize the admin layout or protected APIs', async ({ page, baseURL }) => {
    test.skip(!baseURL || !['localhost','127.0.0.1'].includes(new URL(baseURL).hostname), 'Local only')
    await page.context().addCookies([{ name: 'next-auth.session-token', value: 'invalid', url: baseURL! }])
    await page.goto('/admin/orders')
    await expect(page).toHaveURL(/\/login(?:\?|$)/)
    for (const path of ['orders', 'contact', 'products/test-only']) {
        const res = await page.request.get('/api/' + path, {
            headers: { cookie: 'next-auth.session-token=invalid' }, maxRedirects: 0,
        })
        expect([401, 403], path).toContain(res.status())
    }
})
