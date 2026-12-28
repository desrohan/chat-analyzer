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
      data-active={active}
      className={cn(
        'dropzone relative rounded-2xl border border-white/[0.09] bg-[#121218] p-2 text-left',
        busy && 'pointer-events-none',
      )}
    >
      <div className="flex flex-col gap-4 rounded-[12px] border border-white/[0.05] bg-[#0f0f14] px-5 py-5 sm:flex-row sm:items-center">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#8b7cf5]/30 bg-[#8b7cf5]/10">
          <UploadCloud className="dropzone-icon h-5 w-5 text-[#c7bdfc]" strokeWidth={1.75} />
        </span>
        {busy ? (
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-[#f2f2f5]">Parsing your chats</p>
            <Progress value={progress ? pct : null} className="mt-3 h-1 bg-white/[0.08] [&>div]:bg-[#8b7cf5]" />
            <p className="mt-2 truncate text-xs text-[#63636e]">
              {progress
                ? `${PHASE_LABELS[progress.phase]} (${progress.current}/${progress.total}): ${progress.label}`
                : 'Getting started'}
            </p>
          </div>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-[#f2f2f5]">{active ? 'Let go to start' : 'Drop your export here'}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#63636e]">
                Instagram .zip or .json, WhatsApp .txt, or a whole folder. Parsed in your browser, never uploaded.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button onClick={() => fileRef.current?.click()} className="btn btn-primary !px-4 !py-2 text-[13px]">
                Choose files
              </button>
              <button
                onClick={() => folderRef.current?.click()}
                className="btn btn-secondary !px-3 !py-2 text-[13px]"
                aria-label="Choose folder"
                title="Choose a folder"
              >
                <FolderOpen className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </>
        )}
      </div>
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
