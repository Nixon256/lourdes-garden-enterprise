
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

// Rate limiting
const rateLimitMap = new Map<
    string,
    { count: number; lastReset: number }
>()

const RATE_LIMIT_MAX = 100
const RATE_LIMIT_WINDOW = 60 * 60 * 1000

function isRateLimited(ip: string): boolean {
    const now = Date.now()
    const record = rateLimitMap.get(ip)

    if (!record || now - record.lastReset > RATE_LIMIT_WINDOW) {
        rateLimitMap.set(ip, {
            count: 1,
            lastReset: now,
        })
        return false
    }

    if (record.count >= RATE_LIMIT_MAX) {
        return true
    }

    record.count++
    return false
}

// Sanitize input
function sanitize(input: string): string {
    return input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .trim()
}

// POST: Submit contact form
export async function POST(request: NextRequest) {
    try {
        const ip =
            request.headers.get('x-forwarded-for') ||
            request.headers.get('x-real-ip') ||
            'unknown'

        // Rate limiting
        if (isRateLimited(ip)) {
            return NextResponse.json(
                {
                    error: 'Too many submissions. Please try again later.',
                },
                { status: 429 }
            )
        }

        const body = await request.json()

        if (!body || typeof body !== 'object') {
            return NextResponse.json(
                { error: 'Invalid request body.' },
                { status: 400 }
            )
        }

        const { name, email, phone, subject, message } = body

        // Validate required fields
        if (
            typeof name !== 'string' ||
            typeof email !== 'string' ||
            typeof subject !== 'string' ||
            typeof message !== 'string' ||
            !name.trim() ||
            !email.trim() ||
            !subject.trim() ||
            !message.trim() ||
            (phone != null && typeof phone !== 'string')
        ) {
            return NextResponse.json(
                {
                    error: 'Name, email, subject, and message are required.',
                },
                { status: 400 }
            )
        }

        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

        if (!emailRegex.test(email.trim())) {
            return NextResponse.json(
                {
                    error: 'Please provide a valid email address.',
                },
                { status: 400 }
            )
        }

        // Length validation
        if (
            name.length > 100 ||
            email.length > 255 ||
            subject.length > 255 ||
            message.length > 5000 ||
            (phone && phone.length > 50)
        ) {
            return NextResponse.json(
                {
                    error: 'Input exceeds maximum length.',
                },
                { status: 400 }
            )
        }

        const sanitizedData = {
            name: sanitize(name),
            email: sanitize(email),
            phone: phone ? sanitize(phone) : null,
            subject: sanitize(subject),
            message: sanitize(message),
        }

        // Store contact submission in database
        const submission = await prisma.contactSubmission.create({
            data: {
                ...sanitizedData,
                ipAddress: ip,
            },
        })

        console.log('Contact submission saved:', submission.id)

        // Send email notification
        // A notification failure must not delete the saved enquiry
        try {
            await sendEmailNotification({
                ...sanitizedData,
                phone: sanitizedData.phone || undefined,
            })
        } catch (emailError) {
            console.error(
                'Email notification failed:',
                emailError instanceof Error
                    ? emailError.message
                    : 'Unknown notification error'
            )
        }

        return NextResponse.json(
            {
                success: true,
                message:
                    'Your enquiry has been received successfully! We will get back to you soon.',
                id: submission.id,
            },
            { status: 201 }
        )
    } catch (error) {
        console.error('Contact form error:', error)

        return NextResponse.json(
            {
                error: 'An unexpected error occurred. Please try again.',
            },
            { status: 500 }
        )
    }
}

// GET: Fetch contact submissions — administrators only
export async function GET() {
    try {
        const session = await getServerSession(authOptions)

        if (
            !session ||
            !session.user ||
            (
                session.user.role !== 'ADMIN' &&
                session.user.role !== 'SUPER_ADMIN'
            )
        ) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        const submissions = await prisma.contactSubmission.findMany({
            orderBy: {
                createdAt: 'desc',
            },
            take: 50,
        })

        return NextResponse.json({ submissions })
    } catch (error) {
        console.error('Error fetching submissions:', error)

        return NextResponse.json(
            {
                error: 'Failed to fetch submissions.',
            },
            { status: 500 }
        )
    }
}

