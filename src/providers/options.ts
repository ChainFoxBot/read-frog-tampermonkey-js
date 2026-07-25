import type {
  AISDKReasoning,
  LLMProviderConfig,
  ProviderExtraBodyValue,
} from "@/config/types"

export const PROVIDER_MODEL_PRESETS = {
  openrouter: ["x-ai/grok-4-fast:free", "openai/gpt-4.1-mini"],
  openai: [
    "gpt-5.5", "gpt-5.4-pro", "gpt-5.4", "gpt-5.4-mini", "gpt-5.4-nano",
    "gpt-5.3-chat-latest", "gpt-5.2-pro", "gpt-5.2-chat-latest", "gpt-5.2",
    "gpt-5.1-codex-mini", "gpt-5.1-codex", "gpt-5.1-chat-latest", "gpt-5.1",
    "gpt-5-pro", "gpt-5", "gpt-5-mini", "gpt-5-nano", "gpt-5-codex",
    "gpt-5-chat-latest", "gpt-4.1", "gpt-4.1-mini", "gpt-4.1-nano", "gpt-4o",
    "gpt-4o-mini",
  ],
  deepseek: ["deepseek-v4-flash", "deepseek-v4-pro", "deepseek-chat", "deepseek-reasoner"],
  xai: ["grok-4.20-0309-non-reasoning", "grok-4.20-0309-reasoning", "grok-4.3"],
  "openai-compatible": [],
} as const

type ProviderOptions = Record<string, ProviderExtraBodyValue>

interface Recommendation {
  pattern: RegExp
  options: ProviderOptions
}

const OPENAI_GPT5_POLICIES: Array<{
  pattern: RegExp
  recommended?: Exclude<AISDKReasoning, "provider-default">
}> = [
  { pattern: /^(?:gpt-5\.4-pro|gpt-5\.2-pro)$/i, recommended: "medium" },
  { pattern: /^gpt-5-pro$/i, recommended: "high" },
  { pattern: /^(?:gpt-5\.5|gpt-5\.4|gpt-5\.4-mini|gpt-5\.4-nano|gpt-5\.2)$/i, recommended: "none" },
  { pattern: /^(?:gpt-5\.1|gpt-5\.1-codex|gpt-5\.1-codex-mini)$/i, recommended: "none" },
  { pattern: /^(?:gpt-5|gpt-5-mini|gpt-5-nano|gpt-5-codex)$/i, recommended: "minimal" },
]

const RECOMMENDATIONS: Recommendation[] = [
  {
    pattern: /^gemini-pro-latest$/i,
    options: { thinkingConfig: { thinkingLevel: "low", includeThoughts: false } },
  },
  {
    pattern: /^gemini-flash(?:-lite)?-latest$/i,
    options: { thinkingConfig: { thinkingLevel: "minimal", includeThoughts: false } },
  },
  {
    pattern: /^gemini-3(?:\.\d+)?-.*?(?:-preview(?:-customtools)?)?$/i,
    options: { thinkingConfig: { thinkingLevel: "minimal", includeThoughts: false } },
  },
  {
    pattern: /^gemini-2\.5-/i,
    options: { thinkingConfig: { thinkingBudget: 0, includeThoughts: false } },
  },
  {
    pattern: /^gemini-/i,
    options: { thinkingConfig: { thinkingBudget: 0, includeThoughts: false } },
  },
  { pattern: /^claude-/i, options: { thinking: { type: "disabled" } } },
  { pattern: /^(?:o1|o3|o4-mini)(?:-|$)/i, options: { reasoningEffort: "minimal" } },
  ...OPENAI_GPT5_POLICIES.flatMap(({ pattern, recommended }) => (
    recommended ? [{ pattern, options: { reasoningEffort: recommended } }] : []
  )),
  {
    pattern: /^(?:grok-4\.3|grok-4\.20-0309-reasoning)$/i,
    options: { reasoningEffort: "low" },
  },
  {
    pattern: /^(?:openai\/)?gpt-oss-(?:20|120)b$/i,
    options: { reasoningEffort: "none" },
  },
  {
    pattern: /(?:^|\/)doubao-seed-(?:code-preview|1[.-](?:6(?:-(?:flash|vision))?|8)|2[.-]0-(?:lite|mini|pro|code-preview))(?:-\d{6})?$/i,
    options: { thinking: { type: "disabled" } },
  },
  {
    pattern: /(?:^|\/)deepseek-(?:reasoner|v4-(?:flash|pro))$/i,
    options: { thinking: { type: "disabled" } },
  },
  {
    pattern: /^command-a-reasoning(?:-.+)?$/i,
    options: { thinking: { type: "disabled" } },
  },
  {
    pattern: /(?:^|\/)minimax-m(?:2(?:[.-].*)?|3)$/i,
    options: { thinking: { type: "disabled" }, reasoningHistory: "disabled" },
  },
  {
    pattern: /^accounts\/fireworks\/models\/(?:kimi-k2(?:[a-z0-9.-].*)?|minimax-m2(?:[.-].*)?)$/i,
    options: { thinking: { type: "disabled" }, reasoningHistory: "disabled" },
  },
  {
    pattern: /(?:^|\/)kimi-k2(?!-instruct(?:[a-z0-9.-].*)?$)(?:[a-z0-9.-].*)?$/i,
    options: { thinking: { type: "disabled" }, reasoningHistory: "disabled" },
  },
  {
    pattern: /(?:^|\/)qwen\/qwen3(?!.*[/.-](?:thinking|qwq)(?:[/.-]|$))[a-z0-9.-]*$/i,
    options: { reasoningEffort: "none" },
  },
  {
    pattern: /(?:^|\/)qwen(?!-3-)(?!.*[/.-](?:thinking|qwq)(?:[/.-]|$)).*$/i,
    options: { enableThinking: false },
  },
  { pattern: /(?:^|\/)glm-/i, options: { thinking: { type: "disabled" } } },
]

