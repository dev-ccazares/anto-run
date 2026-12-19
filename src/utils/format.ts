const integerFormatter = new Intl.NumberFormat('es')

export function formatNumber(value: number): string {
  return integerFormatter.format(Math.max(0, Math.round(value)))
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  if (minutes === 0) return `${rest} s`
  return `${minutes}:${String(rest).padStart(2, '0')}`
}
