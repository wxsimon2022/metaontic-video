import { estimateDialogueMs, exceedsDialogueBudget } from '../optimization/dialogue-budget.js';
import type { SoundCue } from './audio-timeline.js';

export function scheduleDialogue(cues: SoundCue[], lineById: Map<string, any>, allowOverlap: boolean, shotId: string) {
  const spoken = cues.filter(cue => cue.track === 'dialogue' || cue.track === 'narration').sort((a, b) => a.start_ms - b.start_ms);
  const used = new Set<string>();
  const speakerEnd = new Map<string, number>();
  let latest = 0;
  for (const cue of spoken) {
    const line = lineById.get(cue.dialogue_id);
    if (!line || used.has(cue.dialogue_id)) throw Error('AUDIO_DIALOGUE_REFERENCE:' + shotId);
    if ((!allowOverlap && cue.start_ms < latest) || cue.start_ms < (speakerEnd.get(line.speaker_id) || 0))
      throw Error('AUDIO_DIALOGUE_OVERLAP:' + shotId);
    const estimate = estimateDialogueMs(line.exact_text, {
      language: line.language, rate: cue.rate, pauseMs: cue.pause_ms,
    });
    if (exceedsDialogueBudget(estimate, cue.end_ms - cue.start_ms))
      throw Error('AUDIO_DIALOGUE_BUDGET:' + shotId + ':' + cue.dialogue_id + '。请保留原话，由用户选择延长、精简或按完整句分段。');
    used.add(cue.dialogue_id);
    latest = Math.max(latest, cue.end_ms);
    speakerEnd.set(line.speaker_id, cue.end_ms);
  }
  return spoken;
}
