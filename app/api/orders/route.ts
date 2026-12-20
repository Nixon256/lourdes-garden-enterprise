import { OrderStatus, Prisma } from '@prisma/client'
import { adminAccess } from '@/lib/auth/adminAccess'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export function POST() {
    return NextResponse.json({ error: 'Online ordering is unavailable. Please contact us.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } })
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
