import { z } from 'zod'
import { ProductStatus, ProductType } from '@prisma/client'
import sanitize from 'sanitize-html'

export function cleanHtml(html: string) {
    return sanitize(html, {
        allowedTags: ['p','br','strong','em','u','s','ul','ol','li','a','blockquote','pre','code','hr','h1','h2','h3','h4','h5','h6'],
        allowedAttributes: { a: ['href'], ol: ['start'] },
        allowedSchemes: ['https','http'],
        allowProtocolRelative: false,
        transformTags: {
            a: (_, attrs): sanitize.Tag => ({ tagName: 'a', attribs: /^https?:\/\//i.test(attrs.href || '') ? { href: attrs.href } : {} }),
        },
    })
}

const required = z.string().trim().min(1).max(500)
const optional = z.string().trim().max(5000).nullish()
const html = z.string().max(100000).transform(cleanHtml)
const decimal = (pattern: RegExp) => z.union([z.string(), z.number()]).pipe(
    z.coerce.string<string | number>().regex(pattern).transform(Number)
)
const price = decimal(/^\d{1,8}(\.\d{1,2})?$/)
const stock = decimal(/^\d{1,10}$/).pipe(z.number().max(2147483647))
const optionalStock = z.preprocess(value => value === '' ? undefined : value, stock.optional())
const nullable = <T extends z.ZodType>(schema: T) =>
    z.preprocess(value => value === '' ? null : value, schema.nullish())

export const productInput = z.object({
    name: required, nameTa: optional, sku: required, categoryId: required,
    slug: z.string().max(200).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).optional(),
    type: z.enum(ProductType), status: z.enum(ProductStatus),
    shortDescEn: optional, shortDescTa: optional,
    descriptionEn: html.optional(), descriptionTa: html.nullish(), descriptionHi: html.nullish(),
    storyEn: html.nullish(), storyTa: html.nullish(),
    primaryImage: nullable(z.string().max(2048).regex(/^(https:\/\/[^\s]+|\/(?![\/\\])[^\s]*)$/)),
    basePrice: price.pipe(z.number().positive()), retailPrice: price.pipe(z.number().positive()),
    wholesalePrice: nullable(price), exportPrice: nullable(price),
    unit: required, weight: nullable(decimal(/^\d{1,7}(\.\d{1,3})?$/)),
    currentStock: stock, lowStockAlert: optionalStock,
    reorderPoint: optionalStock,
    warehouse: required.optional(), location: optional, inventoryId: required.optional(),
    originalStock: stock.optional(),
    isFeatured: z.boolean().optional(), isOrganic: z.boolean().optional(),
    isExportGrade: z.boolean().optional(), isBestSeller: z.boolean().optional(),
    isNewArrival: z.boolean().optional(),
    metaTitle: optional, metaDescription: optional, keywords: z.array(required).max(100).optional(),
})

export function slugBase(name: string, sku: string) {
    const normalize = (value: string) => value.normalize('NFKD').toLowerCase()
        .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 160).replace(/^-|-$/g, '')
    return normalize(name) || normalize(sku) || 'product'
}

export function availableStock(current: number, reserved: number) {
    if (current < reserved) return null
    return current - reserved
}
