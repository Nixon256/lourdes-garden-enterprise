'use client'

import { useLanguageStore } from '@/lib/store/useLanguageStore'
import { toast } from 'react-hot-toast'
import { type Editor, useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Link from '@tiptap/extension-link'
import {
    Bold,
    Italic,
    Underline as UnderlineIcon,
    List,
    ListOrdered,
    Link as LinkIcon,
    Unlink,
    RotateCcw,
    RotateCw,
} from 'lucide-react'

interface RichTextEditorProps {
    value: string
    onChange: (value: string) => void
    placeholder?: string
}

const MenuBar = ({ editor }: { editor: Editor | null }) => {
    const ta = useLanguageStore(s => s.language === 'ta')
    if (!editor) {
        return null
    }

    const addLink = () => {
        const url = window.prompt(ta ? 'இணைய முகவரி (https://)' : 'Link URL (https://)')
        if (url) {
            if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) {
                toast.error(ta ? 'சரியான இணைய முகவரியை உள்ளிடவும்' : 'Enter a valid HTTP or HTTPS URL')
                return
            }
            editor.chain().focus().setLink({ href: url }).run()
        }
    }

    return (
        <div className="flex flex-wrap gap-1 p-2 border-b border-gray-200 bg-gray-50 dark:bg-gray-800 dark:border-gray-600 rounded-t-lg">
            <button
                type="button"
                onClick={() => editor.chain().focus().toggleBold().run()}
                disabled={!editor.can().chain().focus().toggleBold().run()}
                className={`p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition ${editor.isActive('bold') ? 'bg-gray-200 text-green-600' : 'text-gray-600 dark:text-gray-200'}`}
                title={ta ? 'தடித்த எழுத்து' : 'Bold'}
            >
                <Bold className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                disabled={!editor.can().chain().focus().toggleItalic().run()}
                className={`p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition ${editor.isActive('italic') ? 'bg-gray-200 text-green-600' : 'text-gray-600 dark:text-gray-200'}`}
                title={ta ? 'சாய்வு' : 'Italic'}
            >
                <Italic className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                className={`p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition ${editor.isActive('underline') ? 'bg-gray-200 text-green-600' : 'text-gray-600 dark:text-gray-200'}`}
                title={ta ? 'அடிக்கோடு' : 'Underline'}
            >
                <UnderlineIcon className="w-4 h-4" />
            </button>
            <div className="w-px h-6 bg-gray-300 mx-1 self-center" />
            <button
                type="button"
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={`p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition ${editor.isActive('bulletList') ? 'bg-gray-200 text-green-600' : 'text-gray-600 dark:text-gray-200'}`}
                title={ta ? 'புள்ளிப் பட்டியல்' : 'Bullet List'}
            >
                <List className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                className={`p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition ${editor.isActive('orderedList') ? 'bg-gray-200 text-green-600' : 'text-gray-600 dark:text-gray-200'}`}
                title={ta ? 'எண் பட்டியல்' : 'Ordered List'}
            >
                <ListOrdered className="w-4 h-4" />
            </button>
            <div className="w-px h-6 bg-gray-300 mx-1 self-center" />
            <button
                type="button"
                onClick={addLink}
                className={`p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition ${editor.isActive('link') ? 'bg-gray-200 text-green-600' : 'text-gray-600 dark:text-gray-200'}`}
                title={ta ? 'இணைப்பைச் சேர்' : 'Add Link'}
            >
                <LinkIcon className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => editor.chain().focus().unsetLink().run()}
                disabled={!editor.isActive('link')}
                className="p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition text-gray-600 dark:text-gray-200 disabled:opacity-50"
                title={ta ? 'இணைப்பை நீக்கு' : 'Remove Link'}
            >
                <Unlink className="w-4 h-4" />
            </button>
            <div className="flex-grow" />
            <button
                type="button"
                onClick={() => editor.chain().focus().undo().run()}
                disabled={!editor.can().chain().focus().undo().run()}
                className="p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition text-gray-600 dark:text-gray-200 disabled:opacity-50"
                title={ta ? 'செயல்தவிர்' : 'Undo'}
            >
                <RotateCcw className="w-4 h-4" />
            </button>
            <button
                type="button"
                onClick={() => editor.chain().focus().redo().run()}
                disabled={!editor.can().chain().focus().redo().run()}
                className="p-2 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition text-gray-600 dark:text-gray-200 disabled:opacity-50"
                title={ta ? 'மீண்டும் செய்' : 'Redo'}
            >
                <RotateCw className="w-4 h-4" />
            </button>
        </div>
    )
}

const RichTextEditor = ({ value, onChange, placeholder }: RichTextEditorProps) => {
    const editor = useEditor({
        extensions: [
            StarterKit.configure({ link: false, underline: false }),
            Underline,
            Link.configure({
                openOnClick: false,
                isAllowedUri: url => /^https?:\/\//i.test(url) && URL.canParse(url),
                HTMLAttributes: {
                    class: 'text-green-600 underline cursor-pointer',
                },
            }),

        ],
        content: value,
        immediatelyRender: false,
        shouldRerenderOnTransaction: true,
        onUpdate: ({ editor }) => {
            onChange(editor.getHTML())
        },
        editorProps: {
            attributes: {
                class: 'prose prose-sm sm:prose lg:prose-lg xl:prose-2xl mx-auto focus:outline-none min-h-[200px] p-4 text-gray-900 bg-white dark:bg-gray-900 dark:text-gray-100 dark:border-gray-600 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-6 [&_ol]:pl-6 rounded-b-lg border-x border-b border-gray-200',
            },
        },
    })

    return (
        <div className="w-full">
            <MenuBar editor={editor} />
            <div className="relative">
                {editor?.isEmpty && <span className="pointer-events-none absolute z-10 top-4 left-4 text-gray-500 dark:text-gray-400">{placeholder}</span>}
                <EditorContent editor={editor} />
            </div>
        </div>
    )
}

export default RichTextEditor
