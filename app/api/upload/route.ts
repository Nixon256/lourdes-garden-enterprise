import { mediaWritesEnabled } from '@/lib/mediaPolicy'
import { hasOtherReferences } from '@/lib/assetReferences'
import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { v2 as cloudinary } from 'cloudinary'
import sharp from 'sharp'
import { randomUUID } from 'node:crypto'

export const runtime = 'nodejs'

// Maximum file size: 5 MB
const MAX_FILE_SIZE = 5 * 1024 * 1024

// Separate QA and Production storage
const UPLOAD_ENV = process.env.IMAGE_UPLOAD_ENV

const UPLOAD_FOLDER =
    UPLOAD_ENV === 'qa' || UPLOAD_ENV === 'production'
        ? `lourdes-garden/${UPLOAD_ENV}`
        : null

// Supported image formats
const ALLOWED_TYPES: Record<string, string> = {
    'image/jpeg': 'jpeg',
    'image/png': 'png',
    'image/webp': 'webp',
}

// Cloudinary configuration
cloudinary.config({
    cloud_name:
        process.env.CLOUDINARY_CLOUD_NAME ||
        process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,

    api_key: process.env.CLOUDINARY_API_KEY,

    api_secret: process.env.CLOUDINARY_API_SECRET,

    secure: true,
})

// Verify authentication and current database role
async function authorizeAdmin() {
    const session = await getServerSession(authOptions)

    if (!session?.user?.id) {
        return NextResponse.json(
            { error: 'Authentication required' },
            { status: 401 }
        )
    }

    const user = await prisma.user.findUnique({
        where: {
            id: session.user.id,
        },
        select: {
            role: true,
            status: true,
        },
    })

    if (
        !user ||
        user.status !== 'ACTIVE' ||
        !['ADMIN', 'SUPER_ADMIN'].includes(user.role)
    ) {
        return NextResponse.json(
            { error: 'Access denied' },
            { status: 403 }
        )
    }

    return null
}

// Verify Cloudinary configuration
function isCloudinaryConfigured() {
    const config = cloudinary.config()

    return Boolean(
        config.cloud_name &&
        config.api_key &&
        config.api_secret
    )
}

