import { facialExpressions } from '../../../agents/skills/performance.js';

type Source = 'user' | 'reference' | 'inferred' | 'creative';
type Attribute = { key: string; value: string; source: Source };
type ActorState = { character_id: string; position?: string; posture?: string; gaze?: string; gaze_target_id?: string; emotion?: string; costume_id?: string };
type PropState = { prop_id: string; holder_id?: string; position?: string };
type Beat = {
  actor_id: string; start_ms: number; end_ms: number; action: string;
  target_id?: string; prop_ids?: string[]; dialogue_id?: string; expression?: keyof typeof facialExpressions;
};
interface ShotPerformance {
  entry?: ActorState[];
  exit?: ActorState[];
  props_start?: PropState[];
  props_end?: PropState[];
  beats?: Beat[];
  transition_reason?: string;
  emotion_trigger?: string;
  overlap_dialogue_reason?: string;
  costume_change_reason?: string;
}

const actorKeys = ['position', 'posture', 'gaze', 'gaze_target_id', 'emotion', 'costume_id'] as const;
const sources = new Set(['user', 'reference', 'inferred', 'creative']);
const nonempty = (value: unknown): value is string => typeof value === 'string' && Boolean(value.trim());
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));

function list<T>(value: unknown, id: string): T[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 200 || value.some(entry => !object(entry))) throw Error('INVALID_PERFORMANCE_LIST:' + id);
  return value as T[];
}

function checkBible(assets: any, state: any) {
  const cast = new Set(assets.characters.map(character => character.character_id));
  const prior = state.artifacts.assets;
  const locked = new Map<string, Attribute[]>();
  if (prior && Number.isInteger(state.artifacts.script?.revision) && prior.source_revisions?.script === state.artifacts.script.revision) {
    for (const actor of prior.data.characters || []) {
      locked.set(actor.character_id, (actor.performance_profile?.attributes || []).filter(attr => ['user', 'reference'].includes(attr.source)));
    }
  }
  for (const actor of assets.characters) {
    const profile = actor.performance_profile;
    if (profile !== undefined && !object(profile)) throw Error('INVALID_CHARACTER_PROFILE:' + actor.character_id);
    const attributes = list<Attribute>(profile?.attributes, actor.character_id);
    if (new Set(attributes.map(attr => attr.key)).size !== attributes.length ||
        attributes.some(attr => !nonempty(attr.key) || !nonempty(attr.value) || !sources.has(attr.source))) throw Error('INVALID_CHARACTER_ATTRIBUTES:' + actor.character_id);
    for (const attr of locked.get(actor.character_id) || []) {
      if (!attributes.some(entry => entry.key === attr.key && entry.value === attr.value && entry.source === attr.source))
        throw Error('LOCKED_CHARACTER_ATTRIBUTE:' + actor.character_id + ':' + attr.key);
    }
    for (const relation of list<{character_id: string; behavior: string}>(profile?.relationships, actor.character_id)) {
      if (!cast.has(relation.character_id) || relation.character_id === actor.character_id || !nonempty(relation.behavior))
        throw Error('INVALID_CHARACTER_RELATIONSHIP:' + actor.character_id);
    }
  }
}

