'use client'

import { mediaWritesEnabled } from '@/lib/mediaPolicy'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowLeft, Upload, Trash2, Loader2, ImageIcon, Check, X, Tag } from 'lucide-react'
import { toast } from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { useLanguageStore } from '@/lib/store/useLanguageStore'

const MAX_FILE_SIZE = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const CATEGORIES = ['farm', 'harvest', 'products', 'nature'] as const
type Category = typeof CATEGORIES[number]
type GalleryImage = {
    id: string
    url: string
    alt: string
    category: string
    order: number
    uploadedAt: string
}
type PendingImage = { id: number; file: File; title: string }

const COPY = {
    en: {
        heading: 'Gallery Manager', back: 'Back to dashboard',
        summary: 'images • Changes appear on the gallery after refresh',
        uploadHeading: 'Upload Gallery Images', browse: 'Choose images',
        drop: 'Drag and drop images here', formats: 'JPG, PNG, WebP • Maximum 5 MB each',
        category: 'Image category', title: 'Image title', preview: 'Selected images',
        upload: 'Upload images', uploading: 'Uploading…', clear: 'Clear selection',
        removeSelection: 'Remove from selection', all: 'All', farm: 'Farm',
        harvest: 'Harvest', products: 'Products', nature: 'Nature',
        loading: 'Loading images…', empty: 'No images in this category.',
        edit: 'Edit', remove: 'Delete', save: 'Save', cancel: 'Cancel',
        loadError: 'Failed to load gallery images.', invalidType: 'Only JPG, PNG and WebP are allowed.',
        invalidSize: 'File must be larger than 0 bytes and no more than 5 MB.',
        titleRequired: 'Enter a title for each selected image.',
        uploadFailed: 'Upload failed.', saveFailed: 'Image uploaded but could not be added to the gallery.',
        uploaded: 'images uploaded successfully.', updateOk: 'Image details updated.',
        updateFailed: 'Failed to update image.', deleteOk: 'Image removed from gallery.',
        deleteFailed: 'Failed to remove image.',
        confirmDelete: 'Remove this image from the gallery?',
        storageNotice: 'New, unshared gallery uploads will also be removed from Cloudinary.',
        storageDeleted: 'Image removed from gallery and Cloudinary.',
        storageShared: 'Gallery image removed. Shared Cloudinary asset retained.',
        storageLegacy: 'Gallery image removed. Existing or external asset retained.',
        storageFailed: 'Gallery image removed, but storage cleanup needs attention.',
    },
    ta: {
        heading: 'புகைப்பட மேலாண்மை', back: 'நிர்வாக முகப்புக்குத் திரும்பு',
        summary: 'புகைப்படங்கள் • பக்கத்தைப் புதுப்பித்ததும் மாற்றங்கள் தெரியும்',
        uploadHeading: 'புகைப்படங்களைப் பதிவேற்று', browse: 'புகைப்படங்களைத் தேர்வு செய்',
        drop: 'புகைப்படங்களை இங்கே இழுத்து விடவும்', formats: 'JPG, PNG, WebP • ஒவ்வொன்றும் அதிகபட்சம் 5 MB',
        category: 'புகைப்பட வகை', title: 'புகைப்படத் தலைப்பு', preview: 'தேர்ந்தெடுத்த புகைப்படங்கள்',
        upload: 'பதிவேற்று', uploading: 'பதிவேற்றப்படுகிறது…', clear: 'தேர்வுகளை நீக்கு',
        removeSelection: 'தேர்விலிருந்து நீக்கு', all: 'அனைத்தும்', farm: 'பண்ணை',
        harvest: 'அறுவடை', products: 'தயாரிப்புகள்', nature: 'இயற்கை',
        loading: 'புகைப்படங்கள் ஏற்றப்படுகின்றன…', empty: 'இந்த வகையில் புகைப்படங்கள் இல்லை.',
        edit: 'திருத்து', remove: 'நீக்கு', save: 'சேமி', cancel: 'ரத்து செய்',
        loadError: 'புகைப்படங்களை ஏற்ற முடியவில்லை.', invalidType: 'JPG, PNG மற்றும் WebP மட்டுமே அனுமதிக்கப்படும்.',
        invalidSize: 'கோப்பு காலியாக இருக்கக்கூடாது; 5 MB அளவைத் தாண்டக்கூடாது.',
        titleRequired: 'ஒவ்வொரு புகைப்படத்திற்கும் தலைப்பை உள்ளிடவும்.',
        uploadFailed: 'பதிவேற்றம் தோல்வியடைந்தது.', saveFailed: 'பதிவேற்றிய புகைப்படத்தைக் கேலரியில் சேர்க்க முடியவில்லை.',
        uploaded: 'புகைப்படங்கள் வெற்றிகரமாகப் பதிவேற்றப்பட்டன.', updateOk: 'புகைப்பட விவரங்கள் புதுப்பிக்கப்பட்டன.',
        updateFailed: 'புகைப்படத்தைப் புதுப்பிக்க முடியவில்லை.', deleteOk: 'கேலரியிலிருந்து புகைப்படம் நீக்கப்பட்டது.',
        deleteFailed: 'புகைப்படத்தை நீக்க முடியவில்லை.',
        confirmDelete: 'இந்தப் புகைப்படத்தைக் கேலரியிலிருந்து நீக்கவா?',
        storageNotice: 'புதிதாகப் பதிவேற்றிய, பகிரப்படாத புகைப்படங்கள் Cloudinary இலிருந்தும் நீக்கப்படும்.',
        storageDeleted: 'கேலரி மற்றும் Cloudinary இலிருந்து புகைப்படம் நீக்கப்பட்டது.',
        storageShared: 'கேலரியிலிருந்து நீக்கப்பட்டது. பகிரப்பட்ட Cloudinary கோப்பு தக்கவைக்கப்பட்டது.',
        storageLegacy: 'கேலரியிலிருந்து நீக்கப்பட்டது. பழைய அல்லது வெளிப்புறக் கோப்பு தக்கவைக்கப்பட்டது.',
        storageFailed: 'கேலரியிலிருந்து நீக்கப்பட்டது. சேமிப்பகத்தைச் சுத்தம் செய்ய வேண்டும்.',
    },
} as const

