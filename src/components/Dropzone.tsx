import { useRef, useState } from 'react'
import { FolderOpen, UploadCloud } from 'lucide-react'
import type { IngestProgress } from '@/lib/parse/ingest'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

interface Props {
  busy: boolean
  progress?: IngestProgress | null
  onFiles: (files: FileList) => void
}

const PHASE_LABELS: Record<IngestProgress['phase'], string> = {
  zip: 'Opening archives',
  scan: 'Reading message files',
  parse: 'Parsing conversations',
}

export default function Dropzone({ busy, progress, onFiles }: Props) {
  const [active, setActive] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)
  const pct =
    progress && progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0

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
      {!busy && (
        <UploadCloud className="h-7 w-7 text-[#8b7cf5]" strokeWidth={1.5} />
      )}
      {busy ? (
        <div className="w-full max-w-sm">
          <p className="text-base font-semibold text-[#f2f2f5]">Parsing your chats</p>
          <Progress value={progress ? pct : null} className="mt-4 h-1.5 bg-white/[0.08] [&>div]:bg-[#8b7cf5]" />
          <p className="mt-2 truncate text-xs text-[#63636e]">
            {progress
              ? `${PHASE_LABELS[progress.phase]} (${progress.current}/${progress.total}) — ${progress.label}`
              : 'Getting started…'}
          </p>
        </div>
      ) : (
        <div>
          <p className="text-base font-semibold text-[#f2f2f5]">Drop your export here</p>
          <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#63636e]">
            Instagram export .zip, loose message_*.json files, a WhatsApp chat .txt, or a whole folder.
            Detected automatically, parsed in your browser, never uploaded.
          </p>
        </div>
      )}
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
