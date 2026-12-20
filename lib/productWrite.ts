import { mediaWritesEnabled } from '@/lib/mediaPolicy'
import { Prisma } from '@prisma/client'
import { adminAccess } from './auth/adminAccess'
import { prisma } from './prisma'
import { availableStock, productInput, slugBase } from './productInput'

export const fail = (error: string, status: number) => Response.json({ error }, { status })

export function writeError(error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') return fail(String(error.meta?.target).includes('sku') ? 'sku' : 'slug', 409)
        if (error.code === 'P2025') return fail('missing', 404)
        if (error.code === 'P2003') return fail('reference', 409)
        if (error.code === 'P2034') return fail('stale', 409)
    }
    return fail('server', 500)
}

export async function saveProduct(req: Request, id?: string) {
    try {
        const access = await adminAccess()
        if (access !== 200) return fail('access', access)
        const body = await req.json().catch(() => null)
        if (!mediaWritesEnabled && body && Object.hasOwn(body, 'primaryImage')) return fail('media', 403)
        if (!id && body?.slug === '') delete body.slug
        if (!id) {
            const parsed = productInput.omit({ inventoryId: true, originalStock: true }).safeParse(body)
            if (!parsed.success) return fail('invalid', 400)
            const { currentStock, lowStockAlert, reorderPoint, warehouse, location, ...fields } = parsed.data
            const stockFields = { lowStockAlert, reorderPoint, warehouse, location }
            const base = slugBase(fields.name, fields.sku)
            for (let attempt = 0; attempt < 4; attempt++) {
                const slug = fields.slug ?? (attempt ? base + '-' + crypto.randomUUID().slice(0, 8) : base)
                try {
                    const product = await prisma.product.create({
                        data: {
                            ...fields, slug, descriptionEn: fields.descriptionEn ?? '',
                            keywords: fields.keywords ?? [],
                            inventory: { create: { ...stockFields, currentStock, availableStock: currentStock } },
                        },
                    })
                    return Response.json(product, { status: 201 })
                } catch (error) {
                    if (fields.slug || !(error instanceof Prisma.PrismaClientKnownRequestError)
                        || error.code !== 'P2002' || !String(error.meta?.target).includes('slug')) throw error
                }
            }
            return fail('slug', 409)
        }

        const parsed = productInput.partial().safeParse(body)
        if (!parsed.success || !Object.keys(parsed.data).length) return fail('invalid', 400)
        const { currentStock, lowStockAlert, reorderPoint, warehouse, location, inventoryId, originalStock, ...fields } = parsed.data
        const stockFields = { lowStockAlert, reorderPoint, warehouse, location }
        return await prisma.$transaction(async tx => {
            if (currentStock !== undefined || Object.values(stockFields).some(v => v !== undefined)) {
                const rows = await tx.inventory.findMany({ where: { productId: id } })
                const row = inventoryId ? rows.find(r => r.id === inventoryId) : rows.length === 1 ? rows[0] : undefined
                if ((!row && (inventoryId || rows.length)) || (originalStock !== undefined && originalStock !== row?.currentStock))
                    return fail('stale', 409)
                const count = currentStock ?? row?.currentStock ?? 0
                const available = availableStock(count, row?.reservedStock ?? 0)
                if (available === null) return fail('reserved', 409)
                const data = { ...stockFields, currentStock: count, availableStock: available }
                if (row) await tx.inventory.update({ where: { id: row.id }, data })
                else await tx.inventory.create({ data: { ...data, productId: id } })
            }
            return Response.json(await tx.product.update({ where: { id }, data: fields }))
        }, { isolationLevel: 'Serializable' })
    } catch (error) {
        return writeError(error)
    }
}
