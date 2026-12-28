import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { useInView } from '@/hooks/use-in-view'
import { CountUp } from '@/components/CountUp'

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
  const { ref, inView } = useInView<HTMLElement>()
  return (
    <section ref={ref} id={id} data-in={inView} className="reveal scroll-mt-24 space-y-5">
      <div>
        <h2 className="display text-[28px] leading-tight text-[#f2f2f5]">{title}</h2>
        {subtitle && <p className="mt-2 max-w-[68ch] text-[13px] leading-relaxed text-[#80808b]">{subtitle}</p>}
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
    <div className={cn('surface rounded-2xl p-5', className)}>{children}</div>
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
      <p className="flex items-center gap-2 text-[12.5px] font-medium text-[#a1a1ab]">
        {accent && <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />}
        <span className="truncate">{label}</span>
      </p>
      <p className="tnum mt-3 truncate text-[26px] font-semibold leading-none tracking-[-0.02em] text-[#f2f2f5]">
        <CountUp value={value} />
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
