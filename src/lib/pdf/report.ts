import { jsPDF } from 'jspdf'
import type { Platform } from '@/types'
import type { Analysis } from '@/lib/metrics'
import { fmtDuration } from '@/lib/metrics'
import type { RelationshipInsights } from '@/lib/insights'
import type { NarrativeReport } from '@/lib/llm/schema'
import { platformLabel } from '@/lib/parse/merge'
import { PERSON_COLORS } from '@/components/dashboard/cards'

/**
 * White-background A4 PDF report generator.
 * Every chart is drawn natively (vector), every chart ships with a
 * "how to read this" explainer, and a pagination manager guarantees
 * content flows across pages instead of being clipped.
 */

const INK = '#1c1c22'
const BODY = '#3f3f48'
const MUTED = '#8a8a94'
const FAINT = '#c9c9d1'
const SUNKEN = '#f5f5f8'
const ACCENT = '#6d5fd3'
const GOOD = '#2f9e6e'
const BAD = '#d95555'
const WARN = '#b98a2e'

const PAGE_W = 210
const PAGE_H = 297
const MARGIN = 18
const CONTENT_W = PAGE_W - MARGIN * 2

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

/**
 * jsPDF's standard fonts use WinAnsi encoding: printable ASCII + latin-1
 * plus typographic punctuation (curly quotes, ellipsis, bullet). Anything
 * outside that range renders wrong AND breaks jsPDF's width measurement,
 * causing text to overflow — so strip it. Exception: EMOJI are kept by the
 * rich-text path below, which draws them as inline images.
 */
export function sanitize(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\s*[—–]\s*/g, ' - ') // no em/en dashes in print
    .replace(/[^\x20-\x7E\xA0-\xFF\n‘’“”…•]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/* ------------------------------------------------------------------ */
/* Inline emoji for the rich-text path                                 */
/*                                                                     */
/* jsPDF fonts can't draw emoji, but the browser can: render each emoji */
/* to an offscreen canvas once, embed the PNG inline with the text.     */
/* ------------------------------------------------------------------ */

const EMOJI_CHAR_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
const HAS_EMOJI_RE = /(\p{Extended_Pictographic}|\p{Regional_Indicator})/u

interface GraphemeSegmenter {
  segment(input: string): Iterable<{ segment: string }>
}
const SegmenterCtor = (
  Intl as unknown as {
    Segmenter?: new (locales: undefined, opts: { granularity: string }) => GraphemeSegmenter
  }
).Segmenter
const graphemeSegmenter = SegmenterCtor
  ? new SegmenterCtor(undefined, { granularity: 'grapheme' })
  : null

const emojiPngCache = new Map<string, string | null>()

/** Render one emoji grapheme to a PNG data URL using the OS emoji font. */
function emojiPng(emoji: string): string | null {
  if (emojiPngCache.has(emoji)) return emojiPngCache.get(emoji)!
  let url: string | null = null
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas')
    c.width = 72
    c.height = 72
    const ctx = c.getContext('2d')
    if (ctx) {
      ctx.font = '60px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(emoji, 36, 40)
      try {
        url = c.toDataURL('image/png')
      } catch {
        url = null
      }
    }
  }
  emojiPngCache.set(emoji, url)
  return url
}

function graphemes(text: string): string[] {
  if (graphemeSegmenter) return [...graphemeSegmenter.segment(text)].map((s) => s.segment)
  return [...text]
}

export function hasEmoji(text: string): boolean {
  return HAS_EMOJI_RE.test(text)
}

/* ------------------------------------------------------------------ */

interface RichRun {
  kind: 'word' | 'emoji'
  value: string
  w: number
}
interface RichLine {
  runs: RichRun[]
  w: number
}

class Report {
  doc: jsPDF
  y = MARGIN
  page = 1
  /** swapped while rendering the AI narrative pages */
  footerNote = 'Generated locally by Chat Analyzer. Your data never left your device.'

  constructor() {
    this.doc = new jsPDF({ unit: 'mm', format: 'a4' })
  }

  space(h: number) {
    if (this.y + h > PAGE_H - MARGIN - 8) {
      this.newPage()
    }
  }

  newPage() {
    this.footer()
    this.doc.addPage()
    this.page++
    this.y = MARGIN
  }

  footer() {
    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(8)
    this.doc.setTextColor(...hexToRgb(MUTED))
    if (brandIcon) this.doc.addImage(brandIcon, 'PNG', MARGIN, PAGE_H - 11.6, 3.6, 3.6)
    this.doc.text(this.footerNote, brandIcon ? MARGIN + 5 : MARGIN, PAGE_H - 9)
    this.doc.text(`Page ${this.page}`, PAGE_W - MARGIN, PAGE_H - 9, { align: 'right' })
    this.doc.setDrawColor(...hexToRgb(FAINT))
    this.doc.setLineWidth(0.2)
    this.doc.line(MARGIN, PAGE_H - 12, PAGE_W - MARGIN, PAGE_H - 12)
  }

