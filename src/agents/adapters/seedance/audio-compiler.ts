import { AUDIO_MARKER, type SoundDesignSpecification, type VoiceProfile } from '../../audio/audio-timeline.js';
import { mandarinNumberHints, pronunciationHints } from '../../audio/pronunciation-dictionary.js';

const trackLabels = { dialogue:'画内对白', narration:'画外旁白', ambience:'环境声', foley:'动作拟音', sfx:'音效', music:'配乐' };

/** Keep the approved dialogue in the existing prompt. Add only the performance and mixing instructions. */
export function renderShotAudio(shot: any, assets: any, script: any) {
  const design: SoundDesignSpecification | undefined = shot.sound_design;
  if (!design) return '';
  const actors = assets?.characters || [];
  const actorFor = (id: string) => actors.find(actor => actor.character_id === id);
  const nameFor = (id: string) => actorFor(id)?.name || actorFor(id)?.character_name || id;
  const rows: string[] = [];
  if (design.strategy === 'silent') return '该镜保持无声。';
  if (design.ambience_only) rows.push('该镜仅保留已说明的环境声，不增加人声、拟音或配乐。');
  if (design.no_music) rows.push('该镜无背景音乐。');
  if (design.mixing_intent) rows.push('声音主次：' + design.mixing_intent + '。');
  if (design.continuity) rows.push('声音衔接：' + design.continuity + '。');
  if (design.overlap_reason) rows.push('已审抢话依据：' + design.overlap_reason + '，实际重叠效果待听审。');
  for (const cue of [...(design.cues || [])].sort((a, b) => a.start_ms - b.start_ms)) {
    if (cue.track !== 'dialogue' && cue.track !== 'narration') {
      rows.push(trackLabels[cue.track] + '：' + cue.sound + (cue.action ? '，随' + cue.action + '发生' : '') + '。');
      continue;
    }
    const line = (script.dialogue || []).find(item => item.dialogue_id === cue.dialogue_id);
    if (!line) continue;
    const voice: VoiceProfile = actorFor(line.speaker_id)?.voice_profile || {};
    const language = line.language || voice.language;
    const accent = line.accent || voice.accent;
    const identity = [language, accent, voice.pitch, voice.timbre, voice.speaking_style]
      .filter(value => typeof value === 'string' && value.trim());
    const hints = pronunciationHints(script.pronunciation_dictionary || [], line.dialogue_id, line.exact_text);
    if (/^(?:普通话|zh-CN$)/i.test(language || '') || accent === '普通话') {
      const existing = new Set(hints.map(hint => hint.split('读音为', 1)[0]));
      hints.push(...mandarinNumberHints(line.exact_text).filter(hint => !existing.has(hint.split('读作', 1)[0])));
    }
    const action = cue.action ? '，对应动作：' + cue.action : '';
    const pause = cue.pause_ms ? '，留出自然停顿' : '';
    const pace = cue.rate === undefined ? '' : cue.rate < 3.5 ? '，按已审安排自然放缓' : cue.rate > 4 ? '，按已审安排略紧凑但不吞字' : '，保持自然匀速';
    const listeners = cue.listener_ids?.length ? '，' + cue.listener_ids.map(nameFor).join('、') + '倾听' : '';
    rows.push(trackLabels[cue.track] + '由' + nameFor(line.speaker_id) + '按对应原句发声' +
      (identity.length ? '，沿用' + identity.join('、') : '') + (cue.performance ? '，' + cue.performance : '') +
      action + pace + pause + listeners + '。');
    if (hints.length) rows.push('仅用于该原句的读音提示：' + hints.join('；') + '。不要朗读这些说明，不改原文字面或字幕。');
    if (cue.lip_sync) rows.push('发声时面部朝向清楚，保持说话人口部动作与原句对应，倾听者自然闭口；实际口型须试看。');
  }
  if (!design.mixing_intent && (design.cues || []).some(cue => cue.track === 'dialogue' || cue.track === 'narration'))
    rows.push('原对白和旁白优先，环境及音乐保持在其下，不覆盖字音。');
  return [...new Set(rows)].join(' ');
}

export function segmentAudioMarker(shots: any[]) {
  const designs: SoundDesignSpecification[] = shots.map(shot => shot.sound_design).filter(Boolean);
  if (designs.some(item => item.strategy === 'external')) return AUDIO_MARKER.external;
  if (shots.length && designs.length === shots.length && designs.every(item => item.strategy === 'silent')) return AUDIO_MARKER.silent;
  if (designs.some(item => item.strategy === 'native' || item.ambience_only || item.cues?.length)) return AUDIO_MARKER.native;
  return '';
}
