import { NextResponse } from 'next/server'

export async function POST() {
    return NextResponse.json(
        {
            success: false,
            error: 'Public registration is disabled. Please contact the administrator.',
        },
        { status: 403 }
    )
}
