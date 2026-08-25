# dsh-optical-compaction

Experimental bitmap-frame context compaction for vision-capable DeepSeek Harness models.

Instead of asking another model to rewrite old history, the plugin serializes the selected DSH message span, renders it locally into dense PNG pages, persists those pages through `ctx.attachments`, and places their durable image references in the normal compaction checkpoint. Recent messages remain verbatim under the stock DSH retention policy.

The design is inspired by [OMP SnapCompact](https://github.com/can1357/oh-my-pi/tree/main/packages/snapcompact), but this package is an independent DSH backend built on DSH's compaction and attachment seams. Its Sharp/SVG renderer is intentionally portable and is not a drop-in port of OMP's native pixel-font renderer.

## Safety and fallback behavior

Optical compaction is attempted only when the active conversation model explicitly declares image input. It falls back to the stock semantic summarizer when the source is small, the archive exceeds configured bounds, the image-count limit would be exceeded, or the estimated replacement would not be meaningfully smaller. Attachment writes happen only after all eligibility checks pass.

Once an optical checkpoint exists, the conversation must continue on a vision-capable model until a later semantic compaction replaces it. This limitation is explicit: a text-only adapter cannot consume the durable image blocks.

Tool arguments and tool results have configurable head/tail caps. Every elision is marked inside the archive; it is never silent.

## Install

```sh
dsh plugin add github:RiversJin/dsh-optical-compaction
```

The bundle row is disabled by default because compaction backends should live in an agent preset's isolated `compaction` realm, not at process scope. Mount it in the preset that should use it:

```yaml
- id: optical-compaction
  name: cordis:group
  group: true
  isolate:
    compaction: true
  config:
    - id: dsh-optical-compaction
      name: dsh-optical-compaction
      config:
        thresholdRatio: 0.60
        retainRatio: 0.16
        summarizationProvider: qwen38-local
        summarizationModel: Qwen3.8-27B/Qwen3.8-27B-UD-Q4_K_XL.gguf
        maxTokens: 8192
        optical:
          enabled: true
          minSourceTokens: 8192
          maxFrames: 12
          estimatedTokensPerFrame: 2048
          maxReplacementRatio: 0.80
          width: 1568
          maxHeight: 1568
          fontSize: 11
          lineHeight: 16
```

Do not mount `@deepseek-ai/dsh-compaction-basic` or another backend in the same isolated realm.

## Configuration

- `thresholdRatio`, `retainRatio`, `maxTokens`, retry fields, and `auto` retain the semantics of `@deepseek-ai/dsh-compaction-basic`.
- `summarizationProvider` and `summarizationModel` select the semantic fallback route. Omit both to use the conversation route.
- `optical.maxFrames` includes carried original images as well as generated archive pages and is also capped by the deployment attachment policy.
- `optical.estimatedTokensPerFrame` is a conservative route-specific estimate used by the benefit gate. Tune it from provider-reported prompt usage.
- `optical.maxArchiveChars` fails over to semantic compaction instead of truncating the whole archive.
- `optical.toolResultMaxChars` and `optical.toolArgumentMaxChars` bound noisy payloads using marked head/tail elision.

## Development

```sh
npm install
npm test
```

Node.js 22.19 or newer is required.
