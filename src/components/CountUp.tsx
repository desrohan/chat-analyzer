import { useEffect, useState, type ReactNode } from 'react'
import { prefersReducedMotion, useInView } from '@/hooks/use-in-view'

/**
 * Counts a stat up from zero the first time it scrolls into view.
 * Only the leading number of a string animates ("40 days", "4,291", "87%");
 * anything else renders as-is. Final text always matches the input exactly.
 */
export function CountUp({ value, duration = 900, delay = 0 }: { value: ReactNode; duration?: number; delay?: number }) {
  const parsed = typeof value === 'string' || typeof value === 'number' ? parse(String(value)) : null
  const { ref, inView } = useInView<HTMLSpanElement>()
  const [t, setT] = useState(0)

  const [reduced] = useState(prefersReducedMotion)

  useEffect(() => {
    if (!parsed || !inView || reduced) return
    let raf = 0
    const start = performance.now() + delay
    const tick = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - start) / duration))
      setT(1 - Math.pow(1 - k, 3)) // ease-out cubic
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, parsed?.num, duration, delay])

  if (!parsed) return <>{value}</>
  const shown = t >= 1 || reduced ? parsed.raw : format(parsed.num * t, parsed)
  return (
    <span ref={ref}>
      {shown}
      {parsed.rest}
    </span>
  )
}

interface Parsed {
  raw: string
  num: number
  decimals: number
  commas: boolean
  rest: string
}

function parse(s: string): Parsed | null {
  const m = /^(\d[\d,]*(?:\.\d+)?)(.*)$/s.exec(s)
  if (!m) return null
  const raw = m[1]
  return {
    raw,
    num: Number(raw.replace(/,/g, '')),
    decimals: raw.includes('.') ? raw.split('.')[1].length : 0,
    commas: raw.includes(','),
    rest: m[2],
  }
}

function format(n: number, p: Parsed): string {
  const fixed = n.toFixed(p.decimals)
  if (!p.commas) return fixed
  const [i, d] = fixed.split('.')
  return Number(i).toLocaleString('en-US') + (d ? `.${d}` : '')
}
