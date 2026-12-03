import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const built = await build({
  stdin: { contents: "export { CREATIVE_GUIDANCE, FILM_WORKFLOW_GUIDANCE, INTENT_GUIDANCE } from './src/businesses/film-production/prompts/guidance.ts';", resolveDir: process.cwd() },
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const guidance = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

test('导演式交互提示尊重当前项目、少问问题并由状态机决定确认', () => {
  const all = `${guidance.CREATIVE_GUIDANCE}\n${guidance.FILM_WORKFLOW_GUIDANCE}\n${guidance.INTENT_GUIDANCE}`;
  for (const phrase of [
    '信息足够时直接推进', '通常问一个问题', '专业细节由当前角色自行设计',
    '用户给完整提示词要求直接执行时不重做创意策划', '“其他不变”',
    'ASK_QUESTION', 'REQUEST_CONFIRMATION', 'PREPARE_GENERATION',
    '不授予付费视频生成权限', '多个合理对象时先read并只问一个消歧问题',
  ]) assert.ok(all.includes(phrase), phrase);
  assert.match(guidance.CREATIVE_GUIDANCE, /不先发固定问卷/);
  assert.match(guidance.INTENT_GUIDANCE, /不跨项目取资料/);
});
