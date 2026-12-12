import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { audioCases, audioFixture } from '../src/agents/examples/audio-cases.mjs';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export { validateArtifact } from './src/businesses/film-production/artifacts/artifact.service.ts';
    export { compileProduction } from './src/businesses/film-production/workflows/workflow.engine.ts';
    export { validateAudio } from './src/agents/quality/audio-validator.ts';
    export { renderShotAudio, segmentAudioMarker } from './src/agents/adapters/seedance/audio-compiler.ts';
    export { pronunciationHints, mandarinNumberHints } from './src/agents/audio/pronunciation-dictionary.ts';
    export { compileSeedancePrompt, assertSeedancePrompt } from './src/businesses/video-generation/providers/seedance-prompt.ts';
  ` },
  bundle: true, write: false, platform: 'node', format: 'esm',
});
const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

function context(fixture) {
  return {duration_ms:fixture.seconds*1000*fixture.shots.length,
    artifacts:{script:{revision:2,data:fixture.script},assets:{data:fixture.assets}}};
}
function render(fixture, shot, index) {
  const guidance = api.renderShotAudio(shot,fixture.assets,fixture.script);
  const lines = fixture.script.dialogue.filter(line=>shot.dialogue_refs.includes(line.dialogue_id));
  const original = lines.map(line=>`角色说{${line.exact_text}}`).join('\n');
  const mode = index?'extend':'generate';
  return api.compileSeedancePrompt({
    model:fixture.model, mode, seconds:fixture.seconds, ratio:'9:16', resolution:'720p', generateAudio:true,
    referenceAssets:index?['reference_video']:[],
    creativeIntent:[original,guidance,api.segmentAudioMarker([shot])].join('\n'),
  });
}
for (const item of audioCases) {
  test(`V8.5 audio: ${item.id}`, () => {
    const fixture = audioFixture(item);
    const state = context(fixture);
    api.validateAudio('script',fixture.script,state);
    if (item.error === 'AUDIO_DIALOGUE_BUDGET') {
      assert.throws(()=>api.validateArtifact('shots',{shots:fixture.shots},state),/AUDIO_DIALOGUE_BUDGET/);
      return;
    }
    api.validateArtifact('shots',{shots:fixture.shots},state);
    for (const [index,shot] of fixture.shots.entries()) {
      const compiled = render(fixture,shot,index);
      if (item.error) {
        assert.throws(()=>api.assertSeedancePrompt(compiled),error=>error.code===item.error);
        continue;
      }
      api.assertSeedancePrompt(compiled);
      for (const line of fixture.script.dialogue.filter(line=>shot.dialogue_refs.includes(line.dialogue_id))) {
        assert.ok(compiled.prompt.includes(`{${line.exact_text}}`));
      }
      if (item.expect) assert.ok(compiled.prompt.includes(item.expect));
      if (item.omit) assert.ok(!compiled.prompt.includes(item.omit));
      assert.doesNotMatch(compiled.prompt,/声音方案：有声|<speak>|"start_ms"/);
    }
  });
}

test('dictionary prioritizes user and contextual readings, detects equal priority conflict, and keeps SKUs literal', () => {
  const rows = [
    {original_text:'长',pronunciation:'cháng',source:'verified'},
    {original_text:'长',pronunciation:'zhǎng',source:'user',dialogue_id:'D1'},
    {original_text:'地名',pronunciation:'未经证实',source:'inferred'},
  ];
  assert.deepEqual(api.pronunciationHints(rows,'D1','长'),['长读音为zhǎng']);
  assert.deepEqual(api.pronunciationHints(rows,'D2','长地名'),['长读音为cháng']);
  assert.throws(()=>api.pronunciationHints([...rows,{...rows[1],pronunciation:'cháng'}],'D1','长'),/AUDIO_PRONUNCIATION_CONFLICT/);
  assert.deepEqual(api.mandarinNumberHints('118元，15秒，2026年，5%，型号A15。'),
    ['118元读作一百一十八元','15秒读作十五秒','2026年读作二零二六年','5%读作百分之五']);
});

test('audio guard rejects wrong order, overlaps, unsupported external service and silent with tracks', () => {
  const fixture = audioFixture(audioCases[1]);
  const state = context(fixture);
  const base = fixture.shots[0];
  const mutate = change => {
    const shot = structuredClone(base);
    change(shot.sound_design);
    api.validateAudio('shots',{shots:[shot]},state);
  };
  assert.throws(()=>mutate(d=>{d.cues[1].start_ms=4000}),/AUDIO_DIALOGUE_OVERLAP/);
  assert.throws(()=>mutate(d=>{[d.cues[0].dialogue_id,d.cues[1].dialogue_id]=[d.cues[1].dialogue_id,d.cues[0].dialogue_id]}),/AUDIO_DIALOGUE_ORDER/);
  assert.throws(()=>mutate(d=>{d.strategy='external'}),/AUDIO_EXTERNAL_UNSUPPORTED/);
  assert.throws(()=>mutate(d=>{d.strategy='silent'}),/AUDIO_LOCKED_MODE_CONFLICT/);
  assert.throws(()=>mutate(d=>{d.ambience_only=true;d.no_music=true;}),/AUDIO_LOCKED_MODE_CONFLICT.*有口播时使用 native 并关闭 ambience_only/);
  assert.doesNotThrow(()=>mutate(d=>{d.ambience_only=false;d.no_music=true;}));
});

test('locked language and accent cannot be silently replaced under the same approved script', () => {
  const fixture = audioFixture(audioCases.find(item=>item.edit==='accent'));
  const state = context(fixture);
  const original = structuredClone(fixture.assets);
  Object.assign(original.characters[0].voice_profile,{language:'普通话',accent:'普通话',locked_attributes:['language','accent']});
  state.artifacts.assets = {source_revisions:{script:2},data:original};
  assert.throws(()=>api.validateAudio('assets',fixture.assets,state),/AUDIO_LOCKED_VOICE/);
  state.artifacts.script.revision = 3;
  api.validateAudio('assets',fixture.assets,state);
});

test('runtime refuses silent-design conflicts and keeps original mute parameter', () => {
  const spec = {
    model:'doubao-seedance-2-0',mode:'generate',creativeIntent:'空镜\n【声音方案：无声】',
    seconds:5,ratio:'9:16',resolution:'720p',referenceAssets:[],
  };
  const denied = api.compileSeedancePrompt({...spec,generateAudio:true});
  assert.throws(()=>api.assertSeedancePrompt(denied),/声音设计与实际音频开关/);
  const compiled = api.compileSeedancePrompt({...spec,generateAudio:false});
  api.assertSeedancePrompt(compiled);
  assert.doesNotMatch(compiled.prompt,/声音方案|一人说完/);
});

test('professional compilation binds offscreen narration across two approved segments without repasting lines', () => {
  const fixture = audioFixture(audioCases.find(item=>item.narration));
  const state = context(fixture);
  Object.assign(state, { project_id:'audio-fixture', approvals:{creative:1,script:2} });
  Object.assign(fixture.script, {
    screenplay:'# 维修', chapters:[{chapter_id:'C',duration_ms:60000,scene_ids:['room']}],
    scenes:[{scene_id:'room',chapter_id:'C',duration_ms:60000}],
  });
  Object.assign(state.artifacts, {
    creative:{revision:1,data:{theme:'观察维修',logline:'观察车辆维修'}},
    shots:{data:{shots:fixture.shots}},
    prompts:{data:{prompts:fixture.script.dialogue.map((line,index)=>({
      shot_id:fixture.shots[index].shot_id, prompt:'旁白说{'+line.exact_text+'}',
    }))}},
    review:{data:{score:90,issues:[],passed:true}},
  });
  const result = api.compileProduction(state, [{kind:'generate',seconds:30},{kind:'extend',seconds:30}], '9:16','720p');
  const [first, second] = result.specification.segmentPrompts;
  assert.match(first,/画外旁白由甲/);
  assert.match(second,/继承前段相同话筒距离、声线和语言/);
  assert.match(second,/【声音方案：有声】/);
  assert.ok(!second.includes(fixture.script.dialogue[0].exact_text));
  assert.equal(second.split(fixture.script.dialogue[1].exact_text).length,2);
});
