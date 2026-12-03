import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { materializePerformanceCase, performanceCases } from '../examples/performance-cases.mjs';

const baseline = 'e8456ba';
const root = process.cwd();
async function moduleFor(contents, old = false) {
  const plugins = old ? [{
    name: 'v83-baseline',
    setup(builder) {
      builder.onLoad({ filter: /\.ts$/ }, args => {
        const file = path.relative(root, args.path);
        if (!file.startsWith('src/')) return;
        return { contents: execFileSync('git', ['show', baseline + ':' + file], { encoding: 'utf8' }), loader: 'ts' };
      });
    },
  }] : [];
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: root }, bundle: true, write: false, platform: 'node', format: 'esm', plugins,
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
}
const roles = "export { roleInstructions } from './src/businesses/film-production/roles/index.ts';";
const [previous, current] = await Promise.all([
  moduleFor(roles, true),
  moduleFor(roles + `
    export * from './src/businesses/film-production/validation/performance.validator.ts';
    export { compileSeedancePrompt } from './src/businesses/video-generation/providers/seedance-prompt.ts';
  `),
]);
const roleState = { duration_ms: 15000, project_spec: { work_type: 'DRAMA', profile_revision: '1' } };
const rolePrompts = ['character','screenwriter','storyboard','prompt-engineer','reviewer'].map(role => ({
  role, before: previous.roleInstructions(roleState, role), after: current.roleInstructions(roleState, role),
}));
const cases = performanceCases.map(item => {
  const fixture = materializePerformanceCase(item);
  const state = { artifacts: { assets: {data:fixture.assets}, script: {data:fixture.script} } };
  let reason = null;
  try {
    current.validatePerformance('assets', fixture.assets, state);
    current.validatePerformance('shots', {shots:fixture.shots}, state);
  } catch (error) { reason = error.message; }
  const shots = fixture.shots.map((shot,index) => {
    const mode = item.segmented && index ? 'extend' : 'generate';
    const spec = {
      model:'seedance-2-0', mode, creativeIntent:fixture.before, seconds:shot.duration_ms/1000,
      ratio:'9:16', resolution:'720p', generateAudio:true,
      referenceAssets:mode==='extend'?['reference_video','reference_image']:item.reference?['reference_image']:[],
    };
    const before = current.compileSeedancePrompt(spec).prompt;
    if (reason) return { shot, before, after:null };
    const performance = current.renderShotPerformance(shot,fixture.assets,fixture.script);
    const compiled = current.compileSeedancePrompt({ ...spec, creativeIntent: fixture.before + '\n' + performance });
    return { shot, before, performance, after: compiled.prompt, issues:compiled.issues };
  });
  return {
    id:item.id, originalInput:item.input, characterBible:fixture.assets.characters, fixedDialogue:fixture.script.dialogue,
    shots, outcome:reason?'LOCAL_BLOCKED':'LOCAL_VALIDATED', reason, actualModelCalls:0,
    unverified:'演员表演、实际外观、口型、自然度和视频动作结果未生成或验证。',
  };
});
await writeFile('docs/prompts/V8.4-PERFORMANCE-CASES.json', JSON.stringify({ baseline, scope:'静态规则及确定性投影', rolePrompts, cases },null,2)+'\n');
console.log(`${cases.length} cases, ${rolePrompts.length} complete role comparisons`);