const REASONING_OPTION_KEYS = new Set([
  "enableThinking",
  "reasoningEffort",
  "reasoningHistory",
  "thinking",
  "thinkingConfig",
])

function containsOnlyReasoningOptions(options: ProviderOptions): boolean {
  const keys = Object.keys(options)
  return keys.length > 0 && keys.every((key) => REASONING_OPTION_KEYS.has(key))
}

function normalizeCompatibleOptions(options: ProviderOptions): ProviderOptions {
  const normalized = { ...options }
  if ("reasoning_effort" in normalized) {
    if (!("reasoningEffort" in normalized)) normalized.reasoningEffort = normalized.reasoning_effort
    delete normalized.reasoning_effort
  }
  if ("verbosity" in normalized) {
    if (!("textVerbosity" in normalized)) normalized.textVerbosity = normalized.verbosity
    delete normalized.verbosity
  }
  return normalized
}

export function getRecommendedProviderOptions(model: string): ProviderOptions | undefined {
  return RECOMMENDATIONS.find(({ pattern }) => pattern.test(model))?.options
}

export function getEffectiveProviderOptions(
  config: LLMProviderConfig,
): Record<string, ProviderOptions> | undefined {
  const providerName = config.provider === "openai-compatible" ? "customProvider" : config.provider
  if (config.providerOptions !== undefined) {
    const options = config.provider === "openai-compatible" || config.provider === "openrouter"
      ? normalizeCompatibleOptions(config.providerOptions)
      : config.providerOptions
    return { [providerName]: options }
  }

  const recommended = getRecommendedProviderOptions(config.model)
  if (!recommended) return undefined
  if (
    (config.provider === "openai" || config.provider === "deepseek" || config.provider === "xai") &&
    config.reasoning !== undefined &&
    containsOnlyReasoningOptions(recommended)
  ) return undefined
  return { [providerName]: recommended }
}

export function getEffectiveProviderHeaders(config: LLMProviderConfig): Record<string, string> | undefined {
  if (config.headers !== undefined) {
    const headers = Object.fromEntries(Object.entries(config.headers).filter(([, value]) => value !== ""))
    return Object.keys(headers).length > 0 ? headers : undefined
  }
  return config.provider === "openrouter"
    ? { "HTTP-Referer": "https://readfrog.app", "X-OpenRouter-Title": "Read Frog" }
    : undefined
}

export function getTopLevelReasoning(config: LLMProviderConfig): AISDKReasoning | undefined {
  return config.provider === "openai" || config.provider === "deepseek" || config.provider === "xai"
    ? config.reasoning
    : undefined
}
