
export type RequestedAudio = 'native' | 'silent' | 'external';

/** Existing integration synthesizes a mixed video soundtrack; no external speech adapter is configured. */
export function resolveAudioStrategy(requested: RequestedAudio | undefined, nativeAudio: boolean | null) {
  if (requested === 'silent') return 'silent';
  if (requested === 'external' || requested === 'native' && nativeAudio !== true) return 'unsupported';
  if (requested === 'native') return 'native';
  return 'legacy';
}
