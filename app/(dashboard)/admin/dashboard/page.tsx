import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import AdminDashboardContent from '@/components/admin/AdminDashboardContent'

export const dynamic = 'force-dynamic'

export default async function AdminDashboardPage() {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) redirect('/login')

    // Verify the current database role; the parent admin layout also enforces access.
    const user = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { name: true, role: true, status: true },
    })
    if (!user || user.status !== 'ACTIVE' || !['ADMIN', 'SUPER_ADMIN'].includes(user.role)) {
        redirect('/')
    }

    const [productCount, galleryCount, customerCount, latestProduct] = await Promise.all([
        prisma.product.count(),
        prisma.galleryImage.count(),
        prisma.customer.count(),
        prisma.product.findFirst({
            orderBy: { updatedAt: 'desc' },
            select: { name: true, nameTa: true, updatedAt: true },
        }),
    ])

    return (
        <AdminDashboardContent
            adminName={user.name}
            productCount={productCount}
            galleryCount={galleryCount}
            customerCount={customerCount}
            latestProduct={latestProduct ? {
                name: latestProduct.name,
                nameTa: latestProduct.nameTa,
                updatedAt: latestProduct.updatedAt.toISOString(),
            } : null}
        />
    )
}
