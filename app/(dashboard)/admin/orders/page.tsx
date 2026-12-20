'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import Header from '@/components/layout/Header'
import { useLanguageStore } from '@/lib/store/useLanguageStore'

type Order = {
    orderNumber: string, createdAt: string, total: string, currency: string,
    paymentStatus: string, status: string, shippingAddress: { fullName: string }
}
type Result = { orders: Order[], total: number, pages: number }
const statuses = ['PENDING','CONFIRMED','PROCESSING','SHIPPED','IN_TRANSIT','DELIVERED','CANCELLED','REFUNDED']
const tamil: Record<string,string> = {
    PENDING:'நிலுவையில்', CONFIRMED:'உறுதி செய்யப்பட்டது', PROCESSING:'செயலாக்கத்தில்',
    SHIPPED:'அனுப்பப்பட்டது', IN_TRANSIT:'வழியில்', DELIVERED:'வழங்கப்பட்டது',
    CANCELLED:'ரத்து செய்யப்பட்டது', REFUNDED:'பணம் திருப்பப்பட்டது', AUTHORIZED:'அங்கீகரிக்கப்பட்டது',
    PAID:'செலுத்தப்பட்டது', FAILED:'தோல்வி', PARTIALLY_REFUNDED:'பகுதி தொகை திருப்பப்பட்டது',
}
const control = 'rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 p-2 disabled:opacity-50'

export default function OrdersPage() {
    const ta = useSyncExternalStore(useLanguageStore.subscribe, () => useLanguageStore.getState().language === 'ta', () => false)
    const t = (en: string, translation: string) => ta ? translation : en
    const label = (key: string) => ta ? tamil[key] ?? key : key.replaceAll('_',' ').toLowerCase()
    const [query, setQuery] = useState({ search: '', status: '', page: 1 })
    const [result, setResult] = useState<Result | null>()
    const change = (patch: Partial<typeof query>) => {
        setResult(undefined)
        setQuery(old => ({ ...old, page: 1, ...patch }))
    }

    useEffect(() => {
        const controller = new AbortController()
        const timer = setTimeout(async () => {
            try {
                const params = new URLSearchParams({ ...query, page: String(query.page) })
                const res = await fetch('/api/orders?' + params, { signal: controller.signal, cache: 'no-store' })
                if (!res.ok) throw new Error()
                const data = await res.json()
                if (!controller.signal.aborted) setResult(data)
            } catch {
                if (!controller.signal.aborted) setResult(null)
            }
        }, 250)
        return () => { clearTimeout(timer); controller.abort() }
    }, [query])

    const search = t('Search order number or customer','ஆர்டர் எண் அல்லது வாடிக்கையாளரைத் தேடுக')
    const filter = t('All statuses','அனைத்து நிலைகளும்')
    const locale = ta ? 'ta-IN' : 'en-IN'
    return <div className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
        <Header />
        <main className="mx-auto max-w-7xl space-y-5 p-4 sm:p-8">
            <Link href="/admin" className="text-green-700 dark:text-green-400">← {t('Dashboard','நிர்வாகப் பலகை')}</Link>
            <h1 className="text-2xl font-bold">{t('Manage Orders','ஆர்டர்களை நிர்வகிக்கவும்')}</h1>
            <div className="flex flex-col gap-3 sm:flex-row">
                <input type="search" maxLength={100} aria-label={search} placeholder={search}
                    className={control + ' flex-1 min-w-0'} value={query.search} onChange={e => change({ search: e.target.value })} />
                <select aria-label={filter} value={query.status} className={control + ' capitalize'} onChange={e => change({ status: e.target.value })}>
                    <option value="">{filter}</option>
                    {statuses.map(key => <option key={key} value={key}>{label(key)}</option>)}
                </select>
            </div>
            <div aria-live="polite" className="rounded-lg bg-white dark:bg-gray-800 shadow-sm overflow-x-auto">
                {result === undefined ? <p className="p-6">{t('Loading…','ஏற்றப்படுகிறது…')}</p>
                : result === null ? <p className="p-6">{t('Unable to load orders','ஆர்டர்களை ஏற்ற முடியவில்லை')} <button className={control} onClick={() => change(query)}>{t('Retry','மீண்டும் முயல்க')}</button></p>
                : !result.orders.length ? <p className="p-6">{t('No orders found','ஆர்டர்கள் இல்லை')}</p>
                : <table className="w-full text-left text-sm [&_td]:p-4 [&_th]:p-4">
                    <thead className="bg-gray-100 dark:bg-gray-700"><tr>
                        {(ta ? ['ஆர்டர் எண்','தேதி','வாடிக்கையாளர்','மொத்தம்','பணம்','ஆர்டர் நிலை'] :
                            ['Order number','Date','Customer','Total','Payment','Order status']).map(h => <th key={h}>{h}</th>)}
                    </tr></thead>
                    <tbody>{result.orders.map(order => <tr key={order.orderNumber} className="border-t border-gray-200 dark:border-gray-700">
                        <td>{order.orderNumber}</td>
                        <td>{new Date(order.createdAt).toLocaleDateString(locale,{ timeZone:'Asia/Kolkata' })}</td>
                        <td>{order.shippingAddress.fullName}</td>
                        <td>{Number(order.total).toLocaleString(locale)} {order.currency}</td>
                        <td className="capitalize">{label(order.paymentStatus)}</td>
                        <td className="capitalize font-semibold">{label(order.status)}</td>
                    </tr>)}</tbody>
                </table>}
            </div>
            {result && result.total > 0 && <div className="flex flex-wrap items-center justify-between gap-3">
                <button className={control} disabled={query.page === 1} onClick={() => change({ page: query.page - 1 })}>{t('Previous','முந்தைய')}</button>
                <span>{query.page} / {result.pages} · {result.total} {t('orders','ஆர்டர்கள்')}</span>
                <button className={control} disabled={query.page >= result.pages} onClick={() => change({ page: query.page + 1 })}>{t('Next','அடுத்தது')}</button>
            </div>}
        </main>
    </div>
}
