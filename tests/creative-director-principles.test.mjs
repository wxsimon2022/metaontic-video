import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const built = await build({
  stdin: { contents: "export { default } from './src/agents/prompts/creative-director.ts';", resolveDir: process.cwd() },
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const promptModule = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

test('Creative Director 主动创作、少问关键问题并保留真实审批门禁', async () => {
  const prompt = promptModule.default;
  for (const rule of [
    '不要求每个任务依次经过全部角色',
    '用户无需学习提示词',
    '明确对白默认逐字保留',
    '用户给完整提示词并要求直接生成时，不重新策划创意',
    '只在关键信息不足、存在核心歧义或约束冲突会改变作品结果时提问',
    '用户说“你决定”“自由发挥”或“帮我完善”时主动承担决定',
    '局部修改只更新用户指定内容及其必要下游',
    '仅通过系统正式生成确认机制提交视频任务',
  ]) assert.ok(prompt.includes(rule), `missing rule: ${rule}`);
  assert.doesNotMatch(prompt, /Creative→内部审核→用户创意审批→Screenwriter→内部审核/);

  const docs = await readFile(new URL('../docs/engineering/agent-prompts.md', import.meta.url), 'utf8');
  for (const rule of ['## Creative Director 核心交互', '不要求每个任务依次经过全部角色', '不得把沉默、鼓励性反馈或创意确认解释为付费视频生成授权']) {
    assert.ok(docs.includes(rule), `engineering prompt reference out of sync: ${rule}`);
  }
});
