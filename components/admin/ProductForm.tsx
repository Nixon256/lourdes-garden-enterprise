'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { mediaWritesEnabled } from '@/lib/mediaPolicy'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { toast } from 'react-hot-toast'
import Header from '@/components/layout/Header'
import ImageUpload from '@/components/ui/ImageUpload'
import RichTextEditor from './RichTextEditor'
import { useLanguageStore } from '@/lib/store/useLanguageStore'

type Category = { id: string, nameEn: string, nameTa?: string, slug: string }
type Values = Record<string, string | number | boolean | null>
type Product = { inventory: Values[], keywords: string[] } & Record<string, unknown>
const flags = ['isOrganic','isExportGrade','isFeatured','isBestSeller','isNewArrival']
const input = 'mt-1 block w-full rounded-lg border border-gray-300 bg-white p-2.5 dark:bg-gray-900 dark:border-gray-600 dark:placeholder:text-gray-400 focus:ring-2 focus:ring-green-500'
const card = 'rounded-lg border border-gray-200 bg-white p-5 shadow-sm dark:bg-gray-800 dark:border-gray-700 space-y-4'
const grid = 'grid gap-4 sm:grid-cols-2'
const errors: Record<string, [string, string]> = {
    sku: ['SKU already exists', 'இந்த SKU ஏற்கனவே உள்ளது'],
    slug: ['URL already exists', 'இந்த முகவரி ஏற்கனவே உள்ளது'],
    reserved: ['Stock cannot be below reserved stock', 'ஒதுக்கிய அளவை விட இருப்பு குறையக்கூடாது'],
    stale: ['Stock changed. Reload before saving.', 'இருப்பு மாறியுள்ளது. பக்கத்தை மீண்டும் ஏற்றவும்.'],
    reference: ['Check category, linked orders, carts and reserved stock.', 'வகை, ஆர்டர்கள், வண்டிகள் மற்றும் ஒதுக்கிய இருப்பைச் சரிபார்க்கவும்.'],
    access: ['Sign in as an administrator', 'நிர்வாகியாக உள்நுழையவும்'],
    missing: ['Product no longer exists', 'தயாரிப்பு இல்லை'],
    invalid: ['Check required fields, prices, stock and URL', 'கட்டாயப் புலங்கள், விலை, இருப்பு மற்றும் முகவரியைச் சரிபார்க்கவும்'],
}

async function read(url: string, signal: AbortSignal) {
    const res = await fetch(url, { signal, cache: 'no-store' })
    if (!res.ok) throw new Error()
    return res.json()
}

