import { dialogueDirector } from '../prompts/dialogue-director.js';
import { soundDirector } from '../prompts/sound-director.js';
import { storytelling, duration } from '../skills/storytelling.js';
import { cinematography, cameraMovement, sceneCapture } from '../skills/cinematography.js';
import { lighting, color } from '../skills/lighting.js';
import { composition, artDirection } from '../skills/composition.js';
import { performance, performanceDirection } from '../skills/performance.js';
import { dialogue, sound } from '../skills/sound-design.js';
import { editing } from '../skills/editing.js';
import { continuity } from '../skills/continuity.js';
import { quality } from '../quality/prompt-review.js';
import { execution } from '../adapters/model-execution.js';

/** Join the existing role instructions by task. IDs are independent of package and project schema versions. */
export const CINEMATIC_PROMPT_REVISION = '8.1.0';

const rules = {
  intent: '先辨认表达目标、类型和希望观众感受到的变化。区分 Locked（用户明确的人物、地点、动作、原话、规格与禁项）、Inferred（可纠正的推断）、Creative（可发挥的细节），仅将其写入现有字段。只问会改变结果的缺项。完整方案直接沿用；仅改一句对白只动该句及受影响时间，单改画幅保留剧情和对白，完整提示词按原文作为候选并核对实际规格。',
  storytelling,
  cinematography,
  cameraMovement,
  sceneCapture,
  composition,
  lighting,
  color,
  artDirection,
  performance,
  performanceDirection,
  dialogue,
  dialogueDirector,
  sound,
  soundDirector,
  editing,
  continuity,
  duration,
  execution,
  quality,
} as const;

const tasks: Record<string, readonly (keyof typeof rules)[]> = {
  director: ['intent'],
  creative: ['intent', 'storytelling', 'duration'],
  screenwriter: ['storytelling', 'performance', 'performanceDirection', 'dialogue', 'dialogueDirector', 'editing', 'duration'],
  character: ['artDirection', 'performance', 'performanceDirection'],
  scene: ['artDirection', 'composition', 'lighting', 'color'],
  storyboard: ['execution', 'cinematography', 'cameraMovement', 'sceneCapture', 'composition', 'lighting', 'editing', 'continuity', 'performanceDirection'],
  'prompt-engineer': ['execution', 'sceneCapture', 'continuity', 'sound', 'soundDirector', 'dialogue'],
  reviewer: ['quality'],
  quick: ['intent', 'execution', 'storytelling', 'cinematography', 'sceneCapture', 'performance', 'performanceDirection', 'dialogue', 'dialogueDirector', 'sound', 'soundDirector', 'duration'],
  designer: ['intent', 'execution', 'quality'],
};

export function cinematicRules(task: string, extraSkills: readonly string[] = []) {
  const taskKeys = tasks[task];
  if (!taskKeys) return '';
  const skills = extraSkills.filter((key): key is keyof typeof rules => Object.hasOwn(rules, key));
  const keys = [...new Set([...taskKeys, ...skills])];
  return keys ? '【影视执行规则】\n' + keys.map(key => '· ' + rules[key]).join('\n') : '';
}
