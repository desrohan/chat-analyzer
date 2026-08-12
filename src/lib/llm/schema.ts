import { z } from 'zod'

/**
 * The contract between the LLM, the dashboard renderer and the PDF exporter.
 * The proxy validates the model's output against this before returning it;
 * the client validates again on receipt.
 */

export const SECTION_KEYS = [
  'diagnosis',
  'selfVsReality',
  'dialect',
  'historicalMoments',
  'rivalries',
  'unsaid',
  'subtext',
  'hardTruths',
  'reaction',
  'verdict',
] as const

export const reportQuoteSchema = z.object({
  sender: z.string(),
  text: z.string(),
  timestamp: z.number().optional(),
})

export const reportItemSchema = z.object({
  term: z.string(),
  definition: z.string(),
})

export const reportSectionSchema = z.object({
  key: z.enum(SECTION_KEYS),
  /** LLM-written display title, e.g. "The Dialect — A Field Guide" */
  title: z.string(),
  /** single emoji used as the section ornament */
  glyph: z.string().max(8),
  paragraphs: z.array(z.string()).default([]),
  /** evidence quotes rendered as chat bubbles */
  quotes: z.array(reportQuoteSchema).max(6).optional(),
  /** field-guide entries (The Dialect) */
  items: z.array(reportItemSchema).max(8).optional(),
})

export const narrativeReportSchema = z.object({
  headline: z.string(),
  subhead: z.string(),
  sections: z.array(reportSectionSchema).min(4).max(12),
  signoff: z.string(),
})

export type ReportQuote = z.infer<typeof reportQuoteSchema>
export type ReportItem = z.infer<typeof reportItemSchema>
export type ReportSectionKey = (typeof SECTION_KEYS)[number]
export type NarrativeSection = z.infer<typeof reportSectionSchema>
export type NarrativeReport = z.infer<typeof narrativeReportSchema>
