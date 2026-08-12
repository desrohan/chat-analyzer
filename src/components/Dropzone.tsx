import { useRef, useState } from 'react'
import { FolderOpen, Loader2, UploadCloud } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props {
  busy: boolean
  onFiles: (files: FileList) => void
}

export default function Dropzone({ busy, onFiles }: Props) {
  const [active, setActive] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setActive(true)
      }}
      onDragLeave={() => setActive(false)}
      onDrop={(e) => {
        e.preventDefault()
        setActive(false)
        if (e.dataTransfer.files.length > 0) onFiles(e.dataTransfer.files)
      }}
      className={cn(
        'surface interactive relative flex flex-col items-center justify-center gap-4 rounded-[20px] border-dashed px-8 py-12 text-center',
        active && 'dropzone-active',
        busy && 'pointer-events-none opacity-70',
      )}
      style={{ borderStyle: 'dashed', borderWidth: 1.5 }}
    >
      {busy ? (
        <Loader2 className="h-7 w-7 animate-spin text-[#8b7cf5]" strokeWidth={1.75} />
      ) : (
        <UploadCloud className="h-7 w-7 text-[#8b7cf5]" strokeWidth={1.5} />
      )}
      <div>
        <p className="text-base font-semibold text-[#f2f2f5]">
          {busy ? 'Parsing your chats' : 'Drop your export here'}
        </p>
        <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#63636e]">
          Instagram export .zip, loose message_*.json files, a WhatsApp chat .txt, or a whole folder.
          Detected automatically, parsed in your browser, never uploaded.
        </p>
      </div>
      {!busy && (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button onClick={() => fileRef.current?.click()} className="btn btn-primary">
            Choose files
          </button>
          <button onClick={() => folderRef.current?.click()} className="btn btn-secondary">
            <FolderOpen className="h-4 w-4" strokeWidth={1.75} /> Choose folder
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        multiple
        accept=".zip,.json,.txt"
        className="hidden"
        onChange={(e) => e.target.files && onFiles(e.target.files)}
      />
      <input
        ref={folderRef}
        type="file"
        // @ts-expect-error non-standard but supported in Chromium/Firefox
        webkitdirectory=""
        multiple
        className="hidden"
        onChange={(e) => e.target.files && onFiles(e.target.files)}
      />
    </div>
  )
}
