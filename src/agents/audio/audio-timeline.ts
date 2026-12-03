import type { RequestedAudio } from './audio-strategy-resolver.js';

export const soundTracks = ['dialogue','narration','ambience','foley','sfx','music'] as const;
export interface SoundCue {
  track: typeof soundTracks[number];
  start_ms: number;
  end_ms: number;
  dialogue_id?: string;
  listener_ids?: string[];
  performance?: string;
  sound?: string;
  action?: string;
  pause_ms?: number;
  rate?: number;
  lip_sync?: boolean;
}
export interface SoundDesignSpecification {
  strategy?: RequestedAudio;
  no_music?: boolean;
  ambience_only?: boolean;
  cues?: SoundCue[];
  mixing_intent?: string;
  continuity?: string;
  overlap_reason?: string;
}
export interface VoiceProfile {
  language?: string;
  accent?: string;
  timbre?: string;
  pitch?: string;
  speaking_style?: string;
}
export const AUDIO_MARKER = { native: '【声音方案：有声】', silent: '【声音方案：无声】', external: '【声音方案：外部】' } as const;
