import { performanceForGenres } from '../skills/performance.js';
import { creativeProfileRules, resolveCreativeProfile } from './creative-profile.js';
import { cinematicRules } from '../contracts/cinematic-rules.js';

/** Each block has an explicit owner; callers supply only the selected strategy and visual style. */
export function composePromptRules(task: string, genre = '', style = '', profile?: ReturnType<typeof resolveCreativeProfile>) {
  const extraSkills = ['creative', 'screenwriter', 'quick'].includes(task) ? profile?.requiredSkills : undefined;
  return [...new Set([
    cinematicRules(task, extraSkills),
    genre,
    style,
    profile && creativeProfileRules(profile, task),
    profile && ['screenwriter', 'character', 'storyboard', 'quick'].includes(task) && performanceForGenres(profile.genre),
  ].filter(Boolean))].join('\n');
}

export const VISUAL_STYLE_BOUNDARY = '视觉风格只控制镜头、光线、颜色、构图与材质。保留已指定的人物、地点、事实、动作和对白；不从风格推断视频类型，也不从类型默认选定风格。';