// Email notification helper
async function sendEmailNotification(data: {
    name: string
    email: string
    phone?: string
    subject: string
    message: string
}) {
    const RESEND_API_KEY = process.env.RESEND_API_KEY

    // Contact form recipient
    const ADMIN_EMAIL = 'lourdesgarden.odc@gmail.com'

    // Verified Resend sender address
    const EMAIL_FROM =
        process.env.EMAIL_FROM?.trim() ||
        'noreply@send.lourdesgarden.com'

    if (
        !RESEND_API_KEY ||
        RESEND_API_KEY === 'your-resend-api-key'
    ) {
        console.warn(
            'Email notification skipped: Resend API key is not configured.'
        )
        return
    }

    console.log('Attempting to send email via Resend API...')
    console.log('Sender:', EMAIL_FROM)
    console.log('Recipient:', ADMIN_EMAIL)

    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${RESEND_API_KEY}`,
        },
        body: JSON.stringify({
            from: `Lourdes Garden <${EMAIL_FROM}>`,
            to: [ADMIN_EMAIL],
            subject: `New Contact: ${data.subject}`,
            html: `
                <div style="
                    font-family: Arial, sans-serif;
                    max-width: 600px;
                    margin: 0 auto;
                ">
                    <div style="
                        background: #16a34a;
                        color: white;
                        padding: 20px;
                        border-radius: 8px 8px 0 0;
                    ">
                        <h2 style="margin: 0;">
                            🌿 New Contact Form Submission
                        </h2>
                    </div>

                    <div style="
                        padding: 24px;
                        background: #f9fafb;
                        border: 1px solid #e5e7eb;
                        border-radius: 0 0 8px 8px;
                    ">
                        <p>
                            A new enquiry has been received
                            from the Lourdes Garden website.
                        </p>

                        <table style="
                            width: 100%;
                            border-collapse: collapse;
                        ">
                            <tr>
                                <td style="
                                    padding: 8px 0;
                                    font-weight: bold;
                                    width: 100px;
                                ">Name:</td>
                                <td>${data.name}</td>
                            </tr>

                            <tr>
                                <td style="
                                    padding: 8px 0;
                                    font-weight: bold;
                                ">Email:</td>
                                <td>
                                    <a href="mailto:${data.email}">
                                        ${data.email}
                                    </a>
                                </td>
                            </tr>

                            ${
                                data.phone
                                    ? `
                                <tr>
                                    <td style="
                                        padding: 8px 0;
                                        font-weight: bold;
                                    ">Phone:</td>
                                    <td>
                                        <a href="tel:${data.phone}">
                                            ${data.phone}
                                        </a>
                                    </td>
                                </tr>
                            `
                                    : ''
                            }

                            <tr>
                                <td style="
                                    padding: 8px 0;
                                    font-weight: bold;
                                ">Subject:</td>
                                <td>${data.subject}</td>
                            </tr>
                        </table>

                        <hr style="
                            margin: 16px 0;
                            border: none;
                            border-top: 1px solid #e5e7eb;
                        " />

                        <h3 style="color: #374151;">
                            Message:
                        </h3>

                        <p style="
                            color: #4b5563;
                            line-height: 1.6;
                            white-space: pre-wrap;
                            overflow-wrap: anywhere;
                        ">${data.message}</p>

                        <hr style="
                            margin: 24px 0;
                            border: none;
                            border-top: 1px solid #e5e7eb;
                        " />

                        <p style="
                            font-size: 12px;
                            color: #6b7280;
                        ">
                            This is an automated notification
                            from Lourdes Garden Enterprise.
                        </p>

                        <p style="font-size: 12px;">
                            <a href="https://www.lourdesgarden.com">
                                www.lourdesgarden.com
                            </a>
                        </p>
                    </div>
                </div>
            `,
        }),
    })

    const result = await res.json()

    if (!res.ok) {
        console.error(
            'Resend API Error:',
            res.status,
            result.name || 'unknown_error'
        )

        throw new Error(
            `Resend email delivery request failed: ${res.status}`
        )
    }

    console.log('Email accepted by Resend successfully.')
    console.log('Resend Email ID:', result.id)
}
