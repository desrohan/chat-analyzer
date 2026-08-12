/**
 * Instagram exports double-encode UTF-8 text as Latin-1, producing mojibake
 * like "ðŸ˜‚" for 😂 or "â€™" for '. This repairs it when detected.
 */
export function fixMojibake(input: string): string {
  if (!input) return input
  // Heuristic: only attempt repair if typical mojibake lead bytes appear.
  if (!/[Ãâð\x80-\xBF]/.test(input)) return input
  try {
    const bytes = Uint8Array.from(input, (c) => c.charCodeAt(0) & 0xff)
    const repaired = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    // Sanity: repaired text should not introduce replacement chars and
    // should generally look "better" (fewer mojibake markers).
    if (repaired && !repaired.includes('\uFFFD')) return repaired
    return input
  } catch {
    return input
  }
}
