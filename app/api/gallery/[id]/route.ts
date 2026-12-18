import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { v2 as cloudinary } from 'cloudinary'

export const runtime = 'nodejs'

const cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
const uploadEnv = process.env.IMAGE_UPLOAD_ENV

cloudinary.config({
    cloud_name: cloudName,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
})

async function authorizeAdmin() {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
        return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }
    const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { role: true, status: true },
    })
    if (!user || user.status !== 'ACTIVE' || !['ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
        return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }
    return null
}

// Only a canonical, versioned delivery URL produced by our new gallery upload
// route is eligible. Old images, external URLs and other environments are retained.
function getManagedGalleryAsset(rawUrl: string) {
    if (!cloudName || (uploadEnv !== 'qa' && uploadEnv !== 'production')) return null
    try {
        const url = new URL(rawUrl)
        if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com' ||
            url.port || url.username || url.password || url.search || url.hash) return null
        const parts = url.pathname.split('/')
        if (parts.length !== 9 ||
            parts[1] !== cloudName || parts[2] !== 'image' || parts[3] !== 'upload' ||
            !/^v\d+$/.test(parts[4]) ||
            parts[5] !== 'lourdes-garden' || parts[6] !== uploadEnv || parts[7] !== 'gallery') return null
        const match = /^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.webp$/.exec(parts[8])
        if (!match) return null
        return { uuid: match[1], publicId: 'lourdes-garden/' + uploadEnv + '/gallery/' + match[1] }
    } catch {
        return null
    }
}

// The UUID check also catches transformed image URLs and rich-text references.
// The query is parameterized and returns a boolean, not any user data.
async function hasOtherReferences(uuid: string): Promise<boolean> {
    const rows = await prisma.$queryRaw<{ referenced: boolean }[]>`SELECT EXISTS (
        SELECT 1 FROM "GalleryImage" t WHERE strpos(to_jsonb(t)::text, ${uuid}) > 0
        UNION ALL SELECT 1 FROM "Product" t WHERE strpos(to_jsonb(t)::text, ${uuid}) > 0
        UNION ALL SELECT 1 FROM "ProductImage" t WHERE strpos(to_jsonb(t)::text, ${uuid}) > 0
        UNION ALL SELECT 1 FROM "Category" t WHERE strpos(to_jsonb(t)::text, ${uuid}) > 0
        UNION ALL SELECT 1 FROM "Document" t WHERE strpos(to_jsonb(t)::text, ${uuid}) > 0
        UNION ALL SELECT 1 FROM "Review" t WHERE strpos(to_jsonb(t)::text, ${uuid}) > 0
        UNION ALL SELECT 1 FROM "User" t WHERE strpos(coalesce(t.image, ''), ${uuid}) > 0
    ) AS referenced`
    return rows.length !== 1 || rows[0].referenced !== false
}

// Update gallery image metadata (does not change the stored URL).
export async function PATCH(req: Request, props: { params: Promise<{ id: string }> }) {
    try {
        const denied = await authorizeAdmin()
        if (denied) return denied

        const { id } = await props.params
        const body = await req.json()
        const { alt, category, order } = body ?? {}
        if (alt !== undefined && (typeof alt !== 'string' || !alt.trim() || alt.length > 500)) {
            return NextResponse.json({ error: 'Invalid image title' }, { status: 400 })
        }
        if (category !== undefined && !['farm', 'harvest', 'products', 'nature'].includes(category)) {
            return NextResponse.json({ error: 'Invalid image category' }, { status: 400 })
        }
        if (order !== undefined && (!Number.isInteger(order) || order < 0 || order > 2147483647)) {
            return NextResponse.json({ error: 'Invalid image order' }, { status: 400 })
        }
        const image = await prisma.galleryImage.update({
            where: { id },
            data: {
                ...(alt !== undefined && { alt: alt.trim() }),
                ...(category !== undefined && { category }),
                ...(order !== undefined && { order }),
            },
        })
        return NextResponse.json({ image })
    } catch (error) {
        console.error('[GALLERY_PATCH]', error instanceof Error ? error.name : 'Unknown')
        return NextResponse.json({ error: 'Failed to update gallery image' }, { status: 500 })
    }
}

// Remove the gallery record first. Never remove a remote asset if the record
// deletion fails. Cleanup is best-effort and is reported separately.
export async function DELETE(_req: Request, props: { params: Promise<{ id: string }> }) {
    try {
        const denied = await authorizeAdmin()
        if (denied) return denied

        const { id } = await props.params
        const image = await prisma.galleryImage.findUnique({
            where: { id },
            select: { id: true, url: true },
        })
        if (!image) return NextResponse.json({ error: 'Image not found' }, { status: 404 })

        const asset = getManagedGalleryAsset(image.url)
        const removed = await prisma.galleryImage.deleteMany({ where: { id, url: image.url } })
        if (removed.count !== 1) {
            return NextResponse.json({ error: 'Image not found or changed' }, { status: 404 })
        }

        if (!asset) return NextResponse.json({ success: true, storageStatus: 'retained_legacy' })

        try {
            // Fail closed on missing configuration or a failed reference check.
            if (hasCloudinaryCredentials() === false) throw new Error('Cloudinary configuration missing')
            if (await hasOtherReferences(asset.uuid)) {
                return NextResponse.json({ success: true, storageStatus: 'retained_shared' })
            }
            const result = await cloudinary.uploader.destroy(asset.publicId, {
                resource_type: 'image',
                type: 'upload',
                invalidate: true,
            })
            if (result.result === 'ok' || result.result === 'not found') {
                return NextResponse.json({
                    success: true,
                    storageStatus: result.result === 'ok' ? 'deleted' : 'already_missing',
                })
            }
            throw new Error('Unexpected Cloudinary deletion result')
        } catch (error) {
            // Keep the public ID for manual recovery; do not log credentials.
            console.error('[GALLERY_STORAGE_CLEANUP_FAILED]', asset.publicId, error instanceof Error ? error.name : 'Unknown')
            return NextResponse.json({ success: true, storageStatus: 'cleanup_failed' })
        }
    } catch (error) {
        console.error('[GALLERY_DELETE]', error instanceof Error ? error.name : 'Unknown')
        return NextResponse.json({ error: 'Failed to remove gallery image' }, { status: 500 })
    }
}

function hasCloudinaryCredentials() {
    const config = cloudinary.config()
    return Boolean(config.cloud_name && config.api_key && config.api_secret)
}
