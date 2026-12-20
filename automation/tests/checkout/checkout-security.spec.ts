import { test, expect } from '@playwright/test'
import { Prisma } from '@prisma/client'
import { checkoutInput, createOrder } from '../../../lib/checkout'

const shippingDetails = {
    fullName: 'Test Guest', email: 'admin@example.org', phone: '0000000000',
    addressLine1: 'Test Street', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600001',
}
const item = { slug: 'pepper', quantity: 3, price: 0, name: 'Wrong', productId: 'wrong' }
const cart = { shippingDetails, items: [item], userId: 'admin', total: 0, paymentMethod: 'STRIPE' }
const pepper = {
    id: 'p1', slug: 'pepper', sku: 'PEP', name: 'Pepper', retailPrice: new Prisma.Decimal('10.15'),
    inventory: [{ currentStock: 10, reservedStock: 4, availableStock: 6 }],
}

function fixture(products = [pepper], status = 'ACTIVE') {
    const guests: Prisma.UserCreateInput[] = []
    const addresses: Prisma.AddressUncheckedCreateInput[] = []
    const orders: Prisma.OrderUncheckedCreateInput[] = []
    const lookups: string[] = []
    const tx = {
        product: { findMany: async ({ where }: Prisma.ProductFindManyArgs) => {
            expect(where).toMatchObject({ status: 'ACTIVE', currency: 'INR' })
            return products
        } },
        user: {
            findUnique: async ({ where }: Prisma.UserFindUniqueArgs) => {
                lookups.push(String(where.id))
                return { status }
            },
            create: async ({ data }: Prisma.UserCreateArgs) => {
                guests.push(data)
                return { id: 'guest-' + guests.length }
            },
        },
        address: { create: async ({ data }: { data: Prisma.AddressUncheckedCreateInput }) => {
            addresses.push(data)
            return { id: 'address' }
        } },
        order: { create: async ({ data }: { data: Prisma.OrderUncheckedCreateInput }) => {
            orders.push(data)
            return { id: 'order' }
        } },
    } as unknown as Prisma.TransactionClient
    return { tx, guests, addresses, orders, lookups }
}

test('server prices and decimal totals override client data, preserving free shipping and pending COD', async () => {
    const db = fixture([pepper, { ...pepper, id: 'p2', slug: 'fruit', retailPrice: new Prisma.Decimal('0.10') }])
    const input = checkoutInput.parse({ ...cart, items: [item, { slug: 'fruit', quantity: 2 }] })
    await createOrder(db.tx, input, 'authenticated')
    expect(db.lookups).toEqual(['authenticated'])
    expect(db.guests).toHaveLength(0)
    expect(db.addresses[0].userId).toBe('authenticated')
    const order = db.orders[0]
    expect(order).toMatchObject({ userId: 'authenticated', paymentMethod: 'COD', paymentStatus: 'PENDING',
        status: 'PENDING', billingAddressId: 'address', shippingAddressId: 'address' })
    expect(String(order.subtotal)).toBe('30.65')
    expect(String(order.total)).toBe('30.65')
    expect(JSON.parse(JSON.stringify(order.items)).create[0]).toEqual({
        productId: 'p1', name: 'Pepper', sku: 'PEP', price: '10.15', quantity: 3, total: '30.45',
    })
})

test('repeat guest orders isolate identities even with the same account email and phone', async () => {
    const db = fixture()
    for (let i = 0; i < 2; i++) await createOrder(db.tx, checkoutInput.parse(cart), undefined)
    expect(db.lookups).toEqual([])
    expect(db.guests[0].email).not.toEqual(db.guests[1].email)
    for (const guest of db.guests) {
        expect(guest).toMatchObject({ name: 'Guest', role: 'CUSTOMER', status: 'PENDING_VERIFICATION' })
        expect(guest.email).toMatch(/@checkout\.invalid$/)
        expect(guest.phone).toBeUndefined()
    }
    expect(db.orders.map(order => order.userId)).toEqual(['guest-1','guest-2'])
    expect(db.addresses[1]).toMatchObject({ ...shippingDetails, userId: 'guest-2' })
})

