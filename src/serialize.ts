import type { ContentBlock, ImageBlock, Message } from '@deepseek-ai/dsh-llm'

export interface SerializeOptions {
  readonly toolResultMaxChars: number
  readonly toolArgumentMaxChars: number
  readonly includeReasoning: boolean
}

export interface SerializedArchive {
  readonly text: string
  readonly images: readonly ImageBlock[]
  readonly truncatedBlocks: number
}

function truncateMiddle(text: string, maxChars: number): { text: string; truncated: boolean } {
  if (text.length <= maxChars) return { text, truncated: false }
  const head = Math.ceil(maxChars * 0.6)
  const tail = maxChars - head
  const removed = text.length - maxChars
  return {
    text: `${text.slice(0, head)}\n[... ${removed} characters elided ...]\n${tail === 0 ? '' : text.slice(-tail)}`,
    truncated: true,
  }
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

function blockText(
  block: ContentBlock,
  options: SerializeOptions,
  images: ImageBlock[],
): { text: string; truncated: number } {
  switch (block.type) {
    case 'text':
      return { text: block.text, truncated: 0 }
    case 'reasoning':
      return options.includeReasoning
        ? { text: `¶reasoning\n${block.text}`, truncated: 0 }
        : { text: '', truncated: 0 }
    case 'image': {
      images.push(block)
      const index = images.length
      const name = block.attachment.name === undefined ? '' : ` ${oneLine(block.attachment.name)}`
      return {
        text: `[image ${index}${name}; ${block.attachment.width}x${block.attachment.height}; attached after archive frames]`,
        truncated: 0,
      }
    }
    case 'tool-call': {
      const args = truncateMiddle(block.arguments, options.toolArgumentMaxChars)
      return {
        text: `¶call ${block.name} id=${block.id}\n${args.text}`,
        truncated: args.truncated ? 1 : 0,
      }
    }
    case 'tool-result': {
      const nested = block.content.map((item) => blockText(item, options, images))
      const body = truncateMiddle(
        nested.map((item) => item.text).filter(Boolean).join('\n'),
        options.toolResultMaxChars,
      )
      return {
        text: `¶result id=${block.toolCallId}${block.isError === true ? ' error=true' : ''}\n${body.text}`,
        truncated: nested.reduce((sum, item) => sum + item.truncated, 0) + (body.truncated ? 1 : 0),
      }
    }
    default:
      return { text: `[unsupported content block: ${JSON.stringify(block)}]`, truncated: 0 }
  }
}

/** Serialize the selected DSH message surface into a stable, OCR-oriented transcript. */
export function serializeMessages(messages: readonly Message[], options: SerializeOptions): SerializedArchive {
  const images: ImageBlock[] = []
  let truncatedBlocks = 0
  const sections = messages.map((message, index) => {
    const body = message.content.map((block) => blockText(block, options, images))
    truncatedBlocks += body.reduce((sum, item) => sum + item.truncated, 0)
    const source = message.source.kind === 'model'
      ? ` provider=${message.source.provider} model=${message.source.model}`
      : ` source=${message.source.kind}`
    return [
      `¶message ${index + 1} role=${message.role}${source}`,
      ...body.map((item) => item.text).filter(Boolean),
    ].join('\n')
  })

  return Object.freeze({
    text: sections.join('\n\n'),
    images: Object.freeze(images),
    truncatedBlocks,
  })
}