  /** Truncate text to a width in mm, appending an ellipsis when cut. */
  fit(text: string, widthMm: number): string {
    const clean = sanitize(text)
    if (this.doc.getTextWidth(clean) <= widthMm) return clean
    let t = clean
    while (t.length > 1 && this.doc.getTextWidth(t + '…') > widthMm) {
      t = t.slice(0, -1)
    }
    return t.trimEnd() + '…'
  }

  /* ----- rich text: wrapped lines with inline emoji images ----- */

  /**
   * Tokenize into words + emoji graphemes and greedy-wrap to a width.
   * Font/size must be set before calling (widths are measured with them).
   * Emoji tokens are dropped entirely when no canvas is available (Node).
   */
  private richWrap(text: string, widthMm: number, size: number): RichLine[] {
    const emojiW = size * 0.353 * 1.08
    const canDrawEmoji = typeof document !== 'undefined'
    const tokens: { kind: 'word' | 'emoji'; value: string; w: number }[] = []

    let buf = ''
    const flush = () => {
      for (const word of sanitize(buf).split(/\s+/).filter(Boolean)) {
        const t = `${word} `
        if (this.doc.getTextWidth(t) > widthMm) {
          const fitted = this.fit(word, widthMm)
          tokens.push({ kind: 'word', value: fitted, w: this.doc.getTextWidth(fitted) })
        } else {
          tokens.push({ kind: 'word', value: t, w: this.doc.getTextWidth(t) })
        }
      }
      buf = ''
    }
    for (const g of graphemes(text)) {
      if (EMOJI_CHAR_RE.test(g)) {
        flush()
        if (canDrawEmoji) tokens.push({ kind: 'emoji', value: g, w: emojiW })
      } else {
        buf += g
      }
    }
    flush()

    const lines: RichLine[] = []
    let cur: RichLine = { runs: [], w: 0 }
    for (const t of tokens) {
      if (cur.runs.length > 0 && cur.w + t.w > widthMm) {
        lines.push(cur)
        cur = { runs: [], w: 0 }
      }
      cur.runs.push(t)
      cur.w += t.w
    }
    if (cur.runs.length > 0) lines.push(cur)
    return lines
  }

  /** Draw wrapped rich lines. baseY = baseline of the first line. */
  private drawRich(lines: RichLine[], x: number, baseY: number, lineH: number, size: number) {
    const sizeMm = size * 0.353
    lines.forEach((ln, i) => {
      const baseline = baseY + i * lineH
      let cx = x
      for (const run of ln.runs) {
        if (run.kind === 'word') {
          this.doc.text(run.value, cx, baseline)
        } else {
          const img = emojiPng(run.value)
          const s = sizeMm * 1.02
          if (img) this.doc.addImage(img, 'PNG', cx, baseline - s * 0.84, s, s)
        }
        cx += run.w
      }
    })
  }

  h1(text: string) {
    this.space(16)
    this.doc.setFont('helvetica', 'bold')
    this.doc.setFontSize(17)
    this.doc.setTextColor(...hexToRgb(INK))
    this.doc.text(this.fit(text, CONTENT_W), MARGIN, this.y + 6)
    this.y += 11
  }

  explainer(text: string) {
    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(9)
    this.doc.setTextColor(...hexToRgb(MUTED))
    const lines = this.doc.splitTextToSize(sanitize(text), CONTENT_W) as string[]
    this.space(lines.length * 4.6 + 3)
    this.doc.text(lines, MARGIN, this.y + 3, { lineHeightFactor: 1.45 })
    this.y += lines.length * 4.6 + 3
  }

  body(text: string, opts?: { size?: number; color?: string; bold?: boolean; width?: number; x?: number }) {
    const size = opts?.size ?? 10
    const w = opts?.width ?? CONTENT_W
    const x = opts?.x ?? MARGIN
    const lineH = size * 0.353 * 1.5 // 1.5 line-height in mm
    this.doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal')
    this.doc.setFontSize(size)
    this.doc.setTextColor(...hexToRgb(opts?.color ?? BODY))
    const lines = this.richWrap(text, w, size)
    this.space(lines.length * lineH + 2)
    this.drawRich(lines, x, this.y + 3.5, lineH, size)
    this.y += lines.length * lineH + 2
  }

  /** A bold standalone lead-in line, e.g. "The Airport Standard." above a narrative paragraph. */
  boldLine(text: string) {
    this.doc.setFont('helvetica', 'bold')
    this.doc.setFontSize(10)
    this.doc.setTextColor(...hexToRgb(INK))
    const lines = this.richWrap(text, CONTENT_W, 10)
    const blockH = lines.length * 5.3 + 1
    this.space(blockH)
    this.drawRich(lines, MARGIN, this.y + 3.5, 5.3, 10)
    this.y += blockH
  }

