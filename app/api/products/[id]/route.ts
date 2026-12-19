import { adminAccess } from '@/lib/auth/adminAccess'
import { prisma } from '@/lib/prisma'
import { fail, saveProduct, writeError } from '@/lib/productWrite'

type Context = { params: Promise<{ id: string }> }

export async function GET(req: Request, { params }: Context) {
    try {
        const access = await adminAccess()
        if (access !== 200) return fail('access', access)
        const product = await prisma.product.findUnique({
            where: { id: (await params).id },
            include: { category: true, inventory: { orderBy: { id: 'asc' } } },
        })
        return product ? Response.json({ product }, { headers: { 'Cache-Control': 'private, no-store' } }) : fail('missing', 404)
    } catch {
        return fail('server', 500)
    }
}

export async function PATCH(req: Request, { params }: Context) {
    return saveProduct(req, (await params).id)
}

export const PUT = PATCH

export async function DELETE(req: Request, { params }: Context) {
    try {
        const access = await adminAccess()
        if (access !== 200) return fail('access', access)
        const { count } = await prisma.product.deleteMany({
            where: {
                id: (await params).id, orderItems: { none: {} }, cartItems: { none: {} },
                inventory: { none: { reservedStock: { gt: 0 } } },
            },
        })
        return count ? Response.json({ success: true }) : fail('reference', 409)
    } catch (error) {
        return writeError(error)
    }
}