// POST: Secure image upload
export async function POST(req: Request) {
    try {
        const accessError = await authorizeAdmin()

        if (accessError) {
            return accessError
        }
        if (!mediaWritesEnabled) return NextResponse.json({ error: 'Media is read-only' }, { status: 403 })

        // Reject oversized requests
        const contentLength = Number(
            req.headers.get('content-length') || 0
        )

        if (contentLength > MAX_FILE_SIZE + 65536) {
            return NextResponse.json(
                { error: 'Image must not exceed 5 MB' },
                { status: 413 }
            )
        }

        // Read uploaded file
        const formData = await req.formData()
        const file = formData.get('file')
        const purpose = formData.get('purpose')

        if (purpose !== null && purpose !== 'gallery' && purpose !== 'product') {
            return NextResponse.json({ error: 'Invalid upload purpose' }, { status: 400 })
        }

        if (!(file instanceof File) || file.size === 0) {
            return NextResponse.json(
                { error: 'No valid image provided' },
                { status: 400 }
            )
        }

        // Validate file size
        if (file.size > MAX_FILE_SIZE) {
            return NextResponse.json(
                { error: 'Image must not exceed 5 MB' },
                { status: 413 }
            )
        }

        // Validate declared file type
        const expectedFormat = ALLOWED_TYPES[file.type]

        if (!expectedFormat) {
            return NextResponse.json(
                {
                    error: 'Only JPG, PNG and WebP images are allowed',
                },
                { status: 415 }
            )
        }

        // Verify environment and Cloudinary credentials
        if (!UPLOAD_FOLDER || !isCloudinaryConfigured()) {
            console.error(
                'Image storage configuration is missing or invalid'
            )

            return NextResponse.json(
                {
                    error: 'Image storage is not configured',
                },
                { status: 503 }
            )
        }

        const buffer = Buffer.from(
            await file.arrayBuffer()
        )

        let processedImage: Buffer

        // Validate actual image content and optimize
        try {
            const image = sharp(buffer, {
                limitInputPixels: 40000000,
                failOn: 'warning',
            })

            const metadata = await image.metadata()

            if (
                metadata.format !== expectedFormat ||
                (metadata.pages || 1) > 1
            ) {
                return NextResponse.json(
                    {
                        error: 'Unsupported image content',
                    },
                    { status: 415 }
                )
            }

            processedImage = await image
                .rotate()
                .resize({
                    width: 1000,
                    height: 1000,
                    fit: 'inside',
                    withoutEnlargement: true,
                })
                .webp({
                    quality: 85,
                })
                .toBuffer()

        } catch {
            return NextResponse.json(
                {
                    error: 'Invalid or corrupted image',
                },
                { status: 400 }
            )
        }

        const base64Image =
            `data:image/webp;base64,${processedImage.toString('base64')}`

        // Upload validated image to Cloudinary
        // Supports Cloudinary Dynamic Folder mode
        const result = await cloudinary.uploader.upload(
            base64Image,
            {
                asset_folder: UPLOAD_FOLDER,
                // Dedicated gallery public IDs distinguish newly uploaded gallery assets.
                // Assets stay in the existing environment folder and use its existing permissions.
                ...(purpose === 'gallery'
                    ? { public_id: `${UPLOAD_FOLDER}/gallery/${randomUUID()}` }
                    : { public_id_prefix: UPLOAD_FOLDER }),
                resource_type: 'image',
                unique_filename: true,
                overwrite: false,
            }
        )

        console.log(
            `Image uploaded successfully to ${UPLOAD_ENV}`
        )

        return NextResponse.json({
            success: true,
            url: result.secure_url,
            publicId: result.public_id,
        })

    } catch (error) {
        console.error(
            'Image upload failed:',
            error instanceof Error
                ? error.name
                : 'Unknown error'
        )

        return NextResponse.json(
            { error: 'Image upload failed' },
            { status: 500 }
        )
    }
}

// DELETE: Secure Cloudinary image deletion
export async function DELETE(req: Request) {
    try {
        const accessError = await authorizeAdmin()

        if (accessError) {
            return accessError
        }
        if (!mediaWritesEnabled) return NextResponse.json({ error: 'Media is read-only' }, { status: 403 })

        // Verify environment configuration
        if (!UPLOAD_FOLDER || !isCloudinaryConfigured()) {
            return NextResponse.json(
                {
                    error: 'Image storage is not configured',
                },
                { status: 503 }
            )
        }

        const { searchParams } = new URL(req.url)
        const publicId = searchParams.get('publicId')

        // Restrict deletion to the current environment
        const prefix = `${UPLOAD_FOLDER}/`

        if (
            !publicId ||
            !publicId.startsWith(prefix) ||
            !/^[a-zA-Z0-9_-]+$/.test(
                publicId.slice(prefix.length)
            )
        ) {
            return NextResponse.json(
                { error: 'Invalid image public ID' },
                { status: 400 }
            )
        }

        if (await hasOtherReferences(publicId.slice(prefix.length))) {
            return NextResponse.json({ error: 'Image is still in use' }, { status: 409 })
        }

        // Delete image from Cloudinary
        const result = await cloudinary.uploader.destroy(
            publicId,
            {
                resource_type: 'image',
                invalidate: true,
            }
        )

        if (result.result === 'not found') {
            return NextResponse.json(
                { error: 'Image not found' },
                { status: 404 }
            )
        }

        if (result.result !== 'ok') {
            return NextResponse.json(
                { error: 'Image deletion failed' },
                { status: 502 }
            )
        }

        console.log(
            `Image deleted successfully from ${UPLOAD_ENV}`
        )

        return NextResponse.json({
            success: true,
            message: 'Image deleted successfully',
        })

    } catch (error) {
        console.error(
            'Image deletion failed:',
            error instanceof Error
                ? error.name
                : 'Unknown error'
        )

        return NextResponse.json(
            { error: 'Image deletion failed' },
            { status: 500 }
        )
    }
}
