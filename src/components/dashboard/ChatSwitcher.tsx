import { BookOpen, Check, ChevronsUpDown, FileDown, Plus } from 'lucide-react'
import type { Conversation, Platform } from '@/types'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { AvatarStack } from '@/components/dashboard/Avatar'

const PLATFORM: Record<Platform, string> = {
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  merged: 'Instagram + WhatsApp',
}

const ITEM =
  'gap-3 rounded-lg px-2.5 py-2 text-[13.5px] text-[#d4d4d8] focus:bg-white/[0.06] focus:text-[#fafafa] data-[highlighted]:bg-white/[0.06] data-[highlighted]:text-[#fafafa]'

/** App-bar menu: switch chats, start over, or open the export guide. */
export function ChatSwitcher({
  conversations,
  currentId,
  onSelect,
  onExport,
  onReset,
  onGuide,
}: {
  conversations: Conversation[]
  currentId: string
  onSelect: (id: string) => void
  onExport: () => void
  onReset: () => void
  onGuide: () => void
}) {
  const conv = conversations.find((c) => c.id === currentId) ?? conversations[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Switch chat"
        className="flex h-9 min-w-0 max-w-[240px] items-center gap-2 rounded-lg px-2 text-[13.5px] font-medium text-[#fafafa] outline-none transition-colors hover:bg-white/[0.05] focus-visible:ring-2 focus-visible:ring-[#8b7cf5] data-[state=open]:bg-white/[0.06]"
      >
        <AvatarStack names={conv.participants} size={22} max={3} />
        <span className="truncate">{conv.title}</span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-[#71717a]" strokeWidth={1.75} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-[300px] rounded-xl border border-white/[0.08] bg-[#18181b] p-1.5 text-[#fafafa] shadow-[0_20px_50px_-10px_rgba(0,0,0,0.8)]"
      >
        <DropdownMenuLabel className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-normal text-[#71717a]">
          {conversations.length === 1 ? 'Your chat' : `Your chats (${conversations.length})`}
        </DropdownMenuLabel>
        <div className="max-h-[50vh] overflow-y-auto">
          {conversations.map((c) => (
            <DropdownMenuItem key={c.id} onSelect={() => onSelect(c.id)} className={ITEM}>
              <AvatarStack names={c.participants} size={24} max={2} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{c.title}</span>
                <span className="tnum block truncate text-[11.5px] text-[#71717a]">
                  {PLATFORM[c.platform]} · {c.messages.length.toLocaleString()} messages
                </span>
              </span>
              {c.id === conv.id && <Check className="h-4 w-4 shrink-0 text-[#c7bdfc]" strokeWidth={2} />}
            </DropdownMenuItem>
          ))}
        </div>
        <DropdownMenuSeparator className="my-1.5 bg-white/[0.06]" />
        <DropdownMenuItem onSelect={onExport} className={ITEM}>
          <FileDown className="h-4 w-4 text-[#71717a]" strokeWidth={1.75} /> Download PDF report
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onReset} className={ITEM}>
          <Plus className="h-4 w-4 text-[#71717a]" strokeWidth={1.75} /> New analysis
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onGuide} className={ITEM}>
          <BookOpen className="h-4 w-4 text-[#71717a]" strokeWidth={1.75} /> Export guide
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
