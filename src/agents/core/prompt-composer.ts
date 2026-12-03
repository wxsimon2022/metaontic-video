import { performanceForGenres } from '../skills/performance.js';
import { creativeProfileRules, resolveCreativeProfile } from './creative-profile.js';
import { cinematicRules } from '../contracts/cinematic-rules.js';
import { renderExampleLessons, type ExampleQuery } from '../examples/core.js';

/** Each block has an explicit owner; callers supply only the selected strategy and visual style. */
export interface PromptCompositionOptions {
  /** Evaluation-only ablations. Omitted sections retain production defaults. */
  disabledSections?: Array<'cinematic' | 'genre' | 'style' | 'profile' | 'performance' | 'examples'>;
  /** Only explicitly resolved ACTIVE local experience rules; never loads a library implicitly. */
  activeExperienceRules?: Array<{ experienceId:string; validationStatus:string; optimizationRule:string }>;
  experienceCharBudget?: number;
}

export function composePromptRules(task: string, genre = '', style = '', profile?: ReturnType<typeof resolveCreativeProfile>, exampleContext: Partial<ExampleQuery> = {}, options: PromptCompositionOptions = {}) {
  const disabled = new Set(options.disabledSections || []);
  let experienceBudget = Math.max(0, options.experienceCharBudget ?? 1200);
  const experienceRules = (options.activeExperienceRules || []).filter(item => item.validationStatus === 'ACTIVE')
    .map(item => `【已验证经验 ${item.experienceId}】${item.optimizationRule}`).filter(rule => {
      if (rule.length > experienceBudget) return false;
      experienceBudget -= rule.length;
      return true;
    });
  const extraSkills = ['creative', 'screenwriter', 'quick'].includes(task) ? profile?.requiredSkills : undefined;
  const selected = profile?.selected;
  const exampleRules = renderExampleLessons({
    ...exampleContext, task, genre: selected?.genres?.[0] || exampleContext.genre, style: selected?.styles?.[0] || exampleContext.style,
    narrative: selected?.narrative?.[0] || exampleContext.narrative,
    cinematography: selected?.cinematography?.[0] || exampleContext.cinematography,
    mood: selected?.mood?.[0] || exampleContext.mood,
  });
  return [...new Set([
    !disabled.has('cinematic') && cinematicRules(task, extraSkills),
    !disabled.has('genre') && genre,
    !disabled.has('style') && style,
    !disabled.has('profile') && profile && creativeProfileRules(profile, task),
    !disabled.has('performance') && profile && ['screenwriter', 'character', 'storyboard', 'quick'].includes(task) && performanceForGenres(profile.genre),
    !disabled.has('examples') && exampleRules,
    experienceRules.length ? `【本地适用经验】仅用于修正对应问题，不覆盖用户硬约束。\n${experienceRules.join('\n')}` : '',
  ].filter(Boolean))].join('\n');
}

export const VISUAL_STYLE_BOUNDARY = '视觉风格只控制镜头、光线、颜色、构图与材质。保留已指定的人物、地点、事实、动作和对白；不从风格推断视频类型，也不从类型默认选定风格。';