function checkShot(shot: any, script: any, assets: any, previous?: any) {
  const current = shot.performance as ShotPerformance;
  const id = shot.shot_id;
  if (!object(current)) throw Error('INVALID_SHOT_PERFORMANCE:' + id);
  const cast = new Set(shot.character_ids || []);
  const props = new Set(shot.prop_ids || []);
  const costume = new Map((assets?.characters || []).flatMap(actor => (actor.costumes || []).map(item => [item.costume_id, actor.character_id])));
  const dialogue = new Map<string, any>((script?.dialogue_lines || script?.dialogue || []).map(line => [line.dialogue_id, line]));
  const entry = list<ActorState>(current.entry, id);
  const exit = list<ActorState>(current.exit, id);
  const startProps = list<PropState>(current.props_start, id);
  const endProps = list<PropState>(current.props_end, id);
  const beats = list<Beat>(current.beats, id);
  if ([current.transition_reason, current.emotion_trigger, current.overlap_dialogue_reason, current.costume_change_reason]
    .some(reason => reason !== undefined && !nonempty(reason))) throw Error('INVALID_PERFORMANCE_REASON:' + id);
  for (const actors of [entry, exit]) {
    if (new Set(actors.map(actor => actor.character_id)).size !== actors.length || actors.some(actor =>
      !cast.has(actor.character_id) || actorKeys.some(key => actor[key] !== undefined && !nonempty(actor[key])) ||
      actor.gaze_target_id !== undefined && (!cast.has(actor.gaze_target_id) || actor.gaze_target_id === actor.character_id) ||
      actor.costume_id !== undefined && (costume.get(actor.costume_id) !== actor.character_id || !shot.costume_ids?.includes(actor.costume_id))))
      throw Error('INVALID_PERFORMANCE_ACTOR_STATE:' + id);
  }
  for (const states of [startProps, endProps]) {
    if (new Set(states.map(prop => prop.prop_id)).size !== states.length || states.some(prop =>
      !props.has(prop.prop_id) || prop.position !== undefined && !nonempty(prop.position) ||
      prop.holder_id !== undefined && !cast.has(prop.holder_id) ||
      (prop.holder_id === undefined && prop.position === undefined))) throw Error('INVALID_PERFORMANCE_PROP_STATE:' + id);
  }
  const byTime = [...beats].sort((a, b) => a.start_ms - b.start_ms);
  const actorEnd = new Map<string, number>();
  const spoken = new Set<string>();
  let speechEnd = 0;
  for (const beat of byTime) {
    if (!cast.has(beat.actor_id) || !nonempty(beat.action) ||
        !(Number.isSafeInteger(beat.start_ms) && Number.isSafeInteger(beat.end_ms)) ||
        beat.start_ms < 0 || beat.end_ms <= beat.start_ms || beat.end_ms > shot.end_ms - shot.start_ms ||
        (beat.target_id !== undefined && (!cast.has(beat.target_id) || beat.target_id === beat.actor_id)) ||
        (beat.expression !== undefined && !Object.hasOwn(facialExpressions, beat.expression)) ||
        (beat.prop_ids !== undefined && (!Array.isArray(beat.prop_ids) || beat.prop_ids.some(prop => !props.has(prop)))))
      throw Error('INVALID_PERFORMANCE_BEAT:' + id);
    if ((actorEnd.get(beat.actor_id) ?? 0) > beat.start_ms) throw Error('PERFORMANCE_ACTION_OVERLAP:' + id + ':' + beat.actor_id);
    actorEnd.set(beat.actor_id, beat.end_ms);
    if (beat.dialogue_id !== undefined) {
      if (!shot.dialogue_refs?.includes(beat.dialogue_id) || dialogue.get(beat.dialogue_id)?.speaker_id !== beat.actor_id || spoken.has(beat.dialogue_id))
        throw Error('PERFORMANCE_DIALOGUE_SPEAKER:' + id + ':' + beat.dialogue_id);
      if (beat.start_ms < speechEnd && !current.overlap_dialogue_reason) throw Error('PERFORMANCE_SPEECH_OVERLAP:' + id);
      speechEnd = Math.max(speechEnd, beat.end_ms);
      spoken.add(beat.dialogue_id);
    }
  }
  for (const before of entry) {
    const after = exit.find(actor => actor.character_id === before.character_id);
    if (after && differs(before, after, ['position', 'posture', 'gaze', 'gaze_target_id']) &&
        !beats.some(beat => beat.actor_id === before.character_id))
      throw Error(`PERFORMANCE_ACTOR_ACTION_REQUIRED:${id}:${before.character_id}。进出镜状态发生变化时，把对应动作写入 performance.beats，填写 actor_id=${before.character_id}、镜头内相对 start_ms/end_ms 和 action；写在 entry/exit 的 action 不计入。情绪变化还需填写 performance.emotion_trigger。`);
    if (before.costume_id && after?.costume_id && before.costume_id !== after.costume_id && !current.costume_change_reason)
      throw Error('PERFORMANCE_COSTUME_CHANGE_REQUIRED:' + id + ':' + before.character_id);
    if (before.emotion && after?.emotion && before.emotion !== after.emotion &&
        (!nonempty(current.emotion_trigger) || !beats.some(beat => beat.actor_id === before.character_id)))
      throw Error('PERFORMANCE_EMOTION_TRIGGER_REQUIRED:' + id + ':' + before.character_id);
  }
  for (const before of startProps) {
    const after = endProps.find(prop => prop.prop_id === before.prop_id);
    if (after && (before.holder_id !== after.holder_id || differs(before, after, ['position'])) &&
        !beats.some(beat => beat.prop_ids?.includes(before.prop_id) &&
          (beat.actor_id === before.holder_id || beat.actor_id === after.holder_id || (!before.holder_id && !after.holder_id))))
      throw Error('PERFORMANCE_PROP_ACTION_REQUIRED:' + id + ':' + before.prop_id);
  }
  if (!previous?.performance || previous.scene_id !== shot.scene_id || current.transition_reason) return;
  for (const before of previous.performance.exit || []) {
    const after = entry.find(actor => actor.character_id === before.character_id);
    if (after && differs(before, after, actorKeys))
      throw Error('PERFORMANCE_ACTOR_DISCONTINUITY:' + previous.shot_id + ':' + id + ':' + before.character_id);
  }
  for (const before of previous.performance.props_end || []) {
    const after = startProps.find(prop => prop.prop_id === before.prop_id);
    if (after && (before.holder_id !== after.holder_id || differs(before, after, ['position'])))
      throw Error('PERFORMANCE_PROP_DISCONTINUITY:' + previous.shot_id + ':' + id + ':' + before.prop_id);
  }
}

