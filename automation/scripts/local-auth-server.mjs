// For Playwright against a local production build only. Keep secrets in this process.
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'

if (process.env.DATABASE_URL || ['.env','.env.local','.env.production','.env.production.local'].some(file=>existsSync(file))) {
    throw new Error('Local auth tests require a workspace without application database or environment configuration.')
}
process.env.NEXTAUTH_SECRET = randomBytes(48).toString('base64url')
process.env.NEXTAUTH_URL = 'http://localhost:3000'
process.env.NEXTAUTH_URL_INTERNAL = process.env.NEXTAUTH_URL
process.argv = [process.execPath,'next','start','-H','127.0.0.1','-p','3000']
createRequire(import.meta.url)('next/dist/bin/next')
