'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
    Plus,
    Search,
    Edit,
    Trash2,
    Package,
    Loader2,
    ChevronLeft,
    ChevronRight
} from 'lucide-react'
import { toast } from 'react-hot-toast'
import Header from '@/components/layout/Header'
import { useLanguageStore } from '@/lib/store/useLanguageStore'

interface Product {
    id: string
    name: string
    nameTa?: string | null
    sku: string
    basePrice: number
    retailPrice: number
    status: string
    isOrganic: boolean
    isFeatured: boolean
    primaryImage: string | null
    category: {
        name: string
        nameEn?: string | null
        nameTa?: string | null
    }
    inventory: {
        currentStock: number
    }[]
}

const COPY = {
    en: {
        title: 'Manage Products', add: 'Add Product', search: 'Search by product name or SKU...',
        filter: 'Filter by status', all: 'All statuses', showing: (n: number, total: number) => `Showing ${n} of ${total} products`,
        empty: 'No products found', adjust: 'Try adjusting your search or status filter',
        first: 'Get started by adding your first product', product: 'Product', sku: 'SKU', category: 'Category',
        price: 'Price', stock: 'Stock', status: 'Status', actions: 'Actions', organic: 'Organic', featured: 'Featured',
        base: 'Base', edit: 'Edit', delete: 'Delete', deleteTitle: 'Delete Product',
        irreversible: 'This action cannot be undone',
        confirm: 'Are you sure you want to delete this product? It will be permanently removed from the catalog.',
        cancel: 'Cancel', deleting: 'Deleting...', previous: 'Previous', next: 'Next',
        page: (n: number, total: number) => `Page ${n} of ${total}`, loadError: 'Failed to load products',
        deleteError: 'Failed to delete product', deleted: 'Product deleted successfully',
        statuses: { ACTIVE: 'Active', DRAFT: 'Draft', OUT_OF_STOCK: 'Out of stock', DISCONTINUED: 'Discontinued' },
    },
    ta: {
        title: 'தயாரிப்பு மேலாண்மை', add: 'தயாரிப்பைச் சேர்க்கவும்', search: 'தயாரிப்பின் பெயர் அல்லது SKU மூலம் தேடவும்...',
        filter: 'நிலையின் அடிப்படையில் வடிகட்டவும்', all: 'அனைத்து நிலைகளும்', showing: (n: number, total: number) => `${total} தயாரிப்புகளில் ${n} காட்டப்படுகின்றன`,
        empty: 'தயாரிப்புகள் கிடைக்கவில்லை', adjust: 'தேடல் அல்லது நிலை வடிகட்டியை மாற்றிப் பார்க்கவும்',
        first: 'உங்கள் முதல் தயாரிப்பைச் சேர்க்கவும்', product: 'தயாரிப்பு', sku: 'SKU', category: 'வகை',
        price: 'விலை', stock: 'இருப்பு', status: 'நிலை', actions: 'செயல்கள்', organic: 'இயற்கை', featured: 'சிறப்புத் தயாரிப்பு',
        base: 'அடிப்படை விலை', edit: 'திருத்து', delete: 'நீக்கு', deleteTitle: 'தயாரிப்பை நீக்கவும்',
        irreversible: 'இந்தச் செயலைச் செயல்தவிர்க்க முடியாது',
        confirm: 'இந்தத் தயாரிப்பை நீக்க விரும்புகிறீர்களா? இது தயாரிப்புப் பட்டியலிலிருந்து நிரந்தரமாக நீக்கப்படும்.',
        cancel: 'ரத்து செய்', deleting: 'நீக்கப்படுகிறது...', previous: 'முந்தையது', next: 'அடுத்தது',
        page: (n: number, total: number) => `பக்கம் ${n} / ${total}`, loadError: 'தயாரிப்புகளைப் பெற முடியவில்லை',
        deleteError: 'தயாரிப்பை நீக்க முடியவில்லை', deleted: 'தயாரிப்பு வெற்றிகரமாக நீக்கப்பட்டது',
        statuses: { ACTIVE: 'செயலில் உள்ளது', DRAFT: 'வரைவு', OUT_OF_STOCK: 'இருப்பு இல்லை', DISCONTINUED: 'நிறுத்தப்பட்டது' },
    },
}

type ProductStatus = keyof typeof COPY.en.statuses
const STATUSES: ProductStatus[] = ['ACTIVE', 'DRAFT', 'OUT_OF_STOCK', 'DISCONTINUED']

