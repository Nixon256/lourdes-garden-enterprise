'use client'

import { mediaWritesEnabled } from '@/lib/mediaPolicy'
import { useState } from 'react'
import axios from 'axios'
import Image from 'next/image'
import { toast } from 'react-hot-toast'
import { useLanguageStore } from '@/lib/store/useLanguageStore'

interface ImageUploadProps {
    value: string
    onChange: (url: string) => void
    onBusy: (busy: boolean) => void
}

export default function ImageUpload({ value, onChange, onBusy }: ImageUploadProps) {
    const ta = useLanguageStore(s => s.language === 'ta')
    const [progress, setProgress] = useState<number | null>(null)

    if (!mediaWritesEnabled) return <div className="space-y-2">
        {value && <Image unoptimized src={value} alt={ta ? 'தயாரிப்புப் படம்' : 'Product preview'} width={200} height={200} className="rounded-lg" />}
        <p className="text-sm">{ta ? 'படங்களைத் தற்போது மாற்ற இயலாது.' : 'Image changes are unavailable.'}</p>
    </div>

    async function upload(file: File) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
            toast.error(ta ? '5 MB வரை JPG, PNG அல்லது WebP படத்தைத் தேர்வுசெய்யவும்' : 'Choose a JPG, PNG or WebP image up to 5 MB')
            return
        }
        onBusy(true)
        setProgress(0)
        try {
            const form = new FormData()
            form.append('file', file)
            form.append('purpose', 'product')
            const { data } = await axios.post('/api/upload', form, {
                timeout: 120000,
                onUploadProgress: ({ progress }) => setProgress(Math.round((progress ?? 0) * 100)),
            })
            if (!data.url) throw new Error()
            onChange(data.url)
            toast.success(ta ? 'படம் பதிவேற்றப்பட்டது' : 'Image uploaded')
        } catch (error) {
            const status = axios.isAxiosError(error) ? error.response?.status : null
            toast.error(status === 401 || status === 403
                ? (ta ? 'நிர்வாகியாக உள்நுழையவும்' : 'Sign in as an administrator')
                : (ta ? 'பதிவேற்றம் தோல்வி. படத்தைச் சரிபார்த்து மீண்டும் முயலவும்' : 'Upload failed. Check the image and try again'))
        } finally {
            setProgress(null)
            onBusy(false)
        }
    }

    return <div className="space-y-3 rounded-lg border border-dashed border-gray-400 p-4 dark:border-gray-500">
        {value && <div>
            <Image unoptimized src={value} alt={ta ? 'தயாரிப்புப் படம்' : 'Product preview'} width={200} height={200} className="rounded-lg" />
            <button type="button" disabled={progress !== null} className="text-red-600 dark:text-red-400" onClick={() => onChange('')}>
                {ta ? 'படத்தை நீக்கு' : 'Remove image'}
            </button>
        </div>}
        <label className="block cursor-pointer text-green-700 dark:text-green-300 focus-within:ring-2">
            {ta ? 'படத்தைத் தேர்வுசெய்க' : 'Choose image'} · JPG, PNG, WebP (≤ 5 MB)
            <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={progress !== null}
                onChange={event => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) void upload(file)
                }} />
        </label>
        {progress !== null && <div role="status">{ta ? 'பதிவேற்றப்படுகிறது' : 'Uploading'} {progress}%</div>}
    </div>
}
