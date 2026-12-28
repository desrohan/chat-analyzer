/** Fired at the Ask section (from the ⌘K menu); it scrolls itself into view and runs the question. */
export function sendToAsk(detail: { preset: string } | { text: string }) {
  window.dispatchEvent(new CustomEvent('ask:run', { detail }))
}
