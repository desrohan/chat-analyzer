import { personColor } from '@/components/dashboard/cards'

/** First visible character of a name, emoji-safe. */
function initial(name: string): string {
  const ch = Array.from(name.trim())[0] ?? '?'
  return ch.toUpperCase()
}

export function Avatar({ name, index, size = 28 }: { name: string; index: number; size?: number }) {
  const color = personColor(index)
  return (
    <span
      className="avatar"
      title={name}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `${color}26`,
        color,
      }}
    >
      {initial(name)}
    </span>
  )
}

export function AvatarStack({ names, size = 28, max = 5 }: { names: string[]; size?: number; max?: number }) {
  const shown = names.slice(0, max)
  return (
    <span className="flex items-center">
      {shown.map((n, i) => (
        <span key={n} style={{ marginLeft: i === 0 ? 0 : -size * 0.28 }}>
          <Avatar name={n} index={i} size={size} />
        </span>
      ))}
      {names.length > max && (
        <span className="ml-2 text-xs text-[#63636e]">+{names.length - max}</span>
      )}
    </span>
  )
}
