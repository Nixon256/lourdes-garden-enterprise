/**
 * @file middleware.ts
 * @description Next.js 16 Middleware
 *
 * Lourdes Garden Enterprise
 *
 * Security architecture:
 * Layer 1: Middleware cookie-presence checks
 * Layer 2: NextAuth server-side authentication
 * Layer 3: Database role and account status verification
 */

import { NextRequest, NextResponse } from 'next/server'

// Route Rules
const ADMIN_ROUTES = ['/admin']
const AUTH_ROUTES = ['/customer']

// Apply Security Headers
function applySecurityHeaders(
    response: NextResponse
): NextResponse {

    response.headers.set(
        'X-Content-Type-Options',
        'nosniff'
    )

    response.headers.set(
        'X-Frame-Options',
        'DENY'
    )

    response.headers.set(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains; preload'
    )

    response.headers.set(
        'Content-Security-Policy',
        [
            "default-src 'self'",
            "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.clarity.ms https://checkout.razorpay.com https://js.stripe.com",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com",
            "img-src 'self' data: blob: https://res.cloudinary.com https://lh3.googleusercontent.com https://www.googletagmanager.com https://*.gstatic.com https://*.googleapis.com",
            "connect-src 'self' https://ep-damp-pine-ade7ohzh-pooler.c-2.us-east-1.aws.neon.tech https://www.google-analytics.com https://region1.clarity.ms https://*.googleapis.com",
            "frame-src 'self' https://checkout.razorpay.com https://js.stripe.com https://*.google.com",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "upgrade-insecure-requests",
        ].join('; ')
    )

    response.headers.set(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=(), browsing-topics=()'
    )

    response.headers.set(
        'Referrer-Policy',
        'strict-origin-when-cross-origin'
    )

    return response
}

// Check NextAuth session cookie presence
function hasSessionCookie(req: NextRequest): boolean {
    return !!(
        req.cookies.get('next-auth.session-token')?.value ||
        req.cookies.get('__Secure-next-auth.session-token')?.value
    )
}

// Middleware Handler
export default async function proxy(
    req: NextRequest
): Promise<NextResponse> {

    const { pathname } = req.nextUrl
    const hasSession = hasSessionCookie(req)

    // 1. Public registration is disabled
    if (pathname === '/register') {
        return applySecurityHeaders(
            NextResponse.redirect(
                new URL('/login', req.url)
            )
        )
    }

    // 2. Identify protected Admin routes
    const isAdminRoute = ADMIN_ROUTES.some(
        (route) =>
            pathname === route ||
            pathname.startsWith(`${route}/`)
    )

    // 3. Identify protected Customer routes
    const isCustomerRoute = AUTH_ROUTES.some(
        (route) =>
            pathname === route ||
            pathname.startsWith(`${route}/`)
    )

    // 4. Redirect unauthenticated requests
    if (
        (isAdminRoute || isCustomerRoute) &&
        !hasSession
    ) {
        return applySecurityHeaders(
            NextResponse.redirect(
                new URL('/login', req.url)
            )
        )
    }

    // 5. Continue to server-side authentication.
    // Cookie presence alone does not grant admin access.
    // The admin layout verifies the session, current
    // database role and active account status.
    return applySecurityHeaders(
        NextResponse.next()
    )
}