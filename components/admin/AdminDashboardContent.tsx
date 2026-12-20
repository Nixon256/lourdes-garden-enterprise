'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { LayoutDashboard, ShoppingBag, Users, Package, TrendingUp, Plus, Images, Settings, Clock } from 'lucide-react'
import Header from '@/components/layout/Header'
import { useLanguageStore } from '@/lib/store/useLanguageStore'

type Props = {
    adminName: string
    productCount: number
    galleryCount: number
    customerCount: number
    latestProduct: { name: string; nameTa: string | null; updatedAt: string } | null
}

const COPY = {
    en: {
        welcome: 'Welcome back', subtitle: (p: number, g: number) => `${p} products and ${g} gallery photos in your database.`,
        products: 'Total Products', gallery: 'Gallery Images', customers: 'Customers', revenue: 'Revenue',
        last: 'Last updated product', noProducts: 'No products yet', synced: 'Stored in the database',
        registered: 'Registered customers', revenueUnavailable: 'Revenue reporting not configured',
        unavailable: '—', actions: 'Quick Actions',
        add: 'Add Product', addDesc: 'Create a new product',
        manage: 'Manage Products', manageDesc: 'View all products',
        galleryManager: 'Gallery Manager', galleryDesc: 'Upload and manage photos',
        orders: 'View Orders', ordersDesc: 'Manage orders',
        status: 'System Status', access: 'Admin access verified',
        accessDesc: 'Authenticated session and database queries succeeded.',
        gallerySync: 'Gallery database', gallerySyncDesc: (g: number) => `${g} image records available.`,
        stories: 'Rich Text Stories', storiesDesc: 'Format product descriptions in the product editor.',
        admin: 'Admin',
    },
    ta: {
        welcome: 'மீண்டும் வரவேற்கிறோம்', subtitle: (p: number, g: number) => `உங்கள் தரவுத்தளத்தில் ${p} தயாரிப்புகளும் ${g} புகைப்படங்களும் உள்ளன.`,
        products: 'மொத்த தயாரிப்புகள்', gallery: 'புகைப்படங்கள்', customers: 'வாடிக்கையாளர்கள்', revenue: 'வருவாய்',
        last: 'கடைசியாகப் புதுப்பித்த தயாரிப்பு', noProducts: 'தயாரிப்புகள் இல்லை', synced: 'தரவுத்தளத்தில் சேமிக்கப்பட்டவை',
        registered: 'பதிவு செய்த வாடிக்கையாளர்கள்', revenueUnavailable: 'வருவாய் அறிக்கை இன்னும் அமைக்கப்படவில்லை',
        unavailable: '—', actions: 'விரைவுச் செயல்கள்',
        add: 'தயாரிப்பைச் சேர்க்கவும்', addDesc: 'புதிய தயாரிப்பை உருவாக்கவும்',
        manage: 'தயாரிப்பு மேலாண்மை', manageDesc: 'அனைத்து தயாரிப்புகளையும் பார்க்கவும்',
        galleryManager: 'புகைப்பட மேலாண்மை', galleryDesc: 'புகைப்படங்களைப் பதிவேற்றி நிர்வகிக்கவும்',
        orders: 'ஆர்டர்களைப் பார்க்கவும்', ordersDesc: 'ஆர்டர்களை நிர்வகிக்கவும்',
        status: 'அமைப்பின் நிலை', access: 'நிர்வாக அணுகல் சரிபார்க்கப்பட்டது',
        accessDesc: 'உள்நுழைவு மற்றும் தரவுத்தள வினவல்கள் வெற்றிகரமாக முடிந்தன.',
        gallerySync: 'புகைப்படத் தரவுத்தளம்', gallerySyncDesc: (g: number) => `${g} புகைப்படப் பதிவுகள் உள்ளன.`,
        stories: 'விரிவான தயாரிப்பு விளக்கங்கள்', storiesDesc: 'தயாரிப்பு திருத்தியில் விளக்கங்களை வடிவமைக்கவும்.',
        admin: 'நிர்வாகி',
    },
}

const CARD = 'rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-6'
const MUTED = 'text-sm text-gray-600 dark:text-gray-400'

