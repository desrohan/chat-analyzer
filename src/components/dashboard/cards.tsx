import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Categorical palette for people in charts (data viz only, per DESIGN.md). */
export const PERSON_COLORS = [
  '#8b7cf5', // iris
  '#e8b44f', // ochre
  '#4ec9a0', // seafoam
  '#ec7fa8', // rose
  '#56b8d6', // sky
  '#ed8f5f', // clay
  '#9d97f0', // periwinkle
  '#7fc97f', // sage
]

export function personColor(index: number): string {
  return PERSON_COLORS[index % PERSON_COLORS.length]
}

export function Section({
  id,
  title,
  subtitle,
  children,
}: {
  id: string
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <section id={id} className="rise-in scroll-mt-24 space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#f2f2f5]">{title}</h2>
        {subtitle && <p className="mt-1 max-w-[65ch] text-[13px] leading-relaxed text-[#63636e]">{subtitle}</p>}
      </div>
      {children}
    </section>
  )
}

export function Card({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('surface interactive rounded-2xl p-5', className)}>{children}</div>
  )
}

export function StatCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string
  value: ReactNode
  sub?: string
  accent?: string
}) {
  return (
    <Card className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#63636e]">{label}</p>
      <p
        className="tnum mt-2 truncate text-[28px] font-bold leading-none"
        style={{ color: accent ?? '#f2f2f5' }}
      >
        {value}
      </p>
      {sub && <p className="mt-2 text-xs leading-relaxed text-[#63636e]">{sub}</p>}
    </Card>
  )
}

export function PersonDot({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a1a1ab]">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {name}
    </span>
  )
}

export function EmptyState({ text }: { text: string }) {
  return (
    <Card className="flex items-center justify-center py-10">
      <p className="text-sm text-[#63636e]">{text}</p>
    </Card>
  )
}

export const tooltipStyle = {
  contentStyle: {
    background: '#17171f',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 10,
    fontSize: 12,
    fontFamily: "'Outfit Variable', system-ui, sans-serif",
  },
  labelStyle: { color: '#a1a1ab' },
  itemStyle: { color: '#f2f2f5' },
} as const

export const fmtNum = (n: number) => n.toLocaleString('en-US')

export function personNames(people: { name: string }[]): string[] {
  return people.map((p) => p.name)
}
