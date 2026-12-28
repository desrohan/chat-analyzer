import { useEffect, useState, type ComponentType } from 'react'
import { ArrowLeft, BookOpen, CornerDownLeft, FileDown, Gift, MapPinned, MessageCircleQuestion, MessagesSquare } from 'lucide-react'
import type { Conversation } from '@/types'
import { QUICK_PRESETS } from '@/lib/ask/presets'
import { sendToAsk } from '@/lib/ask/events'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'

const ITEM =
  'gap-3 rounded-lg px-3 py-2.5 text-[13.5px] text-[#c9c9d1] data-[selected=true]:bg-white/[0.06] data-[selected=true]:text-[#f2f2f5] [&_svg]:text-[#63636e] data-[selected=true]:[&_svg]:text-[#c7bdfc]'
const GROUP = '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:text-[#63636e]'

export function CommandMenu({
  open,
  onOpenChange,
  nav,
  conversations,
  currentId,
  askOn,
  onConversation,
  onExport,
  onReset,
  onGuide,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  nav: { id: string; label: string; icon: ComponentType<{ className?: string; strokeWidth?: number }> }[]
  conversations: Conversation[]
  currentId: string
  askOn: boolean
  onConversation: (id: string) => void
  onExport: () => void
  onReset: () => void
  onGuide: () => void
}) {
  const [query, setQuery] = useState('')

  // ⌘K / Ctrl+K anywhere on the dashboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  const run = (fn: () => void) => {
    onOpenChange(false)
    setQuery('')
    // let the dialog close before scrolling or opening anything else
    setTimeout(fn, 60)
  }
  const jump = (id: string) => run(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }))

  return (
    <CommandDialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) setQuery('')
      }}
      title="Command menu"
      description="Jump to a section, switch chats, or ask a question"
      showCloseButton={false}
      className="top-[18%] translate-y-0 rounded-2xl border border-white/[0.09] bg-[#121218] text-[#f2f2f5] shadow-[0_24px_80px_rgba(0,0,0,0.6)] sm:max-w-[560px]"
    >
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder={askOn ? 'Jump to a section, or type a question for your chat' : 'Jump to a section'}
        className="text-[15px] text-[#f2f2f5] placeholder:text-[#4a4a55]"
      />
      <CommandList className="max-h-[380px] px-1.5 pb-2 [&_[data-slot=command-input-wrapper]]:border-white/[0.07]">
        {!(askOn && query.trim().length > 2) && (
          <CommandEmpty className="py-8 text-center text-sm text-[#63636e]">Nothing matches.</CommandEmpty>
        )}

        {askOn && query.trim().length > 2 && (
          <CommandGroup heading="Ask your chat" className={GROUP} forceMount>
            <CommandItem
              forceMount
              value={`ask-free ${query}`}
              onSelect={() => run(() => sendToAsk({ text: query.trim() }))}
              className={ITEM}
            >
              <MessageCircleQuestion strokeWidth={1.75} />
              <span className="truncate">
                Ask: <span className="text-[#f2f2f5]">{query.trim()}</span>
              </span>
              <CornerDownLeft className="ml-auto !h-3.5 !w-3.5" strokeWidth={1.75} />
            </CommandItem>
          </CommandGroup>
        )}

        <CommandGroup heading="Jump to" className={GROUP}>
          {nav.map((n) => (
            <CommandItem key={n.id} value={`jump ${n.label}`} onSelect={() => jump(n.id)} className={ITEM}>
              <n.icon strokeWidth={1.75} />
              {n.label}
            </CommandItem>
          ))}
        </CommandGroup>

        {askOn && (
          <CommandGroup heading="Questions" className={GROUP}>
            <CommandItem value="gift finder present birthday" onSelect={() => run(() => sendToAsk({ preset: 'gift' }))} className={ITEM}>
              <Gift strokeWidth={1.75} /> Find a gift
            </CommandItem>
            <CommandItem value="trip planner travel" onSelect={() => run(() => sendToAsk({ preset: 'trip' }))} className={ITEM}>
              <MapPinned strokeWidth={1.75} /> Plan a trip
            </CommandItem>
            {QUICK_PRESETS.map((p) => (
              <CommandItem key={p.id} value={`question ${p.title}`} onSelect={() => run(() => sendToAsk({ preset: p.id }))} className={ITEM}>
                <MessageCircleQuestion strokeWidth={1.75} /> {p.title}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {conversations.length > 1 && (
          <CommandGroup heading="Switch chat" className={GROUP}>
            {conversations.map((c) => (
              <CommandItem
                key={c.id}
                value={`chat ${c.title} ${c.id}`}
                onSelect={() => run(() => onConversation(c.id))}
                className={ITEM}
              >
                <MessagesSquare strokeWidth={1.75} />
                <span className="truncate">{c.title}</span>
                <span className="tnum ml-auto text-xs text-[#4a4a55]">
                  {c.id === currentId ? 'Open' : `${c.messages.length.toLocaleString()} messages`}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        <CommandSeparator className="my-1.5 bg-white/[0.06]" />
        <CommandGroup className={GROUP}>
          <CommandItem value="export pdf download" onSelect={() => run(onExport)} className={ITEM}>
            <FileDown strokeWidth={1.75} /> Export PDF
          </CommandItem>
          <CommandItem value="export guide help" onSelect={() => run(onGuide)} className={ITEM}>
            <BookOpen strokeWidth={1.75} /> Export guide
          </CommandItem>
          <CommandItem value="new analysis start over" onSelect={() => run(onReset)} className={ITEM}>
            <ArrowLeft strokeWidth={1.75} /> New analysis
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