const FIELD = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100'
const PANEL = 'rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900 sm:p-6'
const PRIMARY = 'inline-flex items-center justify-center gap-2 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 focus-visible:ring-2 focus-visible:ring-green-500 disabled:opacity-50'
const SECONDARY = 'inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-green-500 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800'
const DANGER = 'inline-flex items-center justify-center gap-1 rounded-lg bg-red-700 px-3 py-2 text-xs font-medium text-white hover:bg-red-800 focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50'
const CATEGORY_COLORS: Record<string, string> = {
    farm: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
    harvest: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
    products: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
    nature: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200',
}

function LocalPreview({ file, title }: { file: File; title: string }) {
    const preview = useRef<HTMLImageElement>(null)
    useEffect(() => {
        const url = URL.createObjectURL(file)
        if (preview.current) preview.current.src = url
        return () => URL.revokeObjectURL(url)
    }, [file])
    // Local object URLs are temporary and do not need Next.js image optimization.
    // eslint-disable-next-line @next/next/no-img-element
    return <img ref={preview} alt={title} className="h-20 w-20 flex-none rounded-lg object-cover" />
}

export default function AdminGalleryPage() {
    const language = useLanguageStore(state => state.language)
    const t = COPY[language]

    const [images, setImages] = useState<GalleryImage[]>([])
    const [loading, setLoading] = useState(true)
    const [loadFailed, setLoadFailed] = useState(false)
    const [pending, setPending] = useState<PendingImage[]>([])
    const [uploadCategory, setUploadCategory] = useState<Category>('farm')
    const [filter, setFilter] = useState<'all' | Category>('all')
    const [editingId, setEditingId] = useState<string | null>(null)
    const [editTitle, setEditTitle] = useState('')
    const [editCategory, setEditCategory] = useState<Category>('farm')
    const [busy, setBusy] = useState<'upload' | 'edit' | 'delete' | null>(null)
    const lock = useRef(false)
    const fileInput = useRef<HTMLInputElement>(null)
    const nextId = useRef(0)

    const fetchImages = useCallback(async () => {
        try {
            const res = await fetch('/api/gallery', { cache: 'no-store' })
            if (!res.ok) throw new Error('load')
            const data = await res.json()
            if (!Array.isArray(data.images)) throw new Error('response')
            setLoadFailed(false)
            setImages(data.images)
        } catch {
            setLoadFailed(true)
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => { void fetchImages() }, [fetchImages])

    function selectFiles(files: File[]) {
        if (lock.current) return
        const valid: PendingImage[] = []
        for (const file of files) {
            if (!ALLOWED_TYPES.includes(file.type)) {
                toast.error(file.name + ': ' + t.invalidType)
                continue
            }
            if (file.size === 0 || file.size > MAX_FILE_SIZE) {
                toast.error(file.name + ': ' + t.invalidSize)
                continue
            }
            valid.push({
                id: nextId.current++,
                file,
                title: file.name.replace(/\.[^.]+$/, ''),
            })
        }
        setPending(previous => [...previous, ...valid])
    }

    async function uploadImages() {
        if (lock.current || pending.length === 0) return
        if (pending.some(item => !item.title.trim())) {
            toast.error(t.titleRequired)
            return
        }
        lock.current = true
        setBusy('upload')
        const completed = new Set<number>()
        let savedCount = 0
        try {
            for (const item of pending) {
                try {
                    const form = new FormData()
                    form.append('file', item.file)
                    form.append('purpose', 'gallery')
                    const upload = await fetch('/api/upload', { method: 'POST', body: form })
                    if (!upload.ok) {
                        toast.error(item.file.name + ': ' + t.uploadFailed)
                        continue
                    }
                    const data = await upload.json()
                    if (typeof data.url !== 'string' || !data.url) {
                        toast.error(item.file.name + ': ' + t.uploadFailed)
                        continue
                    }
                    completed.add(item.id)
                    // Do not delete Cloudinary assets automatically here. Cleanup is a separate server-side change.
                    const save = await fetch('/api/gallery', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            url: data.url,
                            alt: item.title.trim(),
                            category: uploadCategory,
                        }),
                    })
                    if (!save.ok) {
                        toast.error(item.file.name + ': ' + t.saveFailed)
                        // Do not automatically re-upload a file already sent to storage.
                        completed.add(item.id)
                        continue
                    }
                    savedCount++
                } catch {
                    toast.error(item.file.name + ': ' + (completed.has(item.id) ? t.saveFailed : t.uploadFailed))
                }
            }
            // The gallery refresh establishes saved records; show success only for successful POSTs.
            setPending(previous => previous.filter(item => !completed.has(item.id)))
            setFilter('all')
            if (savedCount > 0) toast.success(savedCount + ' ' + t.uploaded)
            await fetchImages()
        } finally {
            lock.current = false
            setBusy(null)
        }
    }

    function startEdit(image: GalleryImage) {
        if (lock.current) return
        setEditingId(image.id)
        setEditTitle(image.alt)
        setEditCategory(CATEGORIES.includes(image.category as Category) ? image.category as Category : 'farm')
    }

    async function saveEdit(id: string) {
        if (lock.current) return
        if (!editTitle.trim()) { toast.error(t.titleRequired); return }
        lock.current = true
        setBusy('edit')
        try {
            const res = await fetch('/api/gallery/' + encodeURIComponent(id), {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ alt: editTitle.trim(), category: editCategory }),
            })
            if (!res.ok) throw new Error('update')
            toast.success(t.updateOk)
            setEditingId(null)
            await fetchImages()
        } catch {
            toast.error(t.updateFailed)
        } finally {
            lock.current = false
            setBusy(null)
        }
    }

    async function removeImage(image: GalleryImage) {
        if (lock.current || !window.confirm(t.confirmDelete + '\n\n' + image.alt + '\n\n' + t.storageNotice)) return
        lock.current = true
        setBusy('delete')
        try {
            const res = await fetch('/api/gallery/' + encodeURIComponent(image.id), { method: 'DELETE' })
            if (!res.ok) throw new Error('delete')
            setImages(previous => previous.filter(item => item.id !== image.id))
            if (editingId === image.id) setEditingId(null)
            const data = await res.json().catch(() => ({}))
            if (data.storageStatus === 'deleted' || data.storageStatus === 'already_missing') {
                toast.success(t.storageDeleted)
            } else if (data.storageStatus === 'retained_shared') {
                toast(t.storageShared)
            } else if (data.storageStatus === 'retained_legacy') {
                toast(t.storageLegacy)
            } else {
                toast.error(t.storageFailed)
            }
            await fetchImages()
        } catch {
            toast.error(t.deleteFailed)
        } finally {
            lock.current = false
            setBusy(null)
        }
    }

    const categoryLabel = (value: string) => CATEGORIES.includes(value as Category) ? t[value as Category] : value
    const filtered = filter === 'all' ? images : images.filter(image => image.category === filter)

    return (
        <div lang={language} className="min-h-screen bg-gray-50 text-gray-900 dark:bg-gray-950 dark:text-gray-100">
            <Header />
            <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
                <div className="flex items-center gap-3">
                    <Link href="/admin" aria-label={t.back} className={SECONDARY}>
                        <ArrowLeft className="h-5 w-5" />
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold sm:text-3xl">{t.heading}</h1>
                        <p className="text-sm text-gray-600 dark:text-gray-400">{images.length} {t.summary}</p>
                    </div>
                </div>

                {!mediaWritesEnabled ? <p className={PANEL}>
                    {language === 'ta' ? 'படங்களைத் தற்போது மாற்ற இயலாது.' : 'Image changes are unavailable.'}
                </p> : <section className={PANEL}>
                    <h2 className="mb-4 text-lg font-semibold">{t.uploadHeading}</h2>
                    <div
                        onDragOver={event => event.preventDefault()}
                        onDrop={event => { event.preventDefault(); selectFiles(Array.from(event.dataTransfer.files)) }}
                        className="rounded-xl border-2 border-dashed border-green-400 bg-green-50 p-6 text-center dark:border-green-800 dark:bg-green-950/40"
                    >
                        <Upload className="mx-auto mb-3 h-9 w-9 text-green-700 dark:text-green-400" />
                        <p className="font-semibold">{t.drop}</p>
                        <p className="mb-3 text-sm text-gray-600 dark:text-gray-400">{t.formats}</p>
                        <button type="button" className={SECONDARY} onClick={() => fileInput.current?.click()} disabled={!!busy}>{t.browse}</button>
                        <input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" disabled={!!busy}
                            onChange={event => { selectFiles(Array.from(event.currentTarget.files || [])); event.currentTarget.value = '' }} />
                    </div>
                    <div className="mt-4">
                        <label htmlFor="upload-category" className="mb-1 block text-sm font-semibold">{t.category}</label>
                        <select id="upload-category" value={uploadCategory} disabled={!!busy} className={FIELD}
                            onChange={event => setUploadCategory(event.target.value as Category)}>
                            {CATEGORIES.map(category => <option key={category} value={category}>{t[category]}</option>)}
                        </select>
                    </div>
                    {pending.length > 0 && (
                        <div className="mt-4 space-y-3">
                            <h3 className="font-semibold">{t.preview} ({pending.length})</h3>
                            {pending.map(item => (
                                <div key={item.id} className="flex items-center gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                                    <LocalPreview file={item.file} title={item.title} />
                                    <div className="min-w-0 flex-1">
                                        <label htmlFor={'title-' + item.id} className="mb-1 block text-xs font-semibold">{t.title}</label>
                                        <input id={'title-' + item.id} className={FIELD} value={item.title} disabled={!!busy}
                                            onChange={event => { const title = event.currentTarget.value; setPending(previous => previous.map(p => p.id === item.id ? { ...p, title } : p)) }} />
                                        <p className="mt-1 truncate text-xs text-gray-500 dark:text-gray-400">{item.file.name} • {(item.file.size / 1024).toFixed(0)} KB</p>
                                    </div>
                                    <button type="button" className={SECONDARY} aria-label={t.removeSelection} title={t.removeSelection} disabled={!!busy}
                                        onClick={() => setPending(previous => previous.filter(p => p.id !== item.id))}><X className="h-4 w-4" /></button>
                                </div>
                            ))}
                        </div>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" onClick={() => void uploadImages()} disabled={!!busy || pending.length === 0} className={PRIMARY}>
                            {busy === 'upload' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                            {busy === 'upload' ? t.uploading : t.upload}
                        </button>
                        <button type="button" onClick={() => setPending([])} disabled={!!busy || pending.length === 0} className={SECONDARY}>{t.clear}</button>
                    </div>
                </section>}

                <div className="flex flex-wrap gap-2">
                    {(['all', ...CATEGORIES] as const).map(category => (
                        <button key={category} type="button" aria-pressed={filter === category} onClick={() => setFilter(category)}
                            className={filter === category ? PRIMARY : SECONDARY}>
                            {t[category]} ({category === 'all' ? images.length : images.filter(i => i.category === category).length})
                        </button>
                    ))}
                </div>

                {loading ? (
                    <div role="status" className="flex items-center justify-center gap-2 py-16"><Loader2 className="h-5 w-5 animate-spin" />{t.loading}</div>
                ) : loadFailed ? (
                    <p role="alert" className="py-8 text-center text-red-700 dark:text-red-300">{t.loadError}</p>
                ) : filtered.length === 0 ? (
                    <div className="py-12 text-center text-gray-500 dark:text-gray-400"><ImageIcon className="mx-auto mb-3 h-10 w-10" />{t.empty}</div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                        {filtered.map(image => (
                            <article key={image.id} className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
                                <div className="relative aspect-square bg-gray-100 dark:bg-gray-800">
                                    <Image src={image.url} alt={image.alt} fill className="object-cover" sizes="(max-width: 379px) 100vw, (max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw" />
                                </div>
                                <div className="space-y-2 p-3">
                                    {editingId === image.id ? (
                                        <>
                                            <label htmlFor={'edit-title-' + image.id} className="block text-xs font-semibold">{t.title}</label>
                                            <input id={'edit-title-' + image.id} value={editTitle} className={FIELD} disabled={!!busy} onChange={event => setEditTitle(event.target.value)} />
                                            <label htmlFor={'edit-category-' + image.id} className="block text-xs font-semibold">{t.category}</label>
                                            <select id={'edit-category-' + image.id} value={editCategory} className={FIELD} disabled={!!busy} onChange={event => setEditCategory(event.target.value as Category)}>
                                                {CATEGORIES.map(category => <option key={category} value={category}>{t[category]}</option>)}
                                            </select>
                                            <div className="flex flex-wrap gap-2">
                                                <button type="button" className={PRIMARY} disabled={!!busy} onClick={() => void saveEdit(image.id)}><Check className="h-4 w-4" />{t.save}</button>
                                                <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => setEditingId(null)}>{t.cancel}</button>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <p className="break-words text-sm font-semibold">{image.alt}</p>
                                            <span className={'inline-block rounded px-2 py-1 text-xs font-semibold ' + (CATEGORY_COLORS[image.category] || 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200')}>{categoryLabel(image.category)}</span>
                                            {mediaWritesEnabled && <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-2 dark:border-gray-800">
                                                <button type="button" className={SECONDARY} disabled={!!busy} onClick={() => startEdit(image)}><Tag className="h-4 w-4" />{t.edit}</button>
                                                <button type="button" className={DANGER} disabled={!!busy} onClick={() => void removeImage(image)}><Trash2 className="h-4 w-4" />{t.remove}</button>
                                            </div>}
                                        </>
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </main>
        </div>
    )
}
