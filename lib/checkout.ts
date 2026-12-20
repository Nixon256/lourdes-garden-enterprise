import { randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { z } from 'zod'

const text = (limit: number) => z.string().trim().min(1).max(limit).refine(value => !value.includes('\0'))
const line = z.object({
    slug: text(200),
    quantity: z.number().int().min(1).max(99),
    // Only used to detect a stale displayed price. Never used for billing.
    displayedPrice: z.union([z.string(), z.number()]).transform(String)
        .pipe(z.string().regex(/^\d{1,8}(\.\d{1,2})?$/)).optional(),
})
export const checkoutInput = z.object({
    items: z.array(line).min(1).max(100).refine(items =>
        new Set(items.map(item => item.slug)).size === items.length),
    shippingDetails: z.object({
        fullName: text(200), email: z.string().trim().max(254).email(),
        phone: text(32).regex(/^[+\d ()-]+$/).refine(value => /\d/.test(value)),
        addressLine1: text(500), addressLine2: z.string().trim().max(500).refine(value => !value.includes('\0')).optional(),
        city: text(150), state: text(150), postalCode: text(20),
        country: z.literal('India').default('India'),
    }),
})

export class CheckoutError extends Error {
    constructor(message: string, readonly status = 409) {
        super(message)
    }
}

const moneyLimit = new Prisma.Decimal('99999999.99')

export async function createOrder(
    tx: Prisma.TransactionClient,
    input: z.infer<typeof checkoutInput>,
    sessionId: string | undefined,
) {
    if (sessionId) {
        const account = await tx.user.findUnique({ where: { id: sessionId }, select: { status: true } })
        if (account?.status !== 'ACTIVE') throw new CheckoutError('Please sign in again.', 403)
    }

    const products = await tx.product.findMany({
        where: { slug: { in: input.items.map(item => item.slug) }, status: 'ACTIVE', currency: 'INR' },
        select: {
            id: true, slug: true, sku: true, name: true, retailPrice: true,
            inventory: {
                where: { OR: [{ expiryDate: null }, { expiryDate: { gt: new Date() } }] },
                select: { availableStock: true, currentStock: true, reservedStock: true },
            },
        },
    })
    const bySlug = new Map(products.map(product => [product.slug, product]))
    let subtotal = new Prisma.Decimal(0)
    const lines = input.items.map(({ slug, quantity, displayedPrice }) => {
        const product = bySlug.get(slug)
        const available = product?.inventory.reduce((sum, row) =>
            sum + Math.max(0, Math.min(row.availableStock, row.currentStock - row.reservedStock)), 0)
        if (!product || !available || available < quantity || !product.retailPrice.isFinite()
            || product.retailPrice.lte(0)) {
            throw new CheckoutError('A product is unavailable or has insufficient stock. Please review your cart.')
        }
        const price = product.retailPrice
        if (displayedPrice !== undefined && !price.eq(displayedPrice)) {
            throw new CheckoutError('A price changed. Remove the item and add it again before ordering.')
        }
        const total = price.mul(quantity)
        subtotal = subtotal.plus(total)
        if (subtotal.gt(moneyLimit)) throw new CheckoutError('Order exceeds the supported amount.', 400)
        return { productId: product.id, sku: product.sku, name: product.name, price, quantity, total }
    })

    // The schema requires a user. Never look up or claim an account using guest contact data.
    const userId = sessionId ?? (await tx.user.create({
        data: {
            email: `guest-${randomUUID()}@checkout.invalid`, name: 'Guest',
            role: 'CUSTOMER', status: 'PENDING_VERIFICATION',
        },
        select: { id: true },
    })).id
    const address = await tx.address.create({
        data: { ...input.shippingDetails, userId, type: 'SHIPPING' },
        select: { id: true },
    })
    return tx.order.create({
        data: {
            orderNumber: `ORD-${Date.now()}-${randomUUID().slice(0, 8)}`,
            userId, status: 'PENDING', paymentStatus: 'PENDING', paymentMethod: 'COD',
            subtotal, total: subtotal, currency: 'INR',
            shippingAddressId: address.id, billingAddressId: address.id,
            items: { create: lines },
        },
        select: { id: true },
    })
}