function differs(before: object, after: object, keys: readonly string[]) {
  return keys.some(key => before[key] !== undefined && after[key] !== undefined && before[key] !== after[key]);
}

export function validatePerformance(stage: string, value: any, state: any) {
  if (stage === 'assets') checkBible(value, state);
  if (stage !== 'shots' || !Array.isArray(value.shots)) return;
  const script = state.artifacts.script?.data;
  const assets = state.artifacts.assets?.data;
  for (const [index, shot] of value.shots.entries()) {
    if (shot.performance !== undefined) checkShot(shot, script, assets, value.shots[index - 1]);
  }
}

/** Render only the approved current shot. Dialogue text remains in the existing prompt, exactly once. */
export function renderShotPerformance(shot: any, assets: any, script: any) {
  const content: ShotPerformance | undefined = shot.performance;
  if (!content) return '';
  const actors = assets?.characters || [];
  const label = (id: string) => {
    const actor = actors.find(entry => entry.character_id === id);
    return actor?.name || actor?.character_name || id;
  };
  const lines: string[] = [];
  for (const id of shot.character_ids || []) {
    const profile = actors.find(actor => actor.character_id === id)?.performance_profile;
    const anchor = (profile?.attributes || []).filter(attr => ['user', 'reference'].includes(attr.source))
      .map(attr => attr.key + '：' + attr.value).join('、');
    if (anchor) lines.push(label(id) + '保留已确认特征：' + anchor + '。');
    for (const relation of profile?.relationships || []) {
      if (shot.character_ids.includes(relation.character_id)) lines.push(label(id) + '与' + label(relation.character_id) + '：' + relation.behavior);
    }
  }
  if (content.transition_reason) lines.push('接镜变化依据：' + content.transition_reason);
  if (content.emotion_trigger) lines.push('情绪触发：' + content.emotion_trigger);
  if (content.costume_change_reason) lines.push('服装变化依据：' + content.costume_change_reason);
  if (content.overlap_dialogue_reason) lines.push('仅按已审情节处理抢话：' + content.overlap_dialogue_reason);
  const appendActors = (actors: ActorState[], time: string) => {
    for (const actor of actors) {
      const record = assets?.characters?.find(entry => entry.character_id === actor.character_id);
      const costume = record?.costumes?.find(entry => entry.costume_id === actor.costume_id);
      const gaze = actor.gaze_target_id ? '看向' + label(actor.gaze_target_id) : actor.gaze ? '看向' + actor.gaze : '';
      const observed = [actor.position, actor.posture, gaze, costume?.name || costume?.description].filter(Boolean);
      if (observed.length) lines.push(label(actor.character_id) + time + '：' + observed.join('、') + '。');
    }
  };
  const appendProps = (props: PropState[], time: string) => {
    for (const prop of props) {
      const name = assets?.props?.find(entry => entry.prop_id === prop.prop_id)?.name || prop.prop_id;
      const location = [prop.holder_id ? '由' + label(prop.holder_id) + '持有' : '', prop.position].filter(Boolean).join('，');
      lines.push(time + '道具' + name + '：' + location + '。');
    }
  };
  appendActors(content.entry || [], '起始');
  appendProps(content.props_start || [], '起始');
  for (const beat of [...(content.beats || [])].sort((a, b) => a.start_ms - b.start_ms)) {
    const dialogue = (script?.dialogue_lines || script?.dialogue || []).find(line => line.dialogue_id === beat.dialogue_id);
    const face = beat.expression ? '，可见反应：' + facialExpressions[beat.expression] : '';
    const target = beat.target_id ? '对' + label(beat.target_id) : '';
    lines.push(label(beat.actor_id) + target + '：' + beat.action + face + (dialogue ? '。此时由该人物说出本镜对应原台词，其他人物按已审核情节反应。' : '。'));
  }
  appendActors(content.exit || [], '收尾');
  appendProps(content.props_end || [], '收尾');
  return lines.length ? '【本镜表演与连续性】' + [...new Set(lines)].join(' ') : '';
}
