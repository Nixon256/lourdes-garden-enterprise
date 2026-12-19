import { OrderStatus, Prisma } from '@prisma/client'
import { adminAccess } from '@/lib/auth/adminAccess'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { checkoutInput, CheckoutError, createOrder } from '@/lib/checkout'

export async function POST(req: Request) {
    try {
        if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
            return NextResponse.json({ error: 'JSON required' }, { status: 415 })
        }
        const parsed = checkoutInput.safeParse(await req.json().catch(() => null))
        if (!parsed.success) {
            return NextResponse.json({ error: 'Check shipping details and cart quantities (1–99 per product).' }, { status: 400 })
        }
        const session = await getServerSession(authOptions)
        if (session && !session.user?.id) throw new CheckoutError('Please sign in again.', 403)
        const order = await prisma.$transaction(
            tx => createOrder(tx, parsed.data, session?.user?.id),
            { isolationLevel: 'Serializable' },
        )
        return NextResponse.json({ success: true, orderId: order.id })
    } catch (error) {
        if (error instanceof CheckoutError) {
            return NextResponse.json({ error: error.message }, { status: error.status })
        }
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
            return NextResponse.json({ error: 'Cart changed. Please review and try again.' }, { status: 409 })
        }
        return NextResponse.json({ error: 'Failed to create order' }, { status: 500 })
    }
}

export async function GET(req: Request) {
    try {
        const access = await adminAccess()
        if (access !== 200) return NextResponse.json({ error: 'access' }, { status: access })
        const params = new URL(req.url).searchParams
        const page = Number(params.get('page') ?? '1')
        const search = params.get('search')?.trim()
        const status = params.get('status') as OrderStatus | null
        if (!Number.isInteger(page) || page < 1 || page > 1000000 || (search && search.length > 100)
            || (status && !Object.values(OrderStatus).includes(status))) {
            return NextResponse.json({ error: 'invalid' }, { status: 400 })
        }

        const where: Prisma.OrderWhereInput = {
            status: status || undefined,
            ...(search && { OR: [
                { orderNumber: { contains: search, mode: 'insensitive' } },
                { shippingAddress: { fullName: { contains: search, mode: 'insensitive' } } },
            ] }),
        }
        const limit = 10
        const [orders, total] = await prisma.$transaction([
            prisma.order.findMany({
                where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                take: limit, skip: (page - 1) * limit,
                select: {
                    orderNumber: true, createdAt: true, total: true, currency: true,
                    status: true, paymentStatus: true, shippingAddress: { select: { fullName: true } },
                },
            }),
            prisma.order.count({ where }),
        ])
        return NextResponse.json({ orders, total, pages: Math.ceil(total / limit) },
            { headers: { 'Cache-Control': 'private, no-store' } })
    } catch {
        return NextResponse.json({ error: 'server' }, { status: 500 })
    }
}
