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

test('local checkout endpoint rejects malformed requests before database work', async ({ request, baseURL }) => {
    test.skip(!baseURL || !['localhost','127.0.0.1'].includes(new URL(baseURL).hostname), 'Local only')
    const invalid = await request.post('/api/orders', { data: { ...cart, items: [{ ...item, quantity: -1 }] } })
    expect(invalid.status()).toBe(400)
    const plain = await request.post('/api/orders', { data: 'invalid', headers: { 'Content-Type': 'text/plain' } })
    expect(plain.status()).toBe(415)
})

test('checkout keeps cart on conflict and submits only one request per attempt', async ({ page, baseURL }) => {
    test.skip(!baseURL || !['localhost','127.0.0.1'].includes(new URL(baseURL).hostname), 'Local only')
    test.setTimeout(60000)
    await page.route('**/*', route => {
        const target = new URL(route.request().url())
        return target.origin === new URL(baseURL!).origin ? route.continue() : route.abort()
    })
    await page.addInitScript(() => {
        const items = [{ id: 'p1', slug: 'pepper', name: 'Pepper', quantity: 3, price: 10.15 }]
        localStorage.setItem('lourdes-garden-cart', JSON.stringify({ state: { items }, version: 0 }))
    })
    const bodies: Record<string, unknown>[] = []
    await page.route('**/api/orders', async route => {
        bodies.push(route.request().postDataJSON())
        if (bodies.length === 1) return route.fulfill({ status: 409, json: { error: 'Price changed' } })
        return route.fulfill({ json: { success: true, orderId: 'test-only' } })
    })
    await page.goto('/checkout')
    const form = page.locator('main form')
    const fields = form.locator('input[required]')
    for (const [index, value] of Object.values(shippingDetails).entries()) await fields.nth(index).fill(value)
    await form.evaluate(element => {
        const checkout = element as HTMLFormElement
        checkout.requestSubmit()
        checkout.requestSubmit()
    })
    await expect(page.getByText('Price changed')).toBeVisible()
    expect(bodies).toHaveLength(1)
    expect(bodies[0]).not.toHaveProperty('total')
    expect(bodies[0].items).toEqual([{ slug: 'pepper', quantity: 3, displayedPrice: 10.15 }])
    await form.getByRole('button', { name: 'Place Order' }).click()
    await expect(page).toHaveURL(/checkout\/success\/test-only/, { timeout: 15000 })
    expect(bodies).toHaveLength(2)
})
