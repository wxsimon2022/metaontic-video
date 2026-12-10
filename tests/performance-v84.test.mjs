import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { materializePerformanceCase, performanceCases } from '../src/agents/examples/performance-cases.mjs';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from './src/businesses/film-production/validation/performance.validator.ts';
    export { validateArtifact } from './src/businesses/film-production/artifacts/artifact.service.ts';
    export { reviseEntities } from './src/businesses/film-production/artifacts/artifact.version.ts';
    export { compileProduction } from './src/businesses/film-production/workflows/workflow.engine.ts';
    export { compileSeedancePrompt } from './src/businesses/video-generation/providers/seedance-prompt.ts';
  ` }, bundle: true, write: false, platform: 'node', format: 'esm',
});
const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
function fixtureState(fixture) {
  return { revision: 3, duration_ms: fixture.shots.at(-1).end_ms,
    approvals: { creative: 1, script: 2 },
    artifacts: {
      creative: { revision: 1, data: {} }, script: { revision: 2, data: fixture.script },
      assets: { revision: 3, source_revisions: {script:2}, data: fixture.assets }, shots: {revision:3,data:{shots:fixture.shots}},
    } };
}

for (const item of performanceCases) {
  test(`V8.4 performance: ${item.id}`, () => {
    const fixture = materializePerformanceCase(item);
    const state = fixtureState(fixture);
    api.validatePerformance('assets', fixture.assets, state);
    if (item.error) {
      assert.throws(() => api.validateArtifact('shots', { shots: fixture.shots }, state), new RegExp(item.error));
      return;
    }
    api.validateArtifact('shots', { shots: fixture.shots }, state);
    for (const [index, shot] of fixture.shots.entries()) {
      const direction = api.renderShotPerformance(shot, fixture.assets, fixture.script);
      const creativeIntent = fixture.before + '\n' + direction;
      const mode = item.segmented && index ? 'extend' : 'generate';
      const compiled = api.compileSeedancePrompt({
        model: 'seedance-2-0', mode, creativeIntent, seconds: shot.duration_ms / 1000, ratio: '9:16', resolution: '720p',
        generateAudio: true, referenceAssets: mode === 'extend' ? ['reference_video', 'reference_image'] : item.reference ? ['reference_image'] : [],
      });
      assert.ok(compiled.prompt.includes(item.input));
      for (const line of fixture.script.dialogue) {
        assert.ok(compiled.prompt.includes(line.exact_text));
        assert.ok(!direction.includes(line.exact_text));
      }
      assert.doesNotMatch(compiled.prompt, /"actor_id"|\[object Object\]/);
      if (item.segmented && index) assert.match(compiled.prompt, /视频1.*|保持对应主体/);
    }
  });
}

test('clothing-only and mood-only edits preserve unrelated assets, locked identity, and script approvals', () => {
  const fixture = materializePerformanceCase(performanceCases.find(item => item.revision === 'costume'));
  const state = fixtureState(fixture);
  const actor = structuredClone(fixture.assets.characters[0]);
  actor.costumes[0].name = '同一人物已确认的新外套';
  const updated = api.reviseEntities(state, 'assets', [{ collection: 'characters', entity: actor }], 3);
  assert.deepEqual(updated.approvals, state.approvals);
  assert.deepEqual(updated.artifacts.assets.data.characters[0].performance_profile, actor.performance_profile);
  actor.performance_profile.attributes[0].value = '其他人';
  assert.throws(() => api.reviseEntities(state, 'assets', [{ collection: 'characters', entity: actor }], 3), /LOCKED_CHARACTER_ATTRIBUTE/);
  const shot = structuredClone(fixture.shots[0]);
  shot.performance.beats[0].expression = 'hesitant';
  const reworked = api.reviseEntities(state, 'shots', [{collection:'shots',entity:shot}],3);
  assert.deepEqual(reworked.approvals, state.approvals);
  assert.deepEqual(reworked.artifacts.assets, state.artifacts.assets);
});

test('missing metadata remains compatible and an intentional time jump can declare changed state', () => {
  const fixture = materializePerformanceCase(performanceCases.find(item => item.id === 'prop-continuity-error'));
  const state = fixtureState(fixture);
  fixture.shots[1].performance.transition_reason = '剧本已明确切到归还道具后的时间点';
  api.validateArtifact('shots', { shots: fixture.shots }, state);
  delete fixture.shots[1].performance;
  api.validateArtifact('shots', { shots: fixture.shots }, state);
});

test('professional production compilation projects the approved state into each segment', () => {
  const fixture = materializePerformanceCase(performanceCases.find(item => item.segmented));
  const state = fixtureState(fixture);
  state.project_id = 'fixture';
  state.artifacts.creative.data = {theme:'观察修理',logline:'修理师完成原动作'};
  Object.assign(state.artifacts.script.data, {
    screenplay:'# 修理师', chapters:[{chapter_id:'C',duration_ms:30_000,scene_ids:['room']}],
    scenes:[{scene_id:'room',chapter_id:'C',duration_ms:30_000}],
  });
  state.artifacts.prompts = { data: { prompts:[
    {shot_id:'S1',prompt:'修理师在修理台前站稳。'}, {shot_id:'S2',prompt:'修理师继续同一动作。'},
  ] } };
  state.artifacts.review = { data: { score:90, issues:[], passed:true } };
  const result = api.compileProduction(state, [
    {kind:'generate',seconds:15}, {kind:'extend',seconds:15},
  ], '9:16', '720p');
  const [first, next] = result.specification.segmentPrompts;
  assert.match(first, /甲收尾.*修理台前/);
  assert.match(next, /甲起始.*修理台前/);
  assert.match(next, /保留已确认特征.*同一参考图人物/);
  assert.doesNotMatch(first, /握住原零件/);
  assert.match(next, /握住原零件/);
});

test('a local quote edit preserves the other line and marks only its shot for downstream review', () => {
  const item = performanceCases.find(value => value.revision === 'dialogue');
  const fixture = materializePerformanceCase(item);
  const state = fixtureState(fixture);
  Object.assign(state.artifacts.script.data, {
    screenplay: '# 对话', chapters: [{chapter_id:'C',duration_ms:15000,scene_ids:['room']}],
    scenes: [{scene_id:'room',chapter_id:'C',duration_ms:15000}],
  });
  state.artifacts.script.data.dialogue[1].exact_text = '我过一会回来。';
  const first = structuredClone(state.artifacts.script.data.dialogue[0]);
  const proposal = { ...state.artifacts.script.data.dialogue[1], exact_text: '等我回来。' };
  const result = api.reviseEntities(state,'script',[{collection:'dialogue',entity:proposal}],3);
  assert.deepEqual(result.artifacts.script.data.dialogue[0],first);
  assert.equal(result.artifacts.script.data.dialogue[1].exact_text,'等我回来。');
  assert.deepEqual(result.last_change.affected_shot_ids,['S1']);
  assert.equal(result.approvals.creative,1);
  assert.equal(result.approvals.script,undefined);
});

test('actor transition points to a timed beat when action was placed on the exit state', () => {
  const shot = {
    shot_id: 'SH08', start_ms: 0, end_ms: 4000, character_ids: ['C1'],
    performance: {
      entry: [{character_id: 'C1', position: '厨房口'}],
      exit: [{character_id: 'C1', position: '桌边', action: '走到桌边坐下'}],
    },
  };
  const state = {artifacts: {}};
  assert.throws(() => api.validatePerformance('shots', {shots: [shot]}, state),
    /PERFORMANCE_ACTOR_ACTION_REQUIRED:SH08:C1.*performance\.beats.*actor_id=C1/);
  shot.performance.beats = [{actor_id: 'C1', start_ms: 0, end_ms: 3500, action: '走到桌边坐下'}];
  api.validatePerformance('shots', {shots: [shot]}, state);
});