  statRow(items: { label: string; value: string; color?: string }[], cols = 4) {
    const cellW = CONTENT_W / cols
    const rows = Math.ceil(items.length / cols)
    this.space(rows * 17 + 2)
    items.forEach((it, i) => {
      const col = i % cols
      const row = Math.floor(i / cols)
      const x = MARGIN + col * cellW
      const y = this.y + row * 17
      this.doc.setFont('helvetica', 'normal')
      this.doc.setFontSize(7.5)
      this.doc.setTextColor(...hexToRgb(MUTED))
      this.doc.text(this.fit(it.label.toUpperCase(), cellW - 4), x, y + 3)
      this.doc.setFont('helvetica', 'bold')
      this.doc.setFontSize(13)
      this.doc.setTextColor(...hexToRgb(it.color ?? INK))
      this.doc.text(this.fit(it.value, cellW - 4), x, y + 10)
    })
    this.y += rows * 17 + 4
  }

  bars(data: { label: string; value: number; color: string }[], opts?: { suffix?: string }) {
    const rowH = 8
    this.space(data.length * rowH + 4)
    const max = Math.max(...data.map((d) => d.value), 1)
    const labelW = 42
    const barMaxW = CONTENT_W - labelW - 24
    data.forEach((d, i) => {
      const y = this.y + i * rowH
      this.doc.setFont('helvetica', 'normal')
      this.doc.setFontSize(8.5)
      this.doc.setTextColor(...hexToRgb(BODY))
      this.doc.text(this.fit(d.label, labelW - 2), MARGIN, y + 4)
      this.doc.setFillColor(...hexToRgb(d.color))
      this.doc.roundedRect(MARGIN + labelW, y, Math.max(1.5, (d.value / max) * barMaxW), 5, 1.2, 1.2, 'F')
      this.doc.setFont('helvetica', 'bold')
      this.doc.setTextColor(...hexToRgb(INK))
      this.doc.text(
        this.fit(`${d.value.toLocaleString('en-US')}${opts?.suffix ?? ''}`, 20),
        MARGIN + labelW + Math.max(1.5, (d.value / max) * barMaxW) + 3,
        y + 4,
      )
    })
    this.y += data.length * rowH + 4
  }

  /** Score bar used for compatibility subscores: track + fill + number. */
  scoreBar(label: string, score: number, color: string) {
    const rowH = 9
    this.space(rowH)
    const labelW = 46
    const barMaxW = CONTENT_W - labelW - 16
    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(8.5)
    this.doc.setTextColor(...hexToRgb(BODY))
    this.doc.text(this.fit(label, labelW - 2), MARGIN, this.y + 4)
    this.doc.setFillColor(...hexToRgb('#ececf1'))
    this.doc.roundedRect(MARGIN + labelW, this.y, barMaxW, 4.5, 1.2, 1.2, 'F')
    this.doc.setFillColor(...hexToRgb(color))
    this.doc.roundedRect(MARGIN + labelW, this.y, Math.max(1.5, (score / 100) * barMaxW), 4.5, 1.2, 1.2, 'F')
    this.doc.setFont('helvetica', 'bold')
    this.doc.setTextColor(...hexToRgb(INK))
    this.doc.text(String(Math.round(score)), MARGIN + labelW + barMaxW + 3, this.y + 4)
    this.y += rowH
  }

  lines(
    labels: string[],
    series: { name: string; color: string; values: number[] }[],
    opts?: { h?: number; ySuffix?: string; yMax?: number },
  ) {
    const h = opts?.h ?? 55
    this.space(h + 18)
    const x0 = MARGIN + 10
    const x1 = PAGE_W - MARGIN - 4
    const y0 = this.y + 4
    const y1 = y0 + h

    const allVals = series.flatMap((s) => s.values)
    const yMax = opts?.yMax ?? Math.max(...allVals, 1)
    const yMin = Math.min(...allVals, 0)

    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(7)
    for (let g = 0; g <= 4; g++) {
      const gy = y1 - ((y1 - y0) * g) / 4
      const gv = yMin + ((yMax - yMin) * g) / 4
      this.doc.setDrawColor(...hexToRgb(FAINT))
      this.doc.setLineWidth(0.15)
      this.doc.line(x0, gy, x1, gy)
      this.doc.setTextColor(...hexToRgb(MUTED))
      this.doc.text(`${Math.round(gv)}${opts?.ySuffix ?? ''}`, MARGIN, gy + 1)
    }
    const step = Math.max(1, Math.ceil(labels.length / 8))
    this.doc.setTextColor(...hexToRgb(MUTED))
    labels.forEach((l, i) => {
      if (i % step !== 0) return
      const x = x0 + ((x1 - x0) * i) / Math.max(1, labels.length - 1)
      this.doc.text(l, x, y1 + 5, { align: 'center' })
    })

    for (const s of series) {
      this.doc.setDrawColor(...hexToRgb(s.color))
      this.doc.setLineWidth(0.7)
      let started = false
      let prevX = 0
      let prevY = 0
      s.values.forEach((v, i) => {
        const x = x0 + ((x1 - x0) * i) / Math.max(1, s.values.length - 1)
        const y = y1 - ((y1 - y0) * (v - yMin)) / Math.max(1, yMax - yMin)
        if (started) this.doc.line(prevX, prevY, x, y)
        started = true
        prevX = x
        prevY = y
      })
    }

    this.legend(series.map((s) => ({ name: s.name, color: s.color })), x0, y1 + 11)
    this.y += h + 18
  }

