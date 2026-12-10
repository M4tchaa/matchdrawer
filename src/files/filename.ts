/** Make a tab name safe to use as a download filename. */
export function sanitizeFilename(name: string): string {
  const printable = Array.from(name)
    .filter((char) => char.charCodeAt(0) >= 32)
    .join('')

  return (
    printable
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim() || 'board'
  )
}
