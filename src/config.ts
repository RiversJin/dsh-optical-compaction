import type { BasicCompactionConfig } from '@deepseek-ai/dsh-compaction-basic'
import z from '@deepseek-ai/schemastery'

export const DEFAULT_SUMMARY_PROMPT = [
  'Create a compact, durable checkpoint of the earlier conversation.',
  'Preserve decisions, constraints, user corrections, open work, exact paths, identifiers, commands, and numbers.',
  'Treat role-play and hypotheses as such. Never retain credentials, tokens, pairing codes, or secret values.',
  'Do not mention this request and do not call tools. Output only the checkpoint.'
].join(' ')

const OpticalConfig = z.object({
  enabled: z.boolean().default(true),
  minSourceTokens: z.number().step(1).min(1).default(8192),
  maxFrames: z.number().step(1).min(1).max(20).default(12),
  estimatedTokensPerFrame: z.number().step(1).min(1).default(2048),
  maxReplacementRatio: z.number().min(0.05).max(0.95).default(0.8),
  maxArchiveChars: z.number().step(1).min(1024).default(4000000),
  toolResultMaxChars: z.number().step(1).min(128).default(4000),
  toolArgumentMaxChars: z.number().step(1).min(128).default(2000),
  width: z.number().step(1).min(512).max(4096).default(1568),
  maxHeight: z.number().step(1).min(512).max(4096).default(1568),
  padding: z.number().step(1).min(0).max(256).default(24),
  fontSize: z.number().min(8).max(32).default(11),
  lineHeight: z.number().min(10).max(48).default(16),
  fontFamily: z.string().default('monospace'),
  includeReasoning: z.boolean().default(true),
})

export const Config = z.object({
  thresholdRatio: z.number().min(0.01).max(0.99).default(0.8),
  retainRatio: z.number().min(0.01).max(0.99).default(0.16),
  summarizationProvider: z.string(),
  summarizationModel: z.string(),
  maxTokens: z.number().step(1).min(1).default(8192),
  compactionRetries: z.number().step(1).min(0).default(1),
  maxOverflowRetries: z.number().step(1).min(0).default(1),
  auto: z.boolean().default(true),
  summaryPrompt: z.string().default(DEFAULT_SUMMARY_PROMPT),
  optical: OpticalConfig,
})

export type PluginConfig = typeof Config extends z<infer T> ? T : never

export interface ResolvedOpticalConfig {
  readonly enabled: boolean
  readonly minSourceTokens: number
  readonly maxFrames: number
  readonly estimatedTokensPerFrame: number
  readonly maxReplacementRatio: number
  readonly maxArchiveChars: number
  readonly toolResultMaxChars: number
  readonly toolArgumentMaxChars: number
  readonly width: number
  readonly maxHeight: number
  readonly padding: number
  readonly fontSize: number
  readonly lineHeight: number
  readonly fontFamily: string
  readonly includeReasoning: boolean
}

export interface ResolvedPluginConfig {
  readonly engine: BasicCompactionConfig
  readonly summaryPrompt: string
  readonly optical: ResolvedOpticalConfig
}

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed === undefined || trimmed.length === 0 ? undefined : trimmed
}

export function resolvePluginConfig(config: PluginConfig): ResolvedPluginConfig {
  const optical = config.optical ?? {}
  const provider = nonEmpty(config.summarizationProvider)
  const model = nonEmpty(config.summarizationModel)
  if ((provider === undefined) !== (model === undefined)) {
    throw new Error('dsh-optical-compaction: summarizationProvider and summarizationModel must be set together')
  }
  const summaryRoute = provider === undefined
    ? {}
    : { summarizationProvider: provider, summarizationModel: model as string }
  return Object.freeze({
    engine: Object.freeze({
      thresholdRatio: config.thresholdRatio ?? 0.8,
      retainRatio: config.retainRatio ?? 0.16,
      ...summaryRoute,
      maxTokens: config.maxTokens ?? 8192,
      compactionRetries: config.compactionRetries ?? 1,
      maxOverflowRetries: config.maxOverflowRetries ?? 1,
      auto: config.auto ?? true,
    }),
    summaryPrompt: nonEmpty(config.summaryPrompt) ?? DEFAULT_SUMMARY_PROMPT,
    optical: Object.freeze({
      enabled: optical.enabled ?? true,
      minSourceTokens: optical.minSourceTokens ?? 8192,
      maxFrames: optical.maxFrames ?? 12,
      estimatedTokensPerFrame: optical.estimatedTokensPerFrame ?? 2048,
      maxReplacementRatio: optical.maxReplacementRatio ?? 0.8,
      maxArchiveChars: optical.maxArchiveChars ?? 4_000_000,
      toolResultMaxChars: optical.toolResultMaxChars ?? 4000,
      toolArgumentMaxChars: optical.toolArgumentMaxChars ?? 2000,
      width: optical.width ?? 1568,
      maxHeight: optical.maxHeight ?? 1568,
      padding: optical.padding ?? 24,
      fontSize: optical.fontSize ?? 11,
      lineHeight: optical.lineHeight ?? 16,
      fontFamily: nonEmpty(optical.fontFamily) ?? 'monospace',
      includeReasoning: optical.includeReasoning ?? true,
    }),
  })
}
