import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { materializeSeedanceCase, seedance20, seedance25, seedanceCases } from '../src/agents/examples/seedance-cases.mjs';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from './src/businesses/video-generation/providers/seedance-prompt.ts';
    export { buildGenerationBody, buildRequestBody } from './src/businesses/video-generation/providers/seedance.ts';
    export { videoCapabilities } from './src/businesses/video-generation/providers/capabilities.ts';
  ` }, bundle: true, write: false, platform: 'node', format: 'esm',
});
const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

for (const item of seedanceCases) {
  test(`Seedance V8.3: ${item.id}`, () => {
    const specs = materializeSeedanceCase(item);
    const results = specs.map(api.compileSeedancePrompt);
    for (const [index, result] of results.entries()) {
      assert.equal(result.revision, '8.3.0');
      if (item.error) {
        assert.throws(() => api.assertSeedancePrompt(result), error => error.code === item.error);
        continue;
      }
      api.assertSeedancePrompt(result);
      const original = specs[index].creativeIntent.replace(/^\[\d+–\d+ms\] /gm, '');
      for (const event of original.split('\n')) assert.ok(result.prompt.includes(event));
      for (const line of item.lockedConstraints || []) assert.ok(result.prompt.includes(line));
      assert.ok(result.prompt.includes(`生成 ${specs[index].seconds} 秒`));
      if (item.warning) assert.ok(result.issues.some(issue => issue.level === 'WARNING' && issue.code === item.warning));
      if (item.id === 'dance-reference') assert.equal(result.requestRatio, 'adaptive');
      if (item.compareRatio) {
        const revised = api.compileSeedancePrompt({ ...specs[index], ratio: item.compareRatio });
        assert.equal(revised.prompt, result.prompt);
        assert.equal(revised.requestRatio, item.compareRatio);
      }
    }
    if (item.segments) {
      assert.equal(specs.reduce((sum, segment) => sum + segment.seconds, 0), 60);
      assert.match(results[1].prompt, /^向后延长视频1/);
    }
  });
}

test('model-based text projection preserves authored actions and checks gaps and overlap', () => {
  const spec = materializeSeedanceCase(seedanceCases[2])[0];
  const old = api.compileSeedancePrompt(spec);
  const omni = api.compileSeedancePrompt({ ...spec, model: seedance25 });
  assert.match(old.prompt, /镜头1： 两位老人/);
  assert.doesNotMatch(old.prompt, /\[0–7000ms\]/);
  assert.match(omni.prompt, /\[0–7000ms\]/);
  for (const start of [6000, 8000]) {
    const invalid = api.compileSeedancePrompt({ ...spec, creativeIntent: spec.creativeIntent.replace('[7000–15000ms]', `[${start}–15000ms]`) });
    assert.throws(() => api.assertSeedancePrompt(invalid), /重叠、空档/);
  }
});

test('2.5 flash uses ten-image limit and real request preserves media roles, seed and mode', async () => {
  const config = { model: seedance25, connectionMode: 'volcengine' };
  const flash = 'doubao-seedance-2-5-flash-260628';
  const referenceImages = Array.from({ length: 11 }, (_, n) => `https://example.invalid/ref-${n}.png`);
  assert.equal(api.videoCapabilities(flash).reference_image_limit, 10);
  await assert.rejects(api.buildGenerationBody({ ...config, model: flash }, { prompt: '保持人物', referenceImages }, 10), /10 张/);
  const draft = await api.buildGenerationBody(config, { prompt: '保留动作', firstFrameUrl: referenceImages[0],
    lastFrameUrl: referenceImages[1], ratio: '9:16', resolution: '720p', seed: 14 }, 10);
  assert.equal(draft.body.ratio, 'adaptive');
  assert.equal(draft.body.seed, 14);
  assert.deepEqual(draft.body.content.slice(1).map(item => item.role), ['first_frame', 'last_frame']);
  assert.ok(draft.notes.some(note => note.includes('adaptive')));
  const follow = api.buildRequestBody(config, { prompt: '接续原动作', duration: 10, ratio: '9:16' }, 'https://example.invalid/clip.mp4');
  assert.equal(follow.body.omni_reference_task_type, 'extend');
  assert.equal(follow.body.ratio, 'adaptive');
  assert.equal(follow.body.content[1].role, 'reference_video');
  assert.equal(api.videoCapabilities(seedance20).reference_image_limit, 9);
  assert.equal(api.videoCapabilities('custom-model').seedance_family, null);
});

test('overlong guidance and mute warnings do not truncate or add an audio directive', () => {
  const spec = materializeSeedanceCase(seedanceCases[0])[0];
  const original = '甲'.repeat(600) + '\n人物说{别改原话。}';
  const compiled = api.compileSeedancePrompt({ ...spec, creativeIntent: original, generateAudio: false });
  assert.ok(compiled.prompt.includes(original));
  assert.doesNotMatch(compiled.prompt, /一人说完/);
  assert.ok(compiled.issues.some(issue => issue.code === 'SEEDANCE_PROMPT_GUIDANCE'));
  assert.ok(compiled.issues.some(issue => issue.code === 'SEEDANCE_MUTED_DIALOGUE'));
});
