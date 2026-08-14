import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Search, Undo2 } from 'lucide-react'
import type { Conversation, Platform } from '@/types'
import { applyIdentityMap, mergeConversations, platformLabel } from '@/lib/parse/merge'

interface Entry {
  conv: Conversation
  /** originals, kept so a merge can be undone */
  mergedFrom?: Conversation[]
}

type Slot = 'p0' | 'p1' | 'separate'
type SortKey = 'default' | 'most' | 'fewest' | 'az'
type PlatformFilter = 'all' | Platform

interface Person {
  name: string
  isYou: boolean
}

const PLATFORM_FILTERS: [PlatformFilter, string][] = [
  ['all', 'All'],
  ['instagram', 'Instagram'],
  ['whatsapp', 'WhatsApp'],
  ['merged', 'Combined'],
]

function PlatformBadge({ platform }: { platform: Platform }) {
  return (
    <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[#a1a1ab]">
      {platformLabel(platform)}
    </span>
  )
}

function distinctSenders(convs: Conversation[]): string[] {
  const out: string[] = []
  for (const c of convs)
    for (const p of c.participants) if (!out.includes(p)) out.push(p)
  return out
}

function senderPlatforms(convs: Conversation[], sender: string): Platform[] {
  const out = new Set<Platform>()
  for (const c of convs) if (c.participants.includes(sender)) out.add(c.platform)
  return [...out]
}

/**
 * Session setup: review the parsed conversations, optionally combine threads
 * (same chat split across files, or continued on another platform) with a
 * manual identity map, then continue to the dashboard.
 *
 * The action bar is sticky — exports can contain hundreds of threads, so
 * Combine/Continue must be reachable without scrolling.
 */
export default function SessionSetup({
  conversations,
  onContinue,
  onBack,
}: {
  conversations: Conversation[]
  onContinue: (convs: Conversation[]) => void
  onBack: () => void
}) {
  const [entries, setEntries] = useState<Entry[]>(() => conversations.map((conv) => ({ conv })))
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [combining, setCombining] = useState(false)
  const [assignments, setAssignments] = useState<Record<string, Slot>>({})
  const [persons, setPersons] = useState<[Person, Person]>([
    { name: '', isYou: false },
    { name: '', isYou: false },
  ])
  const [title, setTitle] = useState('')
  const [query, setQuery] = useState('')
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all')
  const [sortKey, setSortKey] = useState<SortKey>('default')

  // auto-suggest: unmerged threads with identical participant sets are likely
  // the same chat exported in several files — still needs user confirmation
  const suggestions = useMemo(() => {
    const byParticipants = new Map<string, string[]>()
    for (const e of entries) {
      if (e.mergedFrom) continue
      const key = [...e.conv.participants].sort().join('')
      byParticipants.set(key, [...(byParticipants.get(key) ?? []), e.conv.id])
    }
    return [...byParticipants.values()].filter((ids) => ids.length > 1)
  }, [entries])

  // view-only filtering/sorting: selection and the underlying entry order
  // (merged chats first) are unaffected
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = entries
    if (platformFilter !== 'all') list = list.filter((e) => e.conv.platform === platformFilter)
    if (q) {
      list = list.filter(
        (e) =>
          e.conv.title.toLowerCase().includes(q) ||
          e.conv.participants.some((p) => p.toLowerCase().includes(q)),
      )
    }
    if (sortKey === 'default') return list
    return [...list].sort((a, b) =>
      sortKey === 'az'
        ? a.conv.title.localeCompare(b.conv.title)
        : sortKey === 'fewest'
          ? a.conv.messages.length - b.conv.messages.length
          : b.conv.messages.length - a.conv.messages.length,
    )
  }, [entries, query, platformFilter, sortKey])

  const selectedConvs = entries.filter((e) => selected.has(e.conv.id)).map((e) => e.conv)
  const senders = combining ? distinctSenders(selectedConvs) : []

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function openCombine() {
    const convs = entries.filter((e) => selected.has(e.conv.id)).map((e) => e.conv)
    const next: Record<string, Slot> = {}
    for (const s of distinctSenders(convs)) next[s] = 'separate'
    setAssignments(next)
    setPersons([{ name: '', isYou: false }, { name: '', isYou: false }])
    setTitle(convs[0]?.title ?? 'Combined chat')
    setCombining(true)
  }

  function assign(sender: string, slot: Slot) {
    setAssignments((prev) => ({ ...prev, [sender]: slot }))
    // prefill the person's name with the first sender assigned to them
    if (slot !== 'separate') {
      const i = slot === 'p0' ? 0 : 1
      setPersons((prev) => {
        if (prev[i].name) return prev
        const next: [Person, Person] = [{ ...prev[0] }, { ...prev[1] }]
        next[i].name = sender
        return next
      })
    }
  }

  function confirmCombine() {
    const convs = entries.filter((e) => selected.has(e.conv.id)).map((e) => e.conv)
    const mapping: Record<string, string> = {}
    for (const [sender, slot] of Object.entries(assignments)) {
      if (slot === 'separate') continue
      const p = persons[slot === 'p0' ? 0 : 1]
      mapping[sender] = p.isYou ? 'You' : p.name.trim() || sender
    }
    const merged = mergeConversations(
      convs.map((c) => applyIdentityMap(c, mapping)),
      title.trim() || convs[0].title,
    )
    // prepend: the fresh combined chat lands at the top of the list and
    // becomes the dashboard's default selection, then advance straight to
    // the next step (this screen unmounts on continue)
    const next: Entry[] = [
      { conv: merged, mergedFrom: convs },
      ...entries.filter((e) => !selected.has(e.conv.id)),
    ]
    onContinue(next.map((e) => e.conv))
  }

  function undoMerge(id: string) {
    setEntries((prev) => {
      const entry = prev.find((e) => e.conv.id === id)
      if (!entry?.mergedFrom) return prev
      return [
        ...prev.filter((e) => e.conv.id !== id),
        ...entry.mergedFrom.map((conv) => ({ conv })),
      ]
    })
  }

  return (
    <div className="grain min-h-[100dvh]">
      {/* sticky action bar — always reachable, no matter how long the list is */}
      <header className="sticky top-0 z-10 border-b border-white/[0.07] bg-[#0b0b0f]/95">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-3 px-4 py-3">
          <button onClick={onBack} className="btn btn-secondary !px-3 !py-1.5 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} /> Back
          </button>
          <h1 className="text-sm font-bold tracking-tight text-[#f2f2f5]">
            {combining ? 'Match the people' : 'Your conversations'}
          </h1>
          <div className="ml-auto flex items-center gap-2">
            {combining ? (
              <>
                <button onClick={() => setCombining(false)} className="btn btn-secondary !px-3.5 !py-1.5 text-xs">
                  Cancel
                </button>
                <button onClick={confirmCombine} className="btn btn-primary !px-3.5 !py-1.5 text-xs">
                  Create combined chat <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={openCombine}
                  disabled={selected.size < 2}
                  className="btn btn-secondary !px-3.5 !py-1.5 text-xs disabled:opacity-50"
                >
                  Combine selected ({selected.size})
                </button>
                <button
                  onClick={() => {
                    // selecting 2+ chats only makes sense as an intent to
                    // combine — jump straight into the combine flow
                    if (selected.size >= 2) openCombine()
                    else onContinue(entries.map((e) => e.conv))
                  }}
                  className="btn btn-primary !px-3.5 !py-1.5 text-xs"
                >
                  Continue <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        <p className="text-sm leading-relaxed text-[#a1a1ab]">
          {combining
            ? 'Match the names to the people behind them. The same person on two platforms should share one slot — their stats merge into a single combined report.'
            : 'We found these chats in your export. If the same conversation is split across files or platforms, select it and combine it first.'}
        </p>

        {!combining && suggestions.length > 0 && (
          <div className="mt-6 rounded-xl border border-[#8b7cf5]/25 bg-[#8b7cf5]/[0.07] px-4 py-3 text-xs leading-relaxed text-[#c9c2f5]">
            <p className="font-semibold">These threads have identical participants — probably the same chat split across files.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {suggestions.map((ids, i) => (
                <button
                  key={i}
                  onClick={() => setSelected(new Set(ids))}
                  className="btn btn-secondary !px-3 !py-1.5 text-xs"
                >
                  Select {ids.length} matching threads
                </button>
              ))}
            </div>
          </div>
        )}

        {!combining && (
          <>
            {/* search / filter / sort toolbar */}
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 sm:min-w-48">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#63636e]" strokeWidth={1.75} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by chat or person…"
                  className="w-full rounded-lg border border-white/[0.09] bg-white/[0.04] py-1.5 pl-9 pr-3 text-sm text-[#f2f2f5] outline-none placeholder:text-[#4a4a55] focus:border-[#8b7cf5]"
                />
              </div>
              <div className="flex gap-1.5">
                {PLATFORM_FILTERS.map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => setPlatformFilter(value)}
                    className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                      platformFilter === value
                        ? 'border-[#8b7cf5] bg-[#8b7cf5]/[0.15] text-[#d9d4fb]'
                        : 'border-white/[0.09] text-[#63636e] hover:border-white/[0.2]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <select
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className="rounded-lg border border-white/[0.09] bg-[#121218] px-3 py-1.5 text-xs text-[#a1a1ab] outline-none focus:border-[#8b7cf5]"
              >
                <option value="default">Newest first</option>
                <option value="most">Most messages</option>
                <option value="fewest">Fewest messages</option>
                <option value="az">A–Z</option>
              </select>
            </div>

            <div className="mt-4 space-y-3">
              {visible.length === 0 && (
                <p className="rounded-2xl border border-white/[0.09] bg-[#121218] px-4 py-6 text-center text-sm text-[#63636e]">
                  No chats match that search.
                </p>
              )}
              {visible.map(({ conv, mergedFrom }) => {
                const active = selected.has(conv.id)
                return (
                  <div
                    key={conv.id}
                    className={`flex w-full items-center gap-4 rounded-2xl border px-4 py-3.5 text-left transition-all duration-150 ${
                      active
                        ? 'border-[#8b7cf5] bg-[#8b7cf5]/[0.08]'
                        : 'border-white/[0.09] bg-[#121218]'
                    }`}
                  >
                    <button onClick={() => toggle(conv.id)} className="flex min-w-0 flex-1 items-center gap-4">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] ${
                          active ? 'border-[#8b7cf5] bg-[#8b7cf5] text-white' : 'border-white/[0.16]'
                        }`}
                      >
                        {active ? '✓' : ''}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[#f2f2f5]">{conv.title}</span>
                          <PlatformBadge platform={conv.platform} />
                        </span>
                        <span className="block truncate text-xs text-[#63636e]">
                          {conv.participants.join(', ')} · {conv.messages.length.toLocaleString()} messages
                          {mergedFrom && ` · combined from ${mergedFrom.length} chats`}
                        </span>
                      </span>
                    </button>
                    {mergedFrom && (
                      <button
                        onClick={() => undoMerge(conv.id)}
                        className="btn btn-secondary !px-2.5 !py-1 shrink-0 text-[11px]"
                        title="Split back into the original chats"
                      >
                        <Undo2 className="h-3 w-3" strokeWidth={1.75} /> Undo
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </>
        )}

        {combining && (
          <>
            <div className="mt-6 space-y-3">
              {senders.map((sender) => {
                const slot = assignments[sender] ?? 'separate'
                return (
                  <div
                    key={sender}
                    className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.09] bg-[#121218] px-4 py-3"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="truncate text-sm font-semibold text-[#f2f2f5]">{sender}</span>
                      {senderPlatforms(selectedConvs, sender).map((p) => (
                        <PlatformBadge key={p} platform={p} />
                      ))}
                    </span>
                    <span className="flex gap-1.5">
                      {(
                        [
                          ['p0', persons[0].name.trim() || 'Person 1'],
                          ['p1', persons[1].name.trim() || 'Person 2'],
                          ['separate', 'Keep separate'],
                        ] as [Slot, string][]
                      ).map(([value, label]) => (
                        <button
                          key={value}
                          onClick={() => assign(sender, value)}
                          className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                            slot === value
                              ? 'border-[#8b7cf5] bg-[#8b7cf5]/[0.15] text-[#d9d4fb]'
                              : 'border-white/[0.09] text-[#63636e] hover:border-white/[0.2]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {persons.map((p, i) => {
                const used = Object.values(assignments).includes(i === 0 ? 'p0' : 'p1')
                return (
                  <div
                    key={i}
                    className={`rounded-2xl border px-4 py-3.5 ${
                      used ? 'border-[#8b7cf5]/40 bg-[#8b7cf5]/[0.05]' : 'border-white/[0.09] bg-[#121218]'
                    }`}
                  >
                    <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
                      Person {i + 1}
                    </p>
                    <input
                      value={p.name}
                      onChange={(e) =>
                        setPersons((prev) => {
                          const next: [Person, Person] = [{ ...prev[0] }, { ...prev[1] }]
                          next[i].name = e.target.value
                          return next
                        })
                      }
                      placeholder={`Person ${i + 1} name`}
                      className="mt-2 w-full rounded-lg border border-white/[0.09] bg-white/[0.04] px-3 py-1.5 text-sm text-[#f2f2f5] outline-none placeholder:text-[#4a4a55] focus:border-[#8b7cf5]"
                    />
                    <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-[#a1a1ab]">
                      <input
                        type="checkbox"
                        checked={p.isYou}
                        onChange={(e) =>
                          setPersons((prev) => {
                            const next: [Person, Person] = [{ ...prev[0] }, { ...prev[1] }]
                            next[i].isYou = e.target.checked
                            if (e.target.checked) next[1 - i].isYou = false
                            return next
                          })
                        }
                        className="accent-[#8b7cf5]"
                      />
                      This is you {p.isYou && <span className="text-[#63636e]">(shown as “You” in the report)</span>}
                    </label>
                  </div>
                )
              })}
            </div>

            <div className="mt-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">
                Combined chat title
              </p>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-2 w-full rounded-lg border border-white/[0.09] bg-white/[0.04] px-3 py-1.5 text-sm text-[#f2f2f5] outline-none placeholder:text-[#4a4a55] focus:border-[#8b7cf5]"
              />
            </div>
          </>
        )}
      </main>
    </div>
  )
}
