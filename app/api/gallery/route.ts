import { mediaWritesEnabled } from '@/lib/mediaPolicy'
import { NextResponse } from 'next/server'
import { adminAccess } from '@/lib/auth/adminAccess'
import { prisma } from '@/lib/prisma'

// GET /api/gallery — public, returns all gallery images ordered by order asc
export async function GET() {
    try {
        const images = await prisma.galleryImage.findMany({
            orderBy: [{ order: 'asc' }, { uploadedAt: 'desc' }],
        })
        return NextResponse.json({ images })
    } catch {
        return NextResponse.json({ error: 'Failed to fetch gallery images' }, { status: 500 })
    }
}

// POST /api/gallery — admin only, add a new gallery image
export async function POST(req: Request) {
    try {
        const access = await adminAccess()
        if (access !== 200) return NextResponse.json({ error: 'Unauthorized' }, { status: access })
        if (!mediaWritesEnabled) return NextResponse.json({ error: 'Media is read-only' }, { status: 403 })

        const body = await req.json()
        const { url, alt, category, order } = body

        if (!url) {
            return NextResponse.json({ error: 'Image URL is required' }, { status: 400 })
        }

        // Count existing images to set order
        const count = await prisma.galleryImage.count()

        const image = await prisma.galleryImage.create({
            data: {
                url,
                alt: alt || 'Gallery Image',
                category: category || 'farm',
                order: order ?? count,
            },
        })

        return NextResponse.json({ image }, { status: 201 })
    } catch {
        return NextResponse.json({ error: 'Failed to create gallery image' }, { status: 500 })
    }
}
