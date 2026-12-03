import { validateLibrary } from '../examples/core.js';
import type { CreativeExample } from '../examples/schema.js';

const RESTRICTED_CLAIMS = /销量第一|七天美白|治愈|保证口型同步|百分之百一致/u;
export function validateCreativeExamples(items: CreativeExample[]) {
  const issues: Array<{level:'ERROR'|'WARNING';code:string}> = validateLibrary(items).map(code => ({ level: 'ERROR', code }));
  for (const item of items) {
    if (item.exampleType === 'negative') continue;
    const claims = [item.finalPrompt,item.script,item.creativeBrief].filter(Boolean).join('\n');
    if (RESTRICTED_CLAIMS.test(claims) && !item.knownRisks.some(risk=>/虚构|未经验证/u.test(risk)))
      issues.push({level:'WARNING',code:`UNVERIFIED_CLAIM:${item.id}`});
    if (item.validationStatus === 'REVIEWED' && /视频验证通过|真实生成成功/u.test(item.reviewEvidence || ''))
      issues.push({level:'ERROR',code:`STATUS_EVIDENCE_MISMATCH:${item.id}`});
    if (item.source === 'authorized-user-work' && !/授权/u.test(item.reviewEvidence || ''))
      issues.push({level:'ERROR',code:`USER_WORK_WITHOUT_AUTHORIZATION:${item.id}`});
  }
  return issues;
}
