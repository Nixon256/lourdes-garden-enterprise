import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function adminAccess() {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) return 401
    const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { role: true, status: true },
    })
    return user?.status === 'ACTIVE' && ['ADMIN', 'SUPER_ADMIN'].includes(user.role) ? 200 : 403
}
