import type { ReactNode } from 'react'
import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({
    children,
}: {
    children: ReactNode
}) {
    const session = await getServerSession(authOptions)

    if (!session?.user?.id) {
        redirect('/login')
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
        redirect('/')
    }

    return <>{children}</>
}