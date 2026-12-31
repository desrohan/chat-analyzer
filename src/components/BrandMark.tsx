/** The app icon (public/icon.svg), shown wherever the app's name appears. */
export function BrandMark({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src="/icon.svg"
      alt=""
      aria-hidden
      width={size}
      height={size}
      draggable={false}
      className={`shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    />
  )
}