  /** Filled closed polygon via jsPDF's relative-lines path API. */
  private fillPolygon(pts: [number, number][], color: string) {
    if (pts.length < 3) return
    const segments: [number, number][] = []
    for (let i = 1; i < pts.length; i++) {
      segments.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]])
    }
    const [r, g, b] = hexToRgb(color)
    this.doc.setFillColor(r, g, b)
    this.doc.setDrawColor(r, g, b)
    this.doc.lines(segments, pts[0][0], pts[0][1], [1, 1], 'F', true)
  }

  stackedArea(
    labels: string[],
    series: { name: string; color: string; values: number[] }[],
    opts?: { h?: number },
  ) {
    const h = opts?.h ?? 60
    this.space(h + 18)
    const x0 = MARGIN + 10
    const x1 = PAGE_W - MARGIN - 4
    const y0 = this.y + 4
    const y1 = y0 + h
    const n = labels.length
    const totals = Array.from({ length: n }, (_, i) =>
      series.reduce((acc, s) => acc + (s.values[i] ?? 0), 0),
    )
    const yMax = Math.max(...totals, 1)

    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(7)
    for (let g = 0; g <= 4; g++) {
      const gy = y1 - ((y1 - y0) * g) / 4
      this.doc.setDrawColor(...hexToRgb(FAINT))
      this.doc.setLineWidth(0.15)
      this.doc.line(x0, gy, x1, gy)
      this.doc.setTextColor(...hexToRgb(MUTED))
      this.doc.text(`${Math.round((yMax * g) / 4)}`, MARGIN, gy + 1)
    }
    const step = Math.max(1, Math.ceil(n / 8))
    labels.forEach((l, i) => {
      if (i % step !== 0) return
      const x = x0 + ((x1 - x0) * i) / Math.max(1, n - 1)
      this.doc.text(l, x, y1 + 5, { align: 'center' })
    })

    let base = new Array<number>(n).fill(0)
    for (const s of series) {
      const top = base.map((b, i) => b + (s.values[i] ?? 0))
      const pts: [number, number][] = []
      for (let i = 0; i < n; i++) {
        pts.push([x0 + ((x1 - x0) * i) / Math.max(1, n - 1), y1 - ((y1 - y0) * top[i]) / yMax])
      }
      for (let i = n - 1; i >= 0; i--) {
        pts.push([x0 + ((x1 - x0) * i) / Math.max(1, n - 1), y1 - ((y1 - y0) * base[i]) / yMax])
      }
      this.fillPolygon(pts, s.color)
      base = top
    }

    this.legend(series.map((s) => ({ name: s.name, color: s.color })), x0, y1 + 11)
    this.y += h + 18
  }

  private legend(items: { name: string; color: string }[], x0: number, ly: number) {
    let lx = x0
    this.doc.setFontSize(8)
    for (const s of items) {
      const label = this.fit(s.name, 40)
      this.doc.setFillColor(...hexToRgb(s.color))
      this.doc.circle(lx + 1, ly - 1, 1.2, 'F')
      this.doc.setTextColor(...hexToRgb(BODY))
      this.doc.text(label, lx + 4, ly)
      lx += 4 + this.doc.getTextWidth(label) + 8
    }
  }

  heatmap(grid: number[][], max: number) {
    const cellW = (CONTENT_W - 12) / 24
    const cellH = 5
    const h = 7 * (cellH + 0.8) + 12
    this.space(h)
    const x0 = MARGIN + 10
    const y0 = this.y + 6
    const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(6)
    this.doc.setTextColor(...hexToRgb(MUTED))
    for (let hour = 0; hour < 24; hour += 3) {
      this.doc.text(String(hour), x0 + hour * (cellW + 0.8), y0 - 2)
    }
    for (let d = 0; d < 7; d++) {
      this.doc.text(DOW[d], MARGIN, y0 + d * (cellH + 0.8) + cellH - 1)
      for (let hour = 0; hour < 24; hour++) {
        const v = grid[d][hour]
        const alpha = v === 0 ? 0.06 : 0.1 + (v / max) * 0.9
        const [r, g, b] = hexToRgb(ACCENT)
        this.doc.setFillColor(
          Math.round(255 - (255 - r) * alpha),
          Math.round(255 - (255 - g) * alpha),
          Math.round(255 - (255 - b) * alpha),
        )
        this.doc.rect(x0 + hour * (cellW + 0.8), y0 + d * (cellH + 0.8), cellW, cellH, 'F')
      }
    }
    this.y += h
  }

  table(rows: [string, string][]) {
    this.doc.setFontSize(9)
    const keyW = CONTENT_W * 0.45
    for (const [k, v] of rows) {
      this.space(8)
      this.doc.setFont('helvetica', 'normal')
      this.doc.setTextColor(...hexToRgb(MUTED))
      this.doc.text(this.fit(k, keyW), MARGIN, this.y + 3)
      this.doc.setFont('helvetica', 'bold')
      this.doc.setTextColor(...hexToRgb(INK))
      this.doc.text(this.fit(v, CONTENT_W - keyW - 4), PAGE_W - MARGIN, this.y + 3, { align: 'right' })
      this.doc.setDrawColor(...hexToRgb(FAINT))
      this.doc.setLineWidth(0.15)
      this.doc.line(MARGIN, this.y + 5.5, PAGE_W - MARGIN, this.y + 5.5)
      this.y += 8
    }
    this.y += 2
  }

  /* ----- narrative report (AI) primitives: serif + centered editorial ----- */

  /** Wrapped, horizontally centered text. Font must be set by caller. */
  centered(text: string, opts?: { size?: number; color?: string; lineH?: number }) {
    const size = opts?.size ?? 9.5
    const lineH = opts?.lineH ?? size * 0.5
    this.doc.setFontSize(size)
    this.doc.setTextColor(...hexToRgb(opts?.color ?? BODY))
    const lines = this.richWrap(text, CONTENT_W - 20, size)
    this.space(lines.length * lineH + 2)
    lines.forEach((ln, i) => {
      this.drawRich([ln], PAGE_W / 2 - ln.w / 2, this.y + 3 + i * lineH, lineH, size)
    })
    this.y += lines.length * lineH + 2
  }

  /** Serif section title with the diamond ornament rule above it. */
  serifSection(title: string) {
    this.space(36)
    this.y += 12
    // ornament: — ◆ —
    const cy = this.y
    this.doc.setDrawColor(...hexToRgb(FAINT))
    this.doc.setLineWidth(0.2)
    this.doc.line(PAGE_W / 2 - 24, cy, PAGE_W / 2 - 4, cy)
    this.doc.line(PAGE_W / 2 + 4, cy, PAGE_W / 2 + 24, cy)
    this.doc.setFillColor(...hexToRgb(MUTED))
    this.doc.lines(
      [
        [1.4, -1.4],
        [-1.4, -1.4],
        [-1.4, 1.4],
        [1.4, 1.4],
      ],
      PAGE_W / 2 - 1.4,
      cy + 1.4,
      [1, 1],
      'F',
      true,
    )
    this.y += 6
    this.doc.setFont('times', 'bold')
    this.centered(title, { size: 16, color: INK, lineH: 7 })
  }

  /** Evidence quote rendered as a chat bubble with a person-colored edge. */
  quoteBubble(q: { sender: string; text: string; timestamp?: number }, color: string) {
    const innerW = CONTENT_W - 28
    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(9)
    const lines = this.richWrap(q.text, innerW, 9)
    const stamp =
      q.timestamp != null
        ? ` · ${new Date(q.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
        : ''
    const h = lines.length * 4.5 + 13
    this.space(h + 2)
    const y0 = this.y
    this.doc.setFillColor(...hexToRgb(SUNKEN))
    this.doc.setDrawColor(...hexToRgb(FAINT))
    this.doc.roundedRect(MARGIN + 8, y0, CONTENT_W - 16, h, 2, 2, 'FD')
    this.doc.setFillColor(...hexToRgb(color))
    this.doc.rect(MARGIN + 8, y0 + 1.5, 1.6, h - 3, 'F')
    this.doc.setFont('helvetica', 'bold')
    this.doc.setFontSize(8)
    this.doc.setTextColor(...hexToRgb(color))
    const senderLine = this.richWrap(`${q.sender}${stamp}`, innerW, 8)
    this.drawRich(senderLine.slice(0, 1), MARGIN + 14, y0 + 6.5, 4, 8)
    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(9)
    this.doc.setTextColor(...hexToRgb(BODY))
    this.drawRich(lines, MARGIN + 14, y0 + 12, 4.5, 9)
    this.y += h + 3.5
  }

  save(filename: string) {
    this.footer()
    this.doc.save(filename)
  }
}

/* ------------------------------------------------------------------ */

/** Strip the LLM's emphasis markup (markdown bold/italic or <b>) for print. */
function plain(text: string): string {
  return text
    .replace(/<\/?b>/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
}

/** The AI narrative as editorial pages: serif headlines, sans body, quote bubbles. */
function renderNarrativePages(r: Report, n: NarrativeReport, pColor: (name: string) => string) {
  /* newPage() first, so the cover's footer is still the "local" note */
  r.newPage()
  r.footerNote =
    'AI narrative written from your stats + sampled message excerpts, sent to our server with your consent. Nothing was stored.'

  /* title of the narrative */
  r.y += 10
  r.doc.setFont('times', 'bold')
  r.centered(n.headline, { size: 22, color: INK, lineH: 10 })
  r.y += 3
  r.doc.setFont('helvetica', 'normal')
  r.centered(plain(n.subhead), { size: 10, color: MUTED })

  for (const s of n.sections) {
    r.serifSection(s.title)
    for (const para of s.paragraphs) {
      const t = plain(para)
      // Split a "Named Moment (date): the story…" opener into a bold lead-in
      // line + body, so long paragraphs don't read as a wall of text.
      // Leads ending in a digit are excluded (timestamps like "12:31am").
      const m = t.match(/^(.{6,80}?):\s+(.*)$/s)
      if (m && !/[.\d]$/.test(m[1].trim())) {
        r.boldLine(m[1])
        r.body(m[2], { size: 10 })
      } else {
        r.body(t, { size: 10 })
      }
      r.y += 3.5
    }
    if (s.items) {
      r.y += 1
      for (const it of s.items) {
        r.boldLine(`“${plain(it.term)}”`)
        r.body(plain(it.definition), { size: 10 })
        r.y += 3
      }
    }
    if (s.quotes) {
      r.y += 2
      for (const q of s.quotes) r.quoteBubble(q, pColor(q.sender))
    }
  }

  r.y += 8
  r.doc.setFont('times', 'italic')
  r.centered(plain(n.signoff), { size: 10, color: MUTED })

  /* back to the stats pages: fresh page (footer of the last narrative page
     is drawn first, while the AI note is still active), then original footer */
  r.newPage()
  r.footerNote = 'Generated locally by Chat Analyzer. Your data never left your device.'
}

/* ---- the app icon, drawn on the cover and in every footer ---- */
let brandIcon: string | null = null

/** Load the icon once before exporting (jsPDF needs it as a data URL, synchronously). */
export async function loadPdfBrandIcon(): Promise<void> {
  if (brandIcon) return
  try {
    const blob = await (await fetch('/icon-192.png')).blob()
    brandIcon = await new Promise<string>((ok, fail) => {
      const fr = new FileReader()
      fr.onload = () => ok(String(fr.result))
      fr.onerror = () => fail(fr.error)
      fr.readAsDataURL(blob)
    })
  } catch {
    brandIcon = null // the PDF is still made, just without the icon
  }
}

export function generatePdfReport(opts: {
  a: Analysis
  insights: RelationshipInsights
  conversationTitle: string
  platform: Platform
  rangeLabel: string
  narrative?: NarrativeReport
}) {
  const { a, insights, conversationTitle, platform, rangeLabel, narrative } = opts
  const r = new Report()
  const people = a.people.map((p) => p.name)
  const pColor = (name: string) => PERSON_COLORS[people.indexOf(name) % PERSON_COLORS.length]

  /* ----- cover ----- */
  r.doc.setFillColor(...hexToRgb(SUNKEN))
  r.doc.rect(0, 0, PAGE_W, 62, 'F')
  r.doc.setFont('helvetica', 'bold')
  r.doc.setFontSize(10)
  r.doc.setTextColor(...hexToRgb(ACCENT))
  if (brandIcon) r.doc.addImage(brandIcon, 'PNG', MARGIN, 12.2, 10, 10)
  r.doc.text('CHAT ANALYZER REPORT', brandIcon ? MARGIN + 13 : MARGIN, 18.8)
  r.doc.setFontSize(22)
  r.doc.setTextColor(...hexToRgb(INK))
  r.doc.text(r.fit(conversationTitle, CONTENT_W), MARGIN, 34)
  r.doc.setFont('helvetica', 'normal')
  r.doc.setFontSize(9.5)
  r.doc.setTextColor(...hexToRgb(MUTED))
  const platformName = platformLabel(platform)
  r.doc.text(
    sanitize(`${platformName} · ${rangeLabel} · Generated ${new Date().toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })}`),
    MARGIN,
    44,
  )
  r.y = 72

  r.body(
    narrative
      ? 'This report has two parts: first, an AI-written narrative of your conversation (generated on our server from your stats and sampled message excerpts, with your consent), then the full statistical breakdown computed on your own device. Every chart comes with a short "how to read this" note.'
      : 'This report summarizes your conversation in plain language. Every chart comes with a short "how to read this" note. Everything was computed on your own device; no messages were uploaded anywhere.',
    { size: 9.5 },
  )
  r.y += 2

  r.statRow([
    { label: 'Total messages', value: a.totalMessages.toLocaleString('en-US') },
    { label: 'Days covered', value: a.totalDays.toLocaleString('en-US') },
    { label: 'Messages per day', value: String(a.messagesPerDay) },
    {
      label: 'Momentum',
      value: a.momentum?.label ?? '—',
      color: a.momentum?.label === 'Growing' ? GOOD : a.momentum?.label === 'Fading' ? BAD : ACCENT,
    },
  ])
  if (a.firstMessage) {
    r.body(
      sanitize(
        `The first message in this range was sent by ${a.firstMessage.sender} on ${new Date(
          a.firstMessage.timestamp,
        ).toLocaleDateString()}: “${(a.firstMessage.text ?? 'media message').slice(0, 140)}”`,
      ),
      { color: MUTED },
    )
  }
  r.y += 4

  /* ----- AI narrative: its own pages right after the cover ----- */
  if (narrative) {
    renderNarrativePages(r, narrative, pColor)
  }

  /* ----- compatibility & conclusion ----- */
  if (insights.score != null) {
    r.h1('Compatibility and conclusion')
    r.explainer(
      'The compatibility score blends seven balances, each shown below with its weight. It is not a judgment of the relationship, only of how evenly the effort, attention and warmth in this chat are shared.',
    )
    r.statRow(
      [
        { label: 'Compatibility', value: `${insights.score}%`, color: ACCENT },
        { label: 'Verdict', value: insights.verdict, color: INK },
      ],
      2,
    )
    r.body(insights.verdictLine, { bold: true, color: INK })
    r.y += 2
    for (const s of insights.subscores) {
      r.scoreBar(`${s.label} (${Math.round(s.weight * 100)}%)`, s.score, ACCENT)
    }
    r.y += 3
    r.body('What the data says:', { bold: true, color: INK })
    for (const para of insights.narrative) {
      r.body(para)
      r.y += 1.5
    }
    r.y += 4
  }

  /* ----- ratios ----- */
  r.h1('Who talks more')
  r.explainer(
    'Each bar is one person’s total message count. Longer bar, more messages. A balanced conversation sits near 50/50; a long gap means one person carries most of the talking.',
  )
  r.bars(
    a.people.map((p) => ({
      label: `${p.name} (${Math.round((p.messages / Math.max(1, a.totalMessages)) * 100)}%)`,
      value: p.messages,
      color: pColor(p.name),
    })),
  )
  r.table(
    a.people.map((p) => [
      p.name,
      `${p.words.toLocaleString('en-US')} words · ${p.avgWordsPerMsg.toFixed(1)} words/msg · ${(
        p.media + p.voice
      ).toLocaleString('en-US')} media · ${p.links} links`,
    ]),
  )
  r.y += 4

  /* ----- activity trend ----- */
  r.h1('Message volume over time')
  r.explainer(
    'Messages per month, one line per person. Peaks are your busiest months; dips are quiet periods. Look for whether the overall level rises, falls, or stays steady — and whether one person’s line pulls away from the other’s.',
  )
  {
    const months = a.volumeTrend.map((t) => t.month)
    if (months.length > 1) {
      r.lines(
        months,
        people.map((n) => ({
          name: n,
          color: pColor(n),
          values: a.volumeTrend.map((t) => (t[n] as number) ?? 0),
        })),
        { h: 58 },
      )
    } else {
      r.body('Not enough months of data for a trend yet.', { color: MUTED })
    }
  }
  r.y += 4

  /* ----- heatmap ----- */
  r.h1('When you talk')
  r.explainer(
    'Each cell is one hour of one weekday, colored by how many messages were sent in that slot across the whole range. Dark purple means a busy slot. Look for your shared rhythm: lunch breaks, late nights, weekend mornings.',
  )
  r.heatmap(a.heatmap, a.heatmapMax)
  r.y += 4

  /* ----- engagement ----- */
  r.h1('Reply speed and effort')
  r.explainer(
    'Median reply time measures how long each person typically takes to respond when the other was away: only turn-switches with a gap of 5 minutes to 24 hours count, so rapid back-and-forth while you are both online does not drag the number to zero. Initiations count who sends the first message after a long silence. Double texts are follow-up messages sent before getting a reply. None of these are good or bad on their own; the interesting part is whether they are balanced.',
  )
  r.statRow(
    [
      ...a.people.map((p) => ({
        label: `${p.name} replies in`,
        value: fmtDuration(p.medianReplyMs),
        color: pColor(p.name),
      })),
      ...a.people.map((p) => ({
        label: `${p.name} initiations`,
        value: p.initiations.toLocaleString('en-US'),
        color: pColor(p.name),
      })),
    ],
    Math.min(4, Math.max(2, a.people.length)),
  )
  if (a.matchScore != null) {
    r.body(
      `Engagement match score: ${a.matchScore}%. This averages three balances (reply speed, initiations, double texts). 100% would mean you two mirror each other perfectly.`,
      { bold: true, color: INK },
    )
  }
  {
    const months = a.replyTrend.map((t) => t.month)
    if (months.length > 1) {
      r.body('Reply time trend, median minutes per month. A rising line means that person has been getting slower to reply.', { color: MUTED })
      r.lines(
        months,
        people.map((n) => ({
          name: n,
          color: pColor(n),
          values: a.replyTrend.map((t) => (t[n] as number) ?? 0),
        })),
        { h: 48 },
      )
    }
  }
  r.y += 2
  {
    const months = a.doubleTextTimeline.map((t) => t.month)
    if (months.length > 1) {
      r.body('Double texts per month, stacked. Spikes often line up with one-sided phases of the conversation.', { color: MUTED })
      r.stackedArea(
        months,
        people.map((n) => ({
          name: n,
          color: pColor(n),
          values: a.doubleTextTimeline.map((t) => (t[n] as number) ?? 0),
        })),
        { h: 42 },
      )
    }
  }
  r.y += 4

  /* ----- sentiment ----- */
  r.h1('Sentiment')
  r.explainer(
    'Positivity is the share of emotionally loaded words that lean positive, computed from a fixed word list. Emoji are deliberately not scored, because usage varies too much between people. Sarcasm and inside jokes can still fool it, so treat it as a rough direction, not a diagnosis of the relationship.',
  )
  r.bars(
    a.people
      .filter((p) => p.positivityPct != null)
      .map((p) => ({
        label: p.name,
        value: Math.round(p.positivityPct!),
        color: pColor(p.name),
      })),
    { suffix: '% positive' },
  )
  {
    const months = a.sentimentTrend.map((t) => t.month)
    if (months.length > 1) {
      r.body('Sentiment trend per month. Dips are worth a look: what was happening that month?', { color: MUTED })
      r.lines(
        months,
        people.map((n) => ({
          name: n,
          color: pColor(n),
          values: a.sentimentTrend.map((t) => (t[n] as number) ?? 0),
        })),
        { h: 45, ySuffix: '%', yMax: 100 },
      )
    }
  }
  r.table(
    a.people.flatMap((p) => [
      [`${p.name}, compliments given`, p.compliments.toLocaleString('en-US')],
      [`${p.name}, apologies`, p.apologies.toLocaleString('en-US')],
      [`${p.name}, questions asked`, p.questions.toLocaleString('en-US')],
    ]),
  )
  r.y += 4

  /* ----- streaks ----- */
  r.h1('Streaks and silences')
  r.explainer(
    'A streak is a run of consecutive days with at least one message. Silences are the gaps in between, and "broken by" shows who sent the first message after each gap. Long silences are normal around travel, exams, or busy seasons.',
  )
  r.statRow(
    [
      {
        label: 'Longest streak',
        value: a.streaks.longest ? `${a.streaks.longest.days} days` : '—',
        color: WARN,
      },
      {
        label: 'Current streak',
        value: a.streaks.current > 0 ? `${a.streaks.current} days` : '0',
        color: a.streaks.current > 0 ? GOOD : INK,
      },
      {
        label: 'Longest silence',
        value: a.streaks.longestDry ? `${a.streaks.longestDry.days} days` : '—',
        color: BAD,
      },
      { label: 'Active days', value: a.daily.length.toLocaleString('en-US') },
    ],
    4,
  )
  if (a.streaks.drySpells.length > 0) {
    r.body('The five longest silences:', { bold: true, color: INK })
    r.table(
      a.streaks.drySpells.map((d) => [
        `${d.start} to ${d.end}`,
        `${d.days} quiet days${d.brokenBy ? `, broken by ${d.brokenBy}` : ''}`,
      ]),
    )
  }
  r.y += 4

  /* ----- late night ----- */
  r.h1('Late night and reactions')
  r.explainer(
    'Night owl share is the percentage of a person’s messages sent between midnight and 5am. Reactions are emoji responses attached to messages (Instagram only; WhatsApp exports do not include them).',
  )
  r.statRow(
    [
      ...a.people.map((p) => ({
        label: `${p.name} after midnight`,
        value: `${p.lateNightPct.toFixed(1)}%`,
        color: pColor(p.name),
      })),
      ...a.people.slice(0, 2).map((p) => ({
        label: `${p.name} reactions given/got`,
        value: `${p.reactionsGiven} / ${p.reactionsReceived}`,
      })),
    ],
    4,
  )
  r.y += 4

  /* ----- words & emoji ----- */
  r.h1('Signature words')
  r.explainer(
    'The words each person uses most, after filtering out filler words. Emoji are omitted from this PDF because print fonts cannot render them; the app shows the full emoji breakdown with counts.',
  )
  for (const p of a.people) {
    r.body(p.name, { bold: true, color: pColor(p.name), size: 10 })
    r.body(
      p.topWords.length > 0
        ? p.topWords.slice(0, 18).map((w) => `${sanitize(w.word)} (${w.count})`).join('  ·  ')
        : 'Not enough text in this range.',
      { color: BODY },
    )
    r.y += 2
  }

  /* ----- links ----- */
  if (a.topLinks.length > 0) {
    r.h1('Most shared sites')
    r.explainer('The domains behind the links you send each other, ranked by count.')
    r.bars(
      a.topLinks.slice(0, 8).map((l) => ({ label: l.domain, value: l.count, color: ACCENT })),
    )
  }

  /* ----- footer note ----- */
  r.y += 6
  r.body(
    'Notes: reply speed is inferred from message timestamps (exports do not include read receipts) and only counts replies sent 5 minutes to 24 hours after the other person wrote. Sentiment is lexicon-based and approximate. The compatibility score is a transparent formula over the metrics in this report, not a psychological assessment. WhatsApp exports do not include reactions or calls.',
    { size: 8, color: MUTED },
  )

  const safe = sanitize(conversationTitle).replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'chat'
  r.save(`chat-report-${safe}.pdf`)
}
