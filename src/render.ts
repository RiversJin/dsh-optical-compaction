import sharp from 'sharp'

export interface RenderConfig {
  readonly width: number
  readonly maxHeight: number
  readonly padding: number
  readonly fontSize: number
  readonly lineHeight: number
  readonly fontFamily: string
}

export interface Layout {
  readonly columns: number
  readonly linesPerFrame: number
  readonly pages: readonly (readonly string[])[]
}

function isWide(codePoint: number): boolean {
  return (codePoint >= 0x1100 && codePoint <= 0x115f)
    || (codePoint >= 0x2e80 && codePoint <= 0xa4cf)
    || (codePoint >= 0xac00 && codePoint <= 0xd7a3)
    || (codePoint >= 0xf900 && codePoint <= 0xfaff)
    || (codePoint >= 0xfe30 && codePoint <= 0xfe6f)
    || (codePoint >= 0xff00 && codePoint <= 0xffe6)
    || (codePoint >= 0x20000 && codePoint <= 0x3fffd)
}

function cells(character: string): number {
  const point = character.codePointAt(0)
  if (point === undefined) return 0
  if (point >= 0x300 && point <= 0x36f) return 0
  return isWide(point) ? 2 : 1
}

function wrapLine(line: string, columns: number): string[] {
  const expanded = line.replaceAll('\t', '    ')
  if (expanded.length === 0) return ['']
  const rows: string[] = []
  let row = ''
  let used = 0
  for (const character of expanded) {
    const width = cells(character)
    if (used > 0 && used + width > columns) {
      rows.push(row)
      row = ''
      used = 0
    }
    row += character
    used += width
  }
  if (row.length > 0) rows.push(row)
  return rows
}

/** Compute the same pagination used by the renderer without allocating PNGs. */
export function layoutArchive(text: string, config: RenderConfig): Layout {
  const usableWidth = config.width - config.padding * 2
  const approximateAdvance = config.fontSize * 0.62
  const columns = Math.max(16, Math.floor(usableWidth / approximateAdvance))
  const reservedLines = 2
  const linesPerFrame = Math.max(
    4,
    Math.floor((config.maxHeight - config.padding * 2) / config.lineHeight) - reservedLines,
  )
  const lines = text.split(/\r?\n/u).flatMap((line) => wrapLine(line, columns))
  const pages: string[][] = []
  for (let index = 0; index < lines.length; index += linesPerFrame) {
    pages.push(lines.slice(index, index + linesPerFrame))
  }
  if (pages.length === 0) pages.push([''])
  const frozenPages: readonly (readonly string[])[] = pages.map((page) => Object.freeze([...page]))
  return Object.freeze({ columns, linesPerFrame, pages: Object.freeze(frozenPages) })
}

function xml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

/** Render one page at a height that hugs its actual row count. */
async function renderPage(
  lines: readonly string[],
  page: number,
  pageCount: number,
  config: RenderConfig,
): Promise<Buffer> {
  const headerLines = 2
  const height = Math.min(
    config.maxHeight,
    Math.max(256, config.padding * 2 + (lines.length + headerLines) * config.lineHeight),
  )
  const header = `DSH OPTICAL ARCHIVE  page ${page}/${pageCount}`
  const tspans = [header, '', ...lines].map((line, index) => {
    const y = config.padding + config.fontSize + index * config.lineHeight
    return `<tspan x="${config.padding}" y="${y}">${xml(line)}</tspan>`
  }).join('')
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${config.width}" height="${height}">`,
    '<rect width="100%" height="100%" fill="#ffffff"/>',
    `<text fill="#111111" font-family="${xml(config.fontFamily)}" font-size="${config.fontSize}" xml:space="preserve">`,
    tspans,
    '</text>',
    '</svg>',
  ].join('')
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9, adaptiveFiltering: true, palette: true }).toBuffer()
}

/** Render every optical archive page in chronological order. */
export async function renderArchive(text: string, config: RenderConfig): Promise<readonly Buffer[]> {
  const layout = layoutArchive(text, config)
  return Promise.all(layout.pages.map((page, index) => renderPage(page, index + 1, layout.pages.length, config)))
}