export default function ProductsPage() {
    const language = useLanguageStore((state) => state.language)
    const [mounted, setMounted] = useState(false)
    useEffect(() => { setMounted(true) }, [])
    const isTamil = mounted && language === 'ta'
    const t = isTamil ? COPY.ta : COPY.en
    const [status, setStatus] = useState('')
    const productName = (product: Product) => isTamil ? product.nameTa?.trim() || product.name : product.name
    const categoryName = (product: Product) => isTamil
        ? product.category.nameTa?.trim() || product.category.name
        : product.category.nameEn?.trim() || product.category.name

    const [products, setProducts] = useState<Product[]>([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)
    const [totalPages, setTotalPages] = useState(1)
    const [total, setTotal] = useState(0)
    const [productToDelete, setProductToDelete] = useState<string | null>(null)
    const [deleting, setDeleting] = useState(false)

    useEffect(() => {
        fetchProducts()
    }, [page, search, status])

    const fetchProducts = async () => {
        setLoading(true)
        try {
            const params = new URLSearchParams({
                page: page.toString(),
                limit: '10',
                ...(search && { search }),
                ...(status && { status }),
            })

            const res = await fetch(`/api/products?${params}`)
            const data = await res.json()

            if (res.ok) {
                setProducts(data.products)
                setTotal(data.pagination.total)
                setTotalPages(data.pagination.totalPages)
            } else {
                toast.error(t.loadError)
            }
        } catch (error) {
            toast.error(t.loadError)
        } finally {
            setLoading(false)
        }
    }

    const handleSearch = (value: string) => {
        setSearch(value)
        setPage(1) // Reset to first page on search
    }

    const handleDelete = (id: string) => {
        setProductToDelete(id)
    }

    const confirmDelete = async () => {
        if (!productToDelete) return

        setDeleting(true)
        try {
            const res = await fetch(`/api/products/${productToDelete}`, {
                method: 'DELETE',
            })

            if (res.ok) {
                toast.success(t.deleted)
                if (products.length === 1 && page > 1) setPage(page - 1)
                else fetchProducts()
            } else {
                toast.error(t.deleteError)
            }
        } catch (error) {
            toast.error(t.deleteError)
        } finally {
            setDeleting(false)
            setProductToDelete(null)
        }
    }

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
            <Header />

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">{t.title}</h1>
                    <Link href="/admin/products/new" className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition">
                        <Plus className="w-5 h-5" />{t.add}
                    </Link>
                </div>
                {/* Search & Filters */}
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4 mb-6">
                    <div className="flex flex-col sm:flex-row gap-4">
                        {/* Search */}
                        <div className="flex-1 relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-gray-500" />
                            <input
                                type="text"
                                placeholder={t.search}
                                aria-label={t.search}
                                value={search}
                                onChange={(e) => handleSearch(e.target.value)}
                                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 focus:ring-2 focus:ring-green-500 focus:border-transparent text-gray-900 dark:text-gray-100 dark:placeholder:text-gray-400"
                            />
                        </div>

                        {/* Filter by product status */}
                        <select
                            aria-label={t.filter}
                            value={status}
                            onChange={(e) => { setStatus(e.target.value); setPage(1) }}
                            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-green-500"
                        >
                            <option value="">{t.all}</option>
                            {STATUSES.map((value) => (
                                <option key={value} value={value}>{t.statuses[value]}</option>
                            ))}
                        </select>
                    </div>

                    {/* Results count */}
                    <div className="mt-3 text-sm text-gray-600 dark:text-gray-300">
                        {t.showing(products.length, total)}
                    </div>
                </div>

                {/* Products Table */}
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
                    {loading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-green-600 dark:text-green-400" />
                        </div>
                    ) : products.length === 0 ? (
                        <div className="text-center py-12">
                            <Package className="w-16 h-16 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
                            <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">{t.empty}</h3>
                            <p className="text-gray-600 dark:text-gray-300 mb-4">
                                {search || status ? t.adjust : t.first}
                            </p>
                            <Link
                                href="/admin/products/new"
                                className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
                            >
                                <Plus className="w-5 h-5" />
                                {t.add}
                            </Link>
                        </div>
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                                        <tr>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                                {t.product}
                                            </th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                                {t.sku}
                                            </th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                                {t.category}
                                            </th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                                {t.price}
                                            </th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                                {t.stock}
                                            </th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                                {t.status}
                                            </th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                                {t.actions}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                                        {products.map((product) => (
                                            <tr key={product.id} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition">
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="flex items-center">
                                                        <div className="flex-shrink-0 h-10 w-10 bg-gray-200 dark:bg-gray-700 rounded overflow-hidden relative flex items-center justify-center">
                                                            {product.primaryImage ? (
                                                                <Image
                                                                    src={product.primaryImage}
                                                                    alt={productName(product)}
                                                                    fill
                                                                    className="object-cover"
                                                                />
                                                            ) : (
                                                                <Package className="w-6 h-6 text-gray-500 dark:text-gray-400" />
                                                            )}
                                                        </div>
                                                        <div className="ml-4">
                                                            <div className="text-sm font-medium text-gray-900 dark:text-gray-100">{productName(product)}</div>
                                                            <div className="text-xs text-gray-500 dark:text-gray-400 flex gap-2 mt-1">
                                                                {product.isOrganic && (
                                                                    <span className="px-2 py-0.5 bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 rounded">
                                                                        {t.organic}
                                                                    </span>
                                                                )}
                                                                {product.isFeatured && (
                                                                    <span className="px-2 py-0.5 bg-yellow-100 dark:bg-yellow-900/50 text-yellow-700 dark:text-yellow-200 rounded">
                                                                        {t.featured}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                                    {product.sku}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-300">
                                                    {categoryName(product)}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                                        ₹{product.retailPrice}
                                                    </div>
                                                    <div className="text-xs text-gray-500 dark:text-gray-400">
                                                        {t.base}: ₹{product.basePrice}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                                                    {product.inventory[0]?.currentStock || 0}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <span
                                                        className={`px-2 py-1 text-xs font-medium rounded-full ${product.status === 'ACTIVE'
                                                            ? 'bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-200'
                                                            : product.status === 'DRAFT'
                                                                ? 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200'
                                                                : 'bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200'
                                                            }`}
                                                    >
                                                        {t.statuses[product.status as ProductStatus] || product.status}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Link
                                                            href={`/admin/products/${product.id}/edit`}
                                                            className="text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition"
                                                            title={t.edit}
                                                            aria-label={t.edit}
                                                        >
                                                            <Edit className="w-5 h-5" />
                                                        </Link>
                                                        <button
                                                            onClick={() => handleDelete(product.id)}
                                                            className="text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition"
                                                            title={t.delete}
                                                            aria-label={t.delete}
                                                        >
                                                            <Trash2 className="w-5 h-5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* Delete Confirmation Modal */}
                            {productToDelete && (
                                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
                                    <div className="bg-white dark:bg-gray-800 rounded-lg max-w-md w-full p-6">
                                        <div className="flex items-center gap-3 mb-4">
                                            <div className="bg-red-100 dark:bg-red-900/50 w-12 h-12 rounded-full flex items-center justify-center">
                                                <Trash2 className="w-6 h-6 text-red-600 dark:text-red-400" />
                                            </div>
                                            <div>
                                                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{t.deleteTitle}</h3>
                                                <p className="text-sm text-gray-600 dark:text-gray-300">{t.irreversible}</p>
                                            </div>
                                        </div>

                                        <p className="text-gray-700 dark:text-gray-200 mb-6">
                                            {t.confirm}
                                        </p>

                                        <div className="flex gap-3">
                                            <button
                                                onClick={() => setProductToDelete(null)}
                                                disabled={deleting}
                                                className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                                            >
                                                {t.cancel}
                                            </button>
                                            <button
                                                onClick={confirmDelete}
                                                disabled={deleting}
                                                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 transition"
                                            >
                                                {deleting ? (
                                                    <>
                                                        <Loader2 className="w-5 h-5 animate-spin" />
                                                        {t.deleting}
                                                    </>
                                                ) : (
                                                    <>
                                                        <Trash2 className="w-5 h-5" />
                                                        {t.delete}
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Pagination */}
                            {totalPages > 1 && (
                                <div className="bg-gray-50 dark:bg-gray-900 px-6 py-4 border-t border-gray-200 dark:border-gray-700">
                                    <div className="flex items-center justify-between">
                                        <div className="text-sm text-gray-700 dark:text-gray-200">
                                            {t.page(page, totalPages)}
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setPage(Math.max(1, page - 1))}
                                                disabled={page === 1}
                                                className="flex items-center gap-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-white dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition text-gray-700 dark:text-gray-200"
                                            >
                                                <ChevronLeft className="w-4 h-4" />
                                                {t.previous}
                                            </button>
                                            <button
                                                onClick={() => setPage(Math.min(totalPages, page + 1))}
                                                disabled={page === totalPages}
                                                className="flex items-center gap-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg hover:bg-white dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition text-gray-700 dark:text-gray-200"
                                            >
                                                {t.next}
                                                <ChevronRight className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    )
}