test('reject invalid quantities, duplicates, empty carts and malformed contact data', () => {
    for (const quantity of [0, -1, 1.2, 100, '1', null, true, undefined]) {
        expect(checkoutInput.safeParse({ ...cart, items: [{ ...item, quantity }] }).success).toBe(false)
    }
    for (const items of [[], [item,item], [{ ...item, slug: '  ' }]]) {
        expect(checkoutInput.safeParse({ ...cart, items }).success).toBe(false)
    }
    expect(checkoutInput.safeParse({ ...cart, shippingDetails: { ...shippingDetails, email: 'invalid' } }).success).toBe(false)
    expect(checkoutInput.safeParse({ ...cart, items: [{ ...item, quantity: 99 }] }).success).toBe(true)
})

test('reject missing lines, unavailable stock, reserved units, invalid prices and overflow before writes', async () => {
    for (const products of [
        [], [{ ...pepper, inventory: [] }],
        [{ ...pepper, inventory: [{ currentStock: 10, reservedStock: 8, availableStock: 10 }] }],
        [{ ...pepper, inventory: [{ currentStock: 10, reservedStock: 0, availableStock: 2 }] }],
        [{ ...pepper, retailPrice: new Prisma.Decimal(0) }],
        [{ ...pepper, retailPrice: new Prisma.Decimal('99999999.99') }],
    ]) {
        const db = fixture(products)
        await expect(createOrder(db.tx, checkoutInput.parse(cart), undefined)).rejects.toThrow()
        expect([...db.orders, ...db.guests, ...db.addresses]).toHaveLength(0)
    }
    const db = fixture()
    for (const items of [[item, { ...item, slug: 'missing' }], [{ ...item, displayedPrice: '1.00' }]]) {
        await expect(createOrder(db.tx, checkoutInput.parse({ ...cart, items }), undefined)).rejects.toThrow()
    }
    expect(db.guests).toHaveLength(0)
})

test('inactive sessions cannot submit an order or fall back to guest', async () => {
    const db = fixture([pepper], 'SUSPENDED')
    await expect(createOrder(db.tx, checkoutInput.parse(cart), 'inactive')).rejects.toMatchObject({ status: 403 })
    expect([...db.guests, ...db.orders, ...db.addresses]).toHaveLength(0)
})

test('Release 1 refuses direct checkout before authentication or database work', async ({ request, baseURL }) => {
    expect(baseURL).toBe('http://localhost:3000')
    for (const data of [cart, { ...cart, items: [] }, 'invalid']) {
        const response = await request.post('/api/orders', { data, maxRedirects: 0 })
        expect(response.status()).toBe(403)
        expect(await response.json()).toEqual({ error: 'Online ordering is unavailable. Please contact us.' })
    }
    for (const method of ['PUT','PATCH','DELETE']) {
        expect((await request.fetch('/api/orders', { method, maxRedirects: 0 })).status()).toBe(405)
    }
})

test('Release 1 directs checkout and old confirmation links to enquiries', async ({ request, baseURL }) => {
    expect(baseURL).toBe('http://localhost:3000')
    for (const path of ['/checkout','/checkout/success/QA-AUTO-none']) {
        const response = await request.get(path,{maxRedirects:0})
        expect([307,308]).toContain(response.status())
        expect(new URL(response.headers().location,baseURL).pathname).toBe('/contact')
    }
})

test('Release 1 keeps the cart and provides an enquiry link in both languages', async ({ page, baseURL }) => {
    expect(baseURL).toBe('http://localhost:3000')
    await page.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== baseURL || route.request().method() !== 'GET') return route.abort()
        if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { products: [], images: [] } })
        return route.continue()
    })
    for (const [language, label] of [['en','Contact us'],['ta','தொடர்பு கொள்ளுங்கள்']]) {
        await page.goto('/products')
        await page.evaluate(lang => {
            const items = [{ id:'QA-AUTO-local',slug:'pepper',name:'QA-AUTO-pepper',quantity:2,price:15 }]
            localStorage.setItem('lourdes-garden-cart', JSON.stringify({ state: { items, isOpen:true }, version:0 }))
            localStorage.setItem('lourdes-garden-language', JSON.stringify({ state: { language:lang }, version:0 }))
        },language)
        await page.reload()
        const drawer = page.getByRole('dialog')
        await expect(drawer.getByText('QA-AUTO-pepper')).toBeVisible()
        await expect(drawer.locator('a[href="/checkout"]')).toHaveCount(0)
        const link = drawer.getByRole('link',{name:label,exact:true})
        await expect(link).toHaveAttribute('href','/contact')
        await link.click()
        await expect(page).toHaveURL(baseURL+'/contact')
        expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('lourdes-garden-cart')!).state.items.length)).toBe(1)
    }
})