export default function ProductForm({ id }: { id?: string }) {
    const router = useRouter()
    const ta = useSyncExternalStore(useLanguageStore.subscribe, () => useLanguageStore.getState().language === 'ta', () => false)
    const [categories, setCategories] = useState<Category[]>()
    const [product, setProduct] = useState<Product>()
    const [row, setRow] = useState(0)
    const [failed, setFailed] = useState(false)
    const [busy, setBusy] = useState(false)
    const [uploading, setUploading] = useState(false)
    const [image, setImage] = useState('')
    const locked = useRef(false)
    const pending = useRef(false)
    const edits = useRef<Record<string, string>>({})
    const url = '/api/products' + (id ? '/' + encodeURIComponent(id) : '')
    const t = (en: string, tamil: string) => ta ? tamil : en

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        Promise.all([read('/api/categories', signal), id && read(url, signal)])
            .then(([list, item]) => {
                if (signal.aborted) return
                if (!list.categories?.length) throw new Error()
                setProduct(item?.product)
                setImage(item?.product.primaryImage ?? '')
                setCategories(list.categories)
            }).catch(() => { if (!signal.aborted) setFailed(true) })
        return () => controller.abort()
    }, [id, url])

    const inventory = product?.inventory[row]
    const value = (key: string, fallback = '') => String(inventory?.[key] ?? product?.[key] ?? fallback)

    async function submit(form?: HTMLFormElement) {
        if (locked.current || pending.current) return
        if (!form && !confirm(t('Permanently delete this product? Images remain in Cloudinary.', 'இந்தத் தயாரிப்பை நிரந்தரமாக நீக்கவா? படங்கள் Cloudinary இல் இருக்கும்.'))) return
        let body
        if (form) {
            const invalid = Array.from(form.elements).find(el => el instanceof HTMLInputElement || el instanceof HTMLSelectElement
                ? !el.validity.valid || (el.required && !el.value.trim()) : false)
            if (invalid instanceof HTMLElement) {
                invalid.focus()
                toast.error(t('Check this field', 'இந்தப் புலத்தைச் சரிபார்க்கவும்') + ' · ' + invalid.closest('label')?.firstChild?.textContent)
                return
            }
            const data = new FormData(form)
            if (!data.get('slug') || data.get('slug') === product?.slug) data.delete('slug')
            body = JSON.stringify({
                ...Object.fromEntries(data), ...edits.current, primaryImage: !mediaWritesEnabled || image === product?.primaryImage ? undefined : image,
                inventoryId: inventory?.id, originalStock: inventory?.currentStock,
                keywords: String(data.get('keywords')).split(',').map(k => k.trim()).filter(Boolean),
                ...Object.fromEntries(flags.map(key => [key, data.has(key)])),
            })
        }
        locked.current = true
        setBusy(true)
        try {
            const res = await fetch(url, { method: !form ? 'DELETE' : id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body })
            if (!res.ok) {
                const message = errors[(await res.json()).error]
                if (!message) throw new Error()
                toast.error(t(...message))
            } else {
                toast.success(!form ? t('Product deleted', 'தயாரிப்பு நீக்கப்பட்டது') : id
                    ? t('Product updated', 'தயாரிப்பு புதுப்பிக்கப்பட்டது') : t('Product created', 'தயாரிப்பு சேர்க்கப்பட்டது'))
                router.push('/admin/products')
                return
            }
        } catch {
            toast.error(t('Request failed. Check the catalog and retry.', 'செயல் தோல்வி. பட்டியலைச் சரிபார்த்து மீண்டும் முயலவும்.'))
        }
        locked.current = false
        setBusy(false)
    }

    function field(key: string, label: string, required = false, fallback = '', step?: number, placeholder = label) {
        return <label>{label}{required && ' *'}
            <input className={input} name={key} required={required} defaultValue={value(key, fallback)}
                placeholder={placeholder} type={step ? 'number' : 'text'} step={step}
                min={step ? (required && step === 0.01 ? step : 0) : undefined}
                max={step === 1 ? 2147483647 : step === 0.01 ? 99999999.99 : step ? 9999999.999 : undefined}
                pattern={key === 'slug' && !product ? '[a-z0-9]+(-[a-z0-9]+)*' : undefined} />
        </label>
    }

    function select(key: string, label: string, options: Record<string, string>) {
        const initial = value(key, Object.keys(options)[0])
        return <label>{label} *
            <select name={key} required defaultValue={initial} className={input}>
                {initial && !options[initial] && <option value={initial}>{initial}</option>}
                {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
            </select>
        </label>
    }

    const title = id ? t('Edit Product', 'தயாரிப்பைத் திருத்து') : t('Add Product', 'தயாரிப்பைச் சேர்')
    return <div className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-900 dark:text-gray-100">
        <Header />
        <main className="max-w-4xl mx-auto p-4 sm:p-8">
            {failed ? <p role="alert">{t('Unable to load product or categories', 'தரவை ஏற்ற முடியவில்லை')}</p>
            : !categories ? <p role="status">{t('Loading…','ஏற்றப்படுகிறது…')}</p> :
            <form noValidate onSubmit={e => { e.preventDefault(); void submit(e.currentTarget) }}>
                <fieldset disabled={busy} className="min-w-0 space-y-6 [&_h2]:font-semibold [&_h2]:text-lg">
                    <h1 className="text-2xl font-bold">{title}</h1>
                    <section className={card}>
                        <h2>{t('Basic information','அடிப்படைத் தகவல்')}</h2>
                        <div className={grid}>
                            {field('name',t('Product name (English)','தயாரிப்புப் பெயர் (ஆங்கிலம்)'),true)}
                            {field('nameTa',t('Product name (Tamil)','தயாரிப்புப் பெயர் (தமிழ்)'))}
                            {field('sku',t('SKU','பொருள் குறியீடு (SKU)'),true)}
                            {field('slug',t('URL slug','இணைய முகவரிப் பகுதி'),false,'',undefined,t('Automatic, e.g. black-pepper','தானாக உருவாகும், எ.கா. black-pepper'))}
                            {select('type',t('Product type','தயாரிப்பு வகை'),{ FRUIT:t('Fruit','பழம்'), SPICE:t('Spice','மசாலா'), TREE:t('Tree','மரம்'), VALUE_ADDED:t('Value added','மதிப்புக் கூட்டப்பட்டது') })}
                            {select('categoryId',t('Category','பிரிவு'),Object.fromEntries(categories.map(c => [c.id,(ta && c.nameTa) || c.nameEn || c.nameTa || c.slug])))}
                            {field('shortDescEn',t('Short description (English)','சுருக்கம் (ஆங்கிலம்)'))}
                            {field('shortDescTa',t('Short description (Tamil)','சுருக்கம் (தமிழ்)'))}
                        </div>
                        {Object.entries({
                            descriptionEn:t('Description (English)','விளக்கம் (ஆங்கிலம்)'),
                            descriptionTa:t('Description (Tamil)','விளக்கம் (தமிழ்)'),
                            descriptionHi:t('Description (Hindi)','விளக்கம் (இந்தி)'),
                            storyEn:t('Story (English)','கதை (ஆங்கிலம்)'), storyTa:t('Story (Tamil)','கதை (தமிழ்)'),
                        }).map(([key,label]) => <div key={key}>{label}
                            <RichTextEditor value={value(key)} placeholder={label + '…'} onChange={html => { edits.current[key] = html }} />
                        </div>)}
                    </section>
                    <section className={card}>
                        <h2>{t('Product image','தயாரிப்புப் படம்')}</h2>
                        <ImageUpload value={image} onChange={setImage} onBusy={v => { pending.current = v; setUploading(v) }} />
                    </section>
                    <section className={card}>
                        <h2>{t('Pricing','விலை')} ({value('currency','INR')})</h2>
                        <div className={grid}>
                            {field('basePrice',t('Base price','அடிப்படை விலை'),true,'',0.01)}
                            {field('retailPrice',t('Retail price','சில்லறை விலை'),true,'',0.01)}
                            {field('wholesalePrice',t('Wholesale price','மொத்த விலை'),false,'',0.01)}
                            {field('exportPrice',t('Export price','ஏற்றுமதி விலை'),false,'',0.01)}
                        </div>
                    </section>
                    <section className={card}>
                        <h2>{t('Inventory','சரக்கு இருப்பு')}</h2>
                        <div className={grid}>
                            {select('unit',t('Unit','அலகு'),{kg:t('Kilogram','கிலோ'),piece:t('Piece','எண்ணிக்கை'),litre:t('Litre','லிட்டர்'),gram:t('Gram','கிராம்'),dozen:t('Dozen','டஜன்')})}
                            {field('weight',t('Weight','எடை'),false,'',0.001)}
                        </div>
                        {product && product.inventory.length > 1 && <label>{t('Choose warehouse (discards unsaved stock edits)','கிடங்கைத் தேர்ந்தெடுக்கவும் (சேமிக்காத இருப்பு மாற்றங்கள் நீங்கும்)')}
                            <select className={input} value={row} onChange={e => setRow(Number(e.target.value))}>
                                {product.inventory.map((r,i) => <option key={String(r.id)} value={i}>{i+1} · {r.warehouse} {r.location}</option>)}
                            </select>
                        </label>}
                        <div key={row} className={grid}>
                            {field('currentStock',t('Current stock','தற்போதைய இருப்பு'),true,'',1)}
                            {field('lowStockAlert',t('Low stock alert','குறைந்த இருப்பு எச்சரிக்கை'),false,'10',1)}
                            {field('reorderPoint',t('Reorder point','மறு ஆர்டர் அளவு'),false,'20',1)}
                            {field('warehouse',t('Warehouse','கிடங்கு'),true,'Main Warehouse')}
                            {field('location',t('Location','இடம்'),false,inventory ? '' : 'A-01')}
                            <p>{t('Reserved','ஒதுக்கியது')} · {value('reservedStock','0')}</p>
                        </div>
                    </section>
                    <section className={card}>
                        <h2>{t('Features','அம்சங்கள்')}</h2>
                        <div className={grid}>{flags.map((key,i) => <label key={key}>
                            <input type="checkbox" name={key} defaultChecked={!!product?.[key]} className="mr-2 accent-green-600" />
                            {(ta ? ['இயற்கை','ஏற்றுமதித் தரம்','சிறப்பு','அதிக விற்பனை','புதிய வரவு'] : ['Organic','Export Grade','Featured','Best Seller','New Arrival'])[i]}
                        </label>)}</div>
                        {select('status',t('Status','நிலை'),{ ACTIVE:t('Active','செயலில்'), DRAFT:t('Draft','வரைவு'), OUT_OF_STOCK:t('Out of stock','இருப்பில்லை'), DISCONTINUED:t('Discontinued','நிறுத்தப்பட்டது') })}
                    </section>
                    <section className={card}>
                        <h2>{t('Search optimization (SEO)','தேடுபொறி மேம்பாடு (SEO)')}</h2>
                        {field('metaTitle',t('SEO title','தேடல் தலைப்பு'))}
                        <label className="block">{t('SEO description','தேடல் விளக்கம்')}
                            <textarea className={input} name="metaDescription" defaultValue={value('metaDescription')} />
                        </label>
                        {field('keywords',t('Keywords (comma separated)','முக்கியச் சொற்கள் (காற்புள்ளியால் பிரிக்கவும்)'))}
                    </section>
                    <div className="flex flex-wrap items-center justify-end gap-5">
                        {id && <button type="button" disabled={uploading} onClick={() => submit()} className="mr-auto text-red-600 dark:text-red-400">{t('Delete','நீக்கு')}</button>}
                        <Link href="/admin/products">{t('Cancel','ரத்து செய்')}</Link>
                        <button disabled={uploading || !categories.length} className="rounded-lg bg-green-700 px-5 py-3 text-white disabled:opacity-50">
                            {busy ? t('Please wait…','காத்திருக்கவும்…') : id ? t('Save changes','மாற்றங்களைச் சேமி') : title}
                        </button>
                    </div>
                </fieldset>
            </form>}
        </main>
    </div>
}
