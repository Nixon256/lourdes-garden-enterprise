import { prisma } from '@/lib/prisma'

// The asset ID check also catches transformed image URLs and rich-text references.
// The query is parameterized and returns a boolean, not any user data.
export async function hasOtherReferences(assetId: string): Promise<boolean> {
    const rows = await prisma.$queryRaw<{ referenced: boolean }[]>`SELECT EXISTS (
        SELECT 1 FROM "GalleryImage" t WHERE strpos(to_jsonb(t)::text, ${assetId}) > 0
        UNION ALL SELECT 1 FROM "Product" t WHERE strpos(to_jsonb(t)::text, ${assetId}) > 0
        UNION ALL SELECT 1 FROM "ProductImage" t WHERE strpos(to_jsonb(t)::text, ${assetId}) > 0
        UNION ALL SELECT 1 FROM "Category" t WHERE strpos(to_jsonb(t)::text, ${assetId}) > 0
        UNION ALL SELECT 1 FROM "Document" t WHERE strpos(to_jsonb(t)::text, ${assetId}) > 0
        UNION ALL SELECT 1 FROM "Review" t WHERE strpos(to_jsonb(t)::text, ${assetId}) > 0
        UNION ALL SELECT 1 FROM "User" t WHERE strpos(coalesce(t.image, ''), ${assetId}) > 0
    ) AS referenced`
    return rows.length !== 1 || rows[0].referenced !== false
}
