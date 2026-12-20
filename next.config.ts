/**
 * @file next.config.ts
 * @description Lourdes Garden Enterprise
 * Next.js 16 Production Configuration
 *
 * Features:
 * - React Compiler
 * - Turbopack
 * - Image Optimization
 * - Cloudinary Image Delivery
 * - Security Headers
 * - Admin and API Cache Protection
 */

import type { NextConfig } from 'next'

const nextConfig: NextConfig = {

    // React Compiler
    reactCompiler: true,

    // Turbopack Configuration
    turbopack: {
        resolveExtensions: [
            '.tsx',
            '.ts',
            '.jsx',
            '.js',
            '.json',
            '.css',
        ],
    },

    // Image Optimization
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'res.cloudinary.com',
                pathname: '/dk4m7igwv/**',
            },
            {
                protocol: 'https',
                hostname: 'lh3.googleusercontent.com',
            },
        ],

        formats: [
            'image/avif',
            'image/webp',
        ],
    },

    // Security Headers
    async headers() {
        return [
            {
                source: '/:path*',

                headers: [
                    // Prevent MIME sniffing
                    {
                        key: 'X-Content-Type-Options',
                        value: 'nosniff',
                    },

                    // Prevent iframe embedding
                    {
                        key: 'X-Frame-Options',
                        value: 'DENY',
                    },

                    // HTTPS enforcement
                    {
                        key: 'Strict-Transport-Security',
                        value:
                            'max-age=31536000; includeSubDomains; preload',
                    },

                    // Referrer Policy
                    {
                        key: 'Referrer-Policy',
                        value:
                            'strict-origin-when-cross-origin',
                    },

                    // Browser Permission Restrictions
                    {
                        key: 'Permissions-Policy',
                        value:
                            'camera=(), microphone=(), geolocation=(), browsing-topics=()',
                    },

                    // Content Security Policy
                    {
                        key: 'Content-Security-Policy',

                        value: [
                            "default-src 'self'",

                            "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.clarity.ms https://checkout.razorpay.com https://js.stripe.com",

                            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",

                            "font-src 'self' https://fonts.gstatic.com",

                            "img-src 'self' data: blob: https://res.cloudinary.com https://lh3.googleusercontent.com https://www.googletagmanager.com https://*.gstatic.com https://*.googleapis.com",

                            "connect-src 'self' https://*.neon.tech https://www.google-analytics.com https://region1.clarity.ms https://api.razorpay.com https://api.stripe.com https://*.googleapis.com",

                            "frame-src 'self' https://checkout.razorpay.com https://js.stripe.com https://*.google.com",

                            "object-src 'none'",

                            "base-uri 'self'",

                            "form-action 'self'",

                            "upgrade-insecure-requests",

                        ].join('; '),
                    },
                ],
            },

            // API Routes — Cache Protection
            {
                source: '/api/:path*',

                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'no-store, max-age=0',
                    },
                    {
                        key: 'Pragma',
                        value: 'no-cache',
                    },
                ],
            },

            // Admin Routes — Cache and Search Protection
            {
                source: '/admin/:path*',

                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'no-store, max-age=0',
                    },
                    {
                        key: 'X-Robots-Tag',
                        value: 'noindex, nofollow',
                    },
                ],
            },
        ]
    },
}

export default nextConfig
