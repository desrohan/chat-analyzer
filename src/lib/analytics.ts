/**
 * PostHog product analytics — beta KPIs only.
 *
 * PRIVACY: track product events, never chat data. No message text, no
 * participant names, no payload contents. Coarse buckets only.
 * No-op unless VITE_POSTHOG_KEY is set, so dev stays silent.
 */

import posthog from 'posthog-js'

let ready = false

export function initAnalytics(): void {
  const key = import.meta.env.VITE_POSTHOG_KEY as string | undefined
  if (!key || ready) return
  posthog.init(key, {
    api_host: (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ?? 'https://us.i.posthog.com',
    autocapture: true,
    capture_pageview: true,
    capture_exceptions: true,
  })
  ready = true
}

export function track(event: string, props?: Record<string, unknown>): void {
  if (ready) posthog.capture(event, props)
}

export function messageCountBucket(n: number): string {
  if (n < 1_000) return '<1k'
  if (n < 10_000) return '1k-10k'
  return '10k+'
}
