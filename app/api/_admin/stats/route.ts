import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { adminAccess } from '@/lib/auth/adminAccess'

export async function GET() {
    try {
        const access = await adminAccess()
        if (access !== 200) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: access })
        }

        const [productCount, galleryCount, latestProduct] = await Promise.all([
            prisma.product.count(),
            prisma.galleryImage.count(),
            prisma.product.findFirst({
                orderBy: { updatedAt: 'desc' },
                select: { name: true, updatedAt: true }
            })
        ])

        return NextResponse.json({
            totalProducts: productCount,
            totalGallery: galleryCount,
            latestProduct: latestProduct?.name || 'None',
            lastUpdated: latestProduct?.updatedAt
        })
    } catch {
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
}
