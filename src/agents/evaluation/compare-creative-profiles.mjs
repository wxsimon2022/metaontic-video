import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';
import { creativeProfileCases } from '../examples/creative-profile-cases.mjs';

const { outputFiles } = await build({
  stdin: {
    contents: "export {scriptPrompt} from './src/businesses/video-generation/providers/text.ts';",
    resolveDir: process.cwd(),
  },
  platform: 'node',
  format: 'esm',
  bundle: true,
  write: false,
});
const { scriptPrompt } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const cases = creativeProfileCases.map(({ id, seconds, idea, choices, common }) => {
  const brief = { idea, totalSeconds: seconds, ratio: '9:16', plan: [{ kind: 'generate', seconds }] };
  const variants = choices.map(choice => {
    const profile = { ...common, ...choice };
    const prompt = scriptPrompt({ ...brief, creative_profile: profile });
    return { profile, prompt, bytes: Buffer.byteLength(prompt), inputPreserved: prompt.includes(idea),
      durationPreserved: prompt.includes(`第1段 ${seconds} 秒`), actualModelCalls: 0 };
  });
  return { id, seconds, idea, distinct: new Set(variants.map(variant => variant.prompt)).size, variants };
});
await writeFile('docs/prompts/V8.2-CASE-RESULTS.json', JSON.stringify({
  revision: '8.2.0',
  scope: '实际组装出的快速脚本请求提示词。本地确定性验证，未生成文本或视频。',
  cases,
}, null, 2) + '\n');
console.log(`${cases.length} cases, ${cases.reduce((sum, item) => sum + item.variants.length, 0)} locally composed prompts`);
