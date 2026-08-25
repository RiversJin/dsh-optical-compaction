import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { layoutArchive, renderArchive, resolvePluginConfig, serializeMessages } from '../lib/index.js'

const user = (content) => ({
  id: 'message-user',
  role: 'user',
  source: { kind: 'user' },
  content,
})

test('serializes roles, tool calls, results, and marked elision', () => {
  const archive = serializeMessages([
    user([{ type: 'text', text: 'hello' }]),
    {
      id: 'message-assistant',
      role: 'assistant',
      source: { kind: 'model', provider: 'test', model: 'vision' },
      content: [{ type: 'tool-call', id: 'call-1', name: 'read_file', arguments: JSON.stringify({ path: '/tmp/a', body: 'x'.repeat(100) }) }],
    },
    user([{ type: 'tool-result', toolCallId: 'call-1', content: [{ type: 'text', text: 'A'.repeat(200) }] }]),
  ], { toolArgumentMaxChars: 40, toolResultMaxChars: 60, includeReasoning: true })

  assert.match(archive.text, /¶message 1 role=user/)
  assert.match(archive.text, /¶call read_file id=call-1/)
  assert.match(archive.text, /¶result id=call-1/)
  assert.match(archive.text, /characters elided/)
  assert.equal(archive.truncatedBlocks, 2)
})

test('paginates and renders valid height-hugging PNG frames', async () => {
  const config = { width: 640, maxHeight: 640, padding: 20, fontSize: 13, lineHeight: 22, fontFamily: 'monospace' }
  const text = Array.from({ length: 80 }, (_, index) => `${index}: ${'context '.repeat(10)}`).join('\n')
  const layout = layoutArchive(text, config)
  assert.ok(layout.pages.length > 1)
  const frames = await renderArchive(text, config)
  assert.equal(frames.length, layout.pages.length)
  for (const frame of frames) {
    assert.deepEqual([...frame.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
    const metadata = await sharp(frame).metadata()
    assert.equal(metadata.width, 640)
    assert.ok((metadata.height ?? 0) <= 640)
  }
})

test('resolves defaults and rejects a half-configured fallback route', () => {
  const resolved = resolvePluginConfig({})
  assert.equal(resolved.optical.width, 1568)
  assert.equal(resolved.optical.fontSize, 11)
  assert.equal(resolved.optical.lineHeight, 16)
  assert.throws(
    () => resolvePluginConfig({ summarizationProvider: 'only-provider' }),
    /must be set together/,
  )
})