export default function AdminDashboardContent({ adminName, productCount, galleryCount, customerCount, latestProduct }: Props) {
    const language = useLanguageStore(state => state.language)
    const [mounted, setMounted] = useState(false)
    useEffect(() => { setMounted(true) }, [])
    const lang = mounted && language === 'ta' ? 'ta' : 'en'
    const t = COPY[lang]
    const locale = lang === 'ta' ? 'ta-IN' : 'en-IN'
    const number = (value: number) => new Intl.NumberFormat(locale).format(value)
    const latestName = latestProduct ? (lang === 'ta' ? latestProduct.nameTa || latestProduct.name : latestProduct.name) : ''
    const stats = [
        { title: t.products, value: number(productCount), change: latestProduct ? t.last + ': ' + latestName : t.noProducts, icon: Package, color: 'bg-blue-600' },
        { title: t.gallery, value: number(galleryCount), change: t.synced, icon: Images, color: 'bg-amber-600' },
        { title: t.customers, value: number(customerCount), change: t.registered, icon: Users, color: 'bg-purple-600' },
        { title: t.revenue, value: t.unavailable, change: t.revenueUnavailable, icon: TrendingUp, color: 'bg-green-700' },
    ]
    const actions = [
        { href: '/admin/products/new', title: t.add, desc: t.addDesc, icon: Plus, iconClass: 'bg-green-700', cardClass: 'bg-green-50 border-green-200 hover:bg-green-100 dark:bg-green-950/50 dark:border-green-800 dark:hover:bg-green-950' },
        { href: '/admin/products', title: t.manage, desc: t.manageDesc, icon: Package, iconClass: 'bg-blue-600', cardClass: 'bg-blue-50 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/50 dark:border-blue-800 dark:hover:bg-blue-950' },
        { href: '/admin/gallery', title: t.galleryManager, desc: t.galleryDesc, icon: Images, iconClass: 'bg-amber-600', cardClass: 'bg-amber-50 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/50 dark:border-amber-800 dark:hover:bg-amber-950' },
        { href: '/admin/orders', title: t.orders, desc: t.ordersDesc, icon: ShoppingBag, iconClass: 'bg-purple-600', cardClass: 'bg-purple-50 border-purple-200 hover:bg-purple-100 dark:bg-purple-950/50 dark:border-purple-800 dark:hover:bg-purple-950' },
    ]

    return (
        <div lang={lang} className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100">
            <Header />
            <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
                <section className="flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-green-700 to-green-800 p-6 text-white shadow-lg sm:p-8">
                    <div className="min-w-0">
                        <h1 className="mb-2 break-words text-2xl font-bold sm:text-3xl">{t.welcome}, {adminName || t.admin}! 👋</h1>
                        <p className="text-base text-green-100 sm:text-lg">{t.subtitle(productCount, galleryCount)}</p>
                    </div>
                    <LayoutDashboard aria-hidden="true" className="hidden h-20 w-20 shrink-0 text-green-200 opacity-50 sm:block" />
                </section>

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
                    {stats.map((stat, index) => (
                        <article key={index} className={CARD}>
                            <div className="mb-4 flex items-center justify-between gap-2">
                                <div className={stat.color + ' flex h-12 w-12 shrink-0 items-center justify-center rounded-lg shadow-sm'}>
                                    <stat.icon aria-hidden="true" className="h-6 w-6 text-white" />
                                </div>
                                {index === 0 && latestProduct && (
                                    <span className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                                        <Clock className="h-3 w-3 shrink-0" />
                                        {new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(latestProduct.updatedAt))}
                                    </span>
                                )}
                            </div>
                            <h2 className={MUTED}>{stat.title}</h2>
                            <p className="my-1 text-3xl font-bold">{stat.value}</p>
                            <p className="break-words text-xs text-gray-500 dark:text-gray-400">{stat.change}</p>
                        </article>
                    ))}
                </section>

                <section className={CARD}>
                    <h2 className="mb-4 text-lg font-semibold">{t.actions}</h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {actions.map(action => (
                            <Link key={action.href} href={action.href} className={'flex items-center gap-3 rounded-lg border p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 ' + action.cardClass}>
                                <div className={action.iconClass + ' flex h-10 w-10 shrink-0 items-center justify-center rounded-lg'}>
                                    <action.icon aria-hidden="true" className="h-5 w-5 text-white" />
                                </div>
                                <div className="min-w-0">
                                    <p className="break-words font-semibold">{action.title}</p>
                                    <p className={MUTED}>{action.desc}</p>
                                </div>
                            </Link>
                        ))}
                    </div>
                </section>

                <section className={CARD}>
                    <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold"><Settings className="h-5 w-5 text-gray-500 dark:text-gray-400" />{t.status}</h2>
                    <div className="space-y-4">
                        {[
                            { title: t.access, desc: t.accessDesc, icon: '✓' },
                            { title: t.gallerySync, desc: t.gallerySyncDesc(galleryCount), icon: '✓' },
                            { title: t.stories, desc: t.storiesDesc, icon: '→' },
                        ].map((item, index) => (
                            <div key={index} className="flex items-start gap-3">
                                <span aria-hidden="true" className={'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-bold ' + (index === 2 ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200' : 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200')}>{item.icon}</span>
                                <div>
                                    <p className="font-medium">{item.title}</p>
                                    <p className={MUTED}>{item.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            </main>
        </div>
    )
}
