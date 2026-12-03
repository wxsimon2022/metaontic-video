/**
 * Conservative input-size guard for text-model requests.
 * Provider limits are used only when explicitly supplied by that text model;
 * the video model capability profile must never be passed here as a substitute.
 * Character conversion is a safety estimate, not tokenizer usage.
 */
export interface TokenBudgetProfile {
  context_window?: number;
  contextWindow?: number;
  max_input_tokens?: number;
  maxInputTokens?: number;
  max_output_tokens?: number;
  maxOutputTokens?: number;
}

export interface TokenBudget {
  maxInputCharacters: number;
  source: 'explicit_model_limits_and_local_guard' | 'local_character_guard_only';
  outputReserveTokens: number;
  safetyReserveTokens: number;
  tokensPerCharacterEstimate: number;
}

const positive = (value: unknown) => Number.isFinite(Number(value)) && Number(value) > 0 ? Math.floor(Number(value)) : null;

export function resolveTokenBudget(profile: TokenBudgetProfile = {}, options: {
  maxInputCharacters?: number;
  defaultOutputReserveTokens?: number;
  safetyReserveTokens?: number;
  tokensPerCharacterEstimate?: number;
} = {}): TokenBudget {
  const hardCharacterLimit = positive(options.maxInputCharacters) ?? 80_000;
  const defaultOutputReserve = positive(options.defaultOutputReserveTokens) ?? 12_000;
  const outputReserveTokens = Math.min(defaultOutputReserve,
    positive(profile.max_output_tokens ?? profile.maxOutputTokens) ?? defaultOutputReserve);
  const safetyReserveTokens = positive(options.safetyReserveTokens) ?? 1_024;
  const tokensPerCharacterEstimate = positive(options.tokensPerCharacterEstimate) ?? 3;
  const limits = [hardCharacterLimit];
  const context = positive(profile.context_window ?? profile.contextWindow);
  const input = positive(profile.max_input_tokens ?? profile.maxInputTokens);
  if (context !== null) limits.push(Math.max(0, Math.floor((context - outputReserveTokens - safetyReserveTokens) / tokensPerCharacterEstimate)));
  if (input !== null) limits.push(Math.max(0, Math.floor((input - safetyReserveTokens) / tokensPerCharacterEstimate)));
  return {
    maxInputCharacters: Math.min(...limits),
    source: context !== null || input !== null ? 'explicit_model_limits_and_local_guard' : 'local_character_guard_only',
    outputReserveTokens,
    safetyReserveTokens,
    tokensPerCharacterEstimate,
  };
}
