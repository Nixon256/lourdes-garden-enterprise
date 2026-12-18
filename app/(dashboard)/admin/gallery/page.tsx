'use client'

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
