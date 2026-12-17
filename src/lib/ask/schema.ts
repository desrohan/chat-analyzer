import { z } from 'zod'

/**
 * Contract for /api/ask answers. Mirrored (inlined) in api/ask.ts because
 * Vercel functions cannot import from src/. Keep the two in sync.
 */

export const askQuoteSchema = z.object({
  sender: z.string(),
  text: z.string(),
  timestamp: z.number().optional(),
})

export const askIdeaSchema = z.object({
  title: z.string(),
  /** said outright in the chat, or inferred from what they like */
  kind: z.enum(['mentioned', 'inferred']),
  why: z.string(),
  evidence: z.array(askQuoteSchema).max(3).default([]),
})

export const askAnswerSchema = z.object({
  answer: z.string(),
  confidence: z.enum(['high', 'medium', 'low']),
  ideas: z.array(askIdeaSchema).max(8).default([]),
  evidence: z.array(askQuoteSchema).max(6).default([]),
  caveat: z.string().optional(),
  followUps: z.array(z.string()).max(3).default([]),
})

export type AskQuote = z.infer<typeof askQuoteSchema>
export type AskIdea = z.infer<typeof askIdeaSchema>
export type AskAnswer = z.infer<typeof askAnswerSchema>
