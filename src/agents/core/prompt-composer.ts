import { cinematicRules } from '../contracts/cinematic-rules.js';

/** Each block has an explicit owner; callers supply only the selected strategy and visual style. */
export function composePromptRules(task: string, genre = '', style = '') {
  return [cinematicRules(task), genre, style].filter(Boolean).join('\n');
}

export const VISUAL_STYLE_BOUNDARY = '视觉风格只控制镜头、光线、颜色、构图与材质。保留已指定的人物、地点、事实、动作和对白；不从风格推断视频类型，也不从类型默认选定风格。';
