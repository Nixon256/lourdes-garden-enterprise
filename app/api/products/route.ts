import { ProductStatus, type Prisma } from '@prisma/client'
import { adminAccess } from '@/lib/auth/adminAccess'
import { prisma } from '@/lib/prisma'
import { cleanHtml } from '@/lib/productInput'
import { fail, saveProduct } from '@/lib/productWrite'

export async function GET(req: Request) {
    try {
        const query = new URL(req.url).searchParams
        const page = Number(query.get('page') ?? 1)
        const limit = Number(query.get('limit') ?? 10)
        const status = query.get('status') as ProductStatus | null
        const search = query.get('search')?.trim()
        if (!Number.isInteger(page) || page < 1 || page > 1000000 || !Number.isInteger(limit)
            || limit < 1 || limit > 100 || (status && !Object.values(ProductStatus).includes(status)))
            return fail('invalid', 400)

        const admin = await adminAccess() === 200
        if (!admin && status && status !== 'ACTIVE') return fail('access', 403)
        const where: Prisma.ProductWhereInput = {
            categoryId: query.get('categoryId') || undefined,
            status: admin ? status || undefined : 'ACTIVE',
            isFeatured: query.get('isFeatured') === 'true' || undefined,
            ...(search && { OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { nameTa: { contains: search, mode: 'insensitive' } },
                { sku: { contains: search, mode: 'insensitive' } },
            ] }),
        }
        const [products, total] = await Promise.all([
            prisma.product.findMany({
                where, skip: (page - 1) * limit, take: limit,
                include: { category: true, inventory: { select: { currentStock: true } } },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            }),
            prisma.product.count({ where }),
        ])
        return Response.json({
            products: products.map(product => ({
                ...product,
                ...(!admin && { wholesalePrice: undefined, exportPrice: undefined, totalRevenue: undefined, totalSold: undefined }),
                descriptionEn: cleanHtml(product.descriptionEn),
                descriptionTa: product.descriptionTa && cleanHtml(product.descriptionTa),
                storyEn: product.storyEn && cleanHtml(product.storyEn),
                storyTa: product.storyTa && cleanHtml(product.storyTa),
            })),
            pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
        }, { headers: { 'Cache-Control': 'private, no-store' } })
    } catch {
        return fail('server', 500)
    }
}

export async function POST(req: Request) {
    return saveProduct(req)
}
