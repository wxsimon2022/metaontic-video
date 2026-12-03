import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { audioCases, audioFixture } from '../examples/audio-cases.mjs';

const root = process.cwd();
const baseline = 'b857dbb';

async function moduleFor(contents, old = false) {
  const plugins = old ? [{
    name: 'v84-baseline',
    setup(builder) {
      builder.onLoad({ filter: /\.ts$/ }, args => {
        const file = path.relative(root, args.path);
        if (!file.startsWith('src/')) return;
        return { contents: execFileSync('git', ['show', baseline + ':' + file], { encoding:'utf8' }), loader:'ts' };
      });
    },
  }] : [];
  const { outputFiles } = await build({
    stdin: { contents, resolveDir:root }, bundle:true, write:false, format:'esm', platform:'node', plugins,
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
}

const baselineExports = `
export { roleInstructions } from './src/businesses/film-production/roles/index.ts';
export { compileSeedancePrompt } from './src/businesses/video-generation/providers/seedance-prompt.ts';
`;
const [old,current] = await Promise.all([
  moduleFor(baselineExports,true),
  moduleFor(baselineExports + `
    export { validateAudio } from './src/agents/quality/audio-validator.ts';
    export { renderShotAudio, segmentAudioMarker } from './src/agents/adapters/seedance/audio-compiler.ts';
  `),
]);
const roleState = { duration_ms:15000, project_spec:{work_type:'DRAMA',profile_revision:'1'} };
const roles = ['screenwriter','storyboard','prompt-engineer','reviewer'].map(role => ({
  role, before:old.roleInstructions(roleState,role), after:current.roleInstructions(roleState,role),
}));
const cases = audioCases.map(item => {
  const fixture = audioFixture(item);
  const state = { artifacts:{script:{data:fixture.script},assets:{data:fixture.assets}} };
  let validationError;
  try {
    current.validateAudio('script',fixture.script,state);
    current.validateAudio('shots',{shots:fixture.shots},state);
  } catch (error) { validationError = error.message; }
  const segments = fixture.shots.map((shot,index) => {
    const lines = fixture.script.dialogue.filter(line=>shot.dialogue_refs.includes(line.dialogue_id));
    const raw = [item.input,...lines.map(line=>line.speaker_id+'说{'+line.exact_text+'}')].join('\n');
    const spec = {
      model:fixture.model, mode:index?'extend':'generate', creativeIntent:raw, seconds:fixture.seconds,
      ratio:'9:16', resolution:'720p', generateAudio:true, referenceAssets:index?['reference_video']:[],
    };
    const before = old.compileSeedancePrompt(spec);
    if (validationError) return { shot, before:before.prompt, after:null, status:'LOCAL_BLOCKED', reason:validationError };
    const after = current.compileSeedancePrompt({
      ...spec, creativeIntent:[raw,current.renderShotAudio(shot,fixture.assets,fixture.script),current.segmentAudioMarker([shot])].join('\n'),
    });
    const blocked = after.issues.some(issue=>issue.level==='ERROR');
    return {
      shot, before:before.prompt, after:blocked?null:after.prompt,
      status:blocked?'LOCAL_BLOCKED':'LOCAL_VALIDATED',
      modelCheck:after.issues,
      originalDialoguePreserved:!blocked && lines.every(line=>after.prompt.includes('{'+line.exact_text+'}')),
    };
  });
  return { id:item.id, input:item.input, model:fixture.model, voiceProfiles:fixture.assets.characters,
    pronunciationDictionary:fixture.script.pronunciation_dictionary || [], segments, actualPaidCalls:0,
    unverified:'真实发音、口型、音色、重叠和声画同步未实测。' };
});
await writeFile('docs/prompts/V8.5-AUDIO-CASE-RESULTS.json',JSON.stringify({
  baseline, scope:'静态规则、确切提示词和本地结构校验', roles, cases,
},null,2)+'\n');
console.log(`${cases.length} cases, ${roles.length} complete role prompt comparisons`);
