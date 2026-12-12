import './no-network-analytics.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { cinematicCases } from '../src/agents/examples/cinematic-cases.mjs';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export { cinematicRules } from './src/agents/contracts/cinematic-rules.ts';
    export { roleInstructions } from './src/businesses/film-production/roles/index.ts';
    export { scriptPrompt, writeScript } from './src/businesses/video-generation/providers/text.ts';
    export { scriptTool, parseCreativeProfileArgument } from './src/businesses/video-generation/tools/video-script.ts';
    export { checkedDialogue, assertLockedDialogue } from './src/businesses/video-generation/prompts/locked-dialogue.ts';
    export { buildGenerationPrompt, buildExtensionPrompt } from './src/businesses/video-generation/prompts/generation.ts';
    export { availableDimensions, hasContentProfile } from './src/businesses/film-production/profiles/profile.resolver.ts';
    export { createProjectSpec, configureProfile } from './src/businesses/film-production/projects/project.service.ts';
    export { buildPromptGuidance } from './src/businesses/video-generation/prompts/guidance.ts';
    export { WORKFLOW_DECISION_GUIDANCE } from './src/businesses/video-generation/prompts/orchestration.ts';
  ` }, bundle: true, write: false, platform: 'node', format: 'esm',
});
const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

for (const item of cinematicCases) {
  test(`V8.1 prompt fixture ${item.id}`, () => {
    if (item.route === 'image') {
      const prompt = api.buildGenerationPrompt({ prompt: item.input, seconds: item.duration, model: 'seedance-2-0', hasImageReference: true });
      assert.ok(prompt.includes(item.input));
      assert.match(prompt, /参考画面为视觉锚点.*保持已确定的主体外观/);
      assert.match(prompt, /不依赖精确时间戳/);
      return;
    }
    if (item.route === 'direction') {
      assert.match(api.cinematicRules('director'), /单改画幅保留剧情和对白/);
      assert.match(api.WORKFLOW_DECISION_GUIDANCE, /先原样作为制作方案候选/);
      return;
    }
    if (item.route === 'professional' || item.route === 'local-edit') {
      const state = { duration_ms: item.duration * 1000, script_policy: 'canonical_v1', project_spec: { work_type: item.type, profile_revision: '1' } };
      const prompt = api.roleInstructions(state, 'screenwriter');
      assert.match(prompt, /canonical_v1/);
      assert.match(prompt, item.route === 'professional' ? /真实环境|可核实细节/ : /局部修改.*revise/);
      return;
    }
    if (item.id === 'speech-overflow') {
      assert.throws(() => api.checkedDialogue(item.dialogue, item.duration), /等待用户选择延长视频或明确同意精简对白/);
      return;
    }
    const prompt = api.scriptPrompt({ idea: item.input, totalSeconds: item.duration, ratio: '9:16',
      work_type: item.type, lockedDialogue: api.checkedDialogue(item.dialogue, item.duration),
      plan: [{ kind: 'generate', seconds: item.duration }] });
    assert.ok(prompt.includes(item.input));
    assert.ok(prompt.includes(`第1段 ${item.duration} 秒`));
    assert.match(prompt, /恰好 1 行/);
    for (const line of item.dialogue || []) assert.ok(prompt.includes(`${line.speaker}：“${line.text}”`));
    if (item.type === 'COMMERCIAL') assert.match(prompt, /锁产品外观与标签/);
    if (item.id === 'oasis') assert.match(prompt, /航拍时说明起点、方向与终点/);
  });
}

test('continuation keeps a literal transition marker in dialogue', () => {
  const line = '妻子：“【过渡画面】只是标题。”';
  const prompt = api.buildExtensionPrompt({ prompt: `【过渡画面】保持固定机位\n${line}`, seconds: 5 });
  assert.ok(prompt.includes(line));
  assert.ok(prompt.includes('保持固定机位'));
});

test('direct composer refuses overflow rather than silently losing a locked suffix', () => {
  assert.throws(() => api.scriptPrompt({ idea: '甲'.repeat(4000) + '不加旁白' }), /分章.*硬约束/);
});

test('ordered exact dialogue checks reject paraphrases, missing attribution and swapped order', () => {
  const lines = cinematicCases[1].dialogue;
  const first = '妻子：“汤快凉了。”';
  const last = '丈夫：“我给你盛一碗。”';
  assert.doesNotThrow(() => api.assertLockedDialogue(lines, [first, last]));
  for (const invalid of [[last, first], ['妻子：“汤要凉了。”', last], [first, '我给你盛一碗。']]) {
    assert.throws(() => api.assertLockedDialogue(lines, invalid), /锁定对白/);
  }
});

test('real script tool sends one Mock text request per eligible run and zero for speech overflow', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'cinematic-dialogue-'));
  const previousHome = process.env.DSH_HOME;
  process.env.DSH_HOME = root;
  t.after(async () => {
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
    await rm(root, { recursive: true, force: true });
  });
  const id = '11111111-1111-4111-8111-111111111111';
  const sessionId = 'v81-mock';
  const owner = createHash('sha256').update(sessionId).digest('hex');
  const dir = path.join(root, 'metaontic-video', 'projects');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, id + '.json'), JSON.stringify({
    version: 1, id, owner, duration: 15, planning: { duration: 15, ratio: '9:16', resolution: '720p', steps: [{ kind: 'generate', seconds: 15 }] },
  }));
  const lines = cinematicCases[1].dialogue;
  let calls = 0;
  let second = '丈夫：“我给你盛一碗。”';
  t.mock.method(globalThis, 'fetch', async (_url, request) => {
    calls++;
    assert.match(request.body, /逐字|锁定/);
    const draft = `# 晚饭\n\n## 故事与场景剧本\n\n两人坐在餐桌旁。\n\n| 镜号 | 画面 | 时长 | 台词 |\n| --- | --- | --- | --- |\n| 1 | 两人坐在餐桌旁 | 15秒 | 妻子：“汤快凉了。” ${second} |\n`;
    return Response.json({ choices: [{ message: { content: draft }, finish_reason: 'stop' }] });
  });
  const tool = api.scriptTool({ connectionMode: 'metaontic', metaonticApiKey: 'mock-key', textModel: 'mock-text' });
  const exec = { agent: { session: { id: sessionId } } };
  const args = { projectId: id, idea: '两人坐在餐桌旁。', lockedDialogue: lines };
  await tool.execute(args, exec);
  assert.equal(calls, 1);
  second = '丈夫：“给你盛碗。”';
  await assert.rejects(tool.execute(args, exec), /锁定对白/);
  assert.equal(calls, 2);
  await assert.rejects(tool.execute({ ...args, lockedDialogue: [{ speaker: '妻子', text: '字'.repeat(90) }] }, exec), /未请求文本模型/);
  assert.equal(calls, 2);
});

test('same video type supports independently selected styles in quick text composition', () => {
  const idea = '展示350毫升玻璃杯，不改标签。';
  const brief = { idea, work_type: 'COMMERCIAL', totalSeconds: 15 };
  const plain = api.scriptPrompt(brief);
  assert.doesNotMatch(plain, /【视觉风格 /);
  for (const id of ['cinematic', 'realistic', 'commercial', 'nostalgic', 'minimalist', 'science_fiction']) {
    const prompt = api.scriptPrompt({ ...brief, style_profile: id });
    assert.ok(prompt.includes(idea));
    assert.match(prompt, /【作品类型 COMMERCIAL】/);
    assert.ok(prompt.includes('【视觉风格 ' + id + '】'));
  }
  assert.throws(() => api.scriptPrompt({ ...brief, style_profile: 'missing' }), /UNKNOWN_PROFILE_DIMENSION/);
  const mixedCase = api.scriptPrompt({ ...brief, style_profile: 'CINEMATIC' });
  assert.ok(mixedCase.includes('【视觉风格 cinematic】'));
});

test('普通脚本的 creativeProfile JSON 错误返回行列和缺失逗号提示', () => {
  assert.deepEqual(api.parseCreativeProfileArgument('{"genres":["COMEDY"],"styles":["CINEMATIC"]}'), { genres: ['COMEDY'], styles: ['CINEMATIC'] });
  assert.throws(
    () => api.parseCreativeProfileArgument('{"genres":["comedy" "drama"]}'),
    error => /INVALID_CREATIVE_PROFILE_JSON/.test(error.message) && /第 1 行第 \d+ 列/.test(error.message) && /逗号/.test(error.message),
  );
  assert.throws(() => api.parseCreativeProfileArgument('[]'), /INVALID_CREATIVE_PROFILE_JSON.*顶层必须是 JSON 对象/);
});

test('professional style is an independent dimension and style-only revision retains approvals', () => {
  assert.ok(api.availableDimensions().style_profile.some(profile => profile.id === 'minidv'));
  assert.equal(api.hasContentProfile({ style_profile: 'commercial' }), false);
  const projectSpec = api.createProjectSpec('作品', '保持已有台词', 15000, {
    work_type: 'DOCUMENTARY', genre: 'documentary', style_profile: 'nostalgic',
  });
  const state = {
    revision: 3, duration_ms: 15000, project_spec: projectSpec, approvals: { creative: 1, script: 2 },
    artifacts: { creative: { revision: 1 }, script: { revision: 2 }, shots: { revision: 3 } },
  };
  const changed = api.configureProfile(state, { style_profile: 'science_fiction', change_scope: 'visual_only' }, 3);
  assert.deepEqual(changed.approvals, state.approvals);
  assert.equal(changed.project_spec.genre, 'documentary');
  assert.equal(changed.project_spec.work_type, 'DOCUMENTARY');
  assert.equal(changed.artifacts.shots.stale, true);
  assert.match(api.roleInstructions(changed, 'storyboard'), /【视觉风格 science_fiction】/);
  assert.match(api.roleInstructions(changed, 'storyboard'), /事实门禁/);
});

test('short scripts and professional camera roles receive scene-based capture rules', () => {
  const state = { duration_ms: 80000, project_spec: {}, artifacts: {} };
  const short = api.scriptPrompt({ idea: '室内对话切到夜景', totalSeconds: 15, ratio: '16:9' });
  const storyboard = api.roleInstructions(state, 'storyboard');
  const engineer = api.roleInstructions(state, 'prompt-engineer');
  for (const prompt of [short, storyboard, engineer, api.buildPromptGuidance({})]) {
    assert.match(prompt, /按场景的叙事重点、动作速度、光比和参考图设计帧率、快门与曝光/);
    assert.match(prompt, /明显运动.*「帧率」「快门」「曝光」三项/);
    assert.match(prompt, /帧率参考值（fps.*快门参考值（秒或角度.*相对曝光参考值（EV/);
    assert.match(prompt, /24 fps 实时.*1\/48 秒.*以人物面部测光为基准 −0.3 EV/);
    assert.match(prompt, /静态或低运动场景仅按画面需要写相关项/);
    assert.match(prompt, /不把帧率、快门或曝光写成已保证的接口参数/);
  }
  assert.match(api.buildPromptGuidance({}), /发起审核前核对分镜及对应逐段提示词均写齐三项/);
  assert.match(short, /现有画面栏/);
  assert.match(engineer, /写进最终 prompt/);
  const camera = '夜景人物经过窗边，24fps电影感，180°快门质感，霓虹高光保有细节。';
  assert.ok(api.buildGenerationPrompt({ prompt: camera, seconds: 15 }).includes(camera));
});

test('show generated role images without invoking vision on a text-only model', () => {
  const guidance = api.buildPromptGuidance({});
  assert.match(guidance, /角色参考图只需向用户展示，无需调用read_image/);
  assert.match(guidance, /模型未声明图像输入时.*直接在正文内嵌原图.*让用户确认角色外观/);
});

test('script and storyboard prompts ask for visual progression within the existing number of segments', () => {
  const state = { duration_ms: 80000, project_spec: {}, artifacts: {} };
  const prompts = [
    api.scriptPrompt({ idea: '连续跟拍河边骑行', totalSeconds: 30 }),
    api.roleInstructions(state, 'storyboard'),
    api.buildPromptGuidance({}),
  ];
  for (const prompt of prompts) {
    assert.match(prompt, /每段先选一个观众值得看的变化/);
    assert.match(prompt, /关键画面.*前后景如何分层、光从哪里来.*动作触发、镜头最后停在哪里/);
    assert.match(prompt, /商品可用侧光交代材料纹理.*安静场景可用固定机位/);
    assert.match(prompt, /相邻段是否一直盯着同一个部位.*把下一段焦点移到动作结果、人物视线或环境变化/);
    assert.match(prompt, /连续长镜可通过主体位置、前后景关系和画面焦点自然变化.*不增加生成段/);
  }
});

test('dynamic design is shared by live, ordinary and professional prompt authoring', () => {
  const state = { duration_ms: 80000, project_spec: {}, artifacts: {} };
  for (const prompt of [
    api.buildPromptGuidance({}),
    api.scriptPrompt({ idea: '跑过胡同', totalSeconds: 15 }),
    api.roleInstructions(state, 'storyboard'),
    api.roleInstructions(state, 'prompt-engineer'),
    api.cinematicRules('designer'),
  ]) {
    assert.equal(prompt.split('【动态设计】').length, 2);
    assert.match(prompt, /口播用目光.*航拍用空间揭示与视差.*运动用速度、发力、重心与惯性/);
    assert.match(prompt, /起点→动作展开→反馈→自然结束/);
    assert.match(prompt, /出稿前内部自检.*剔除自检、评分、推理/);
    assert.doesNotMatch(prompt, /一般优先低缓连续小动作|默认平视和固定机位/);
  }
});

test('normal and professional authoring preserve separate shots inside the same paid segment', () => {
  const state={duration_ms:15000,project_spec:{work_type:'DRAMA',profile_revision:'1'},artifacts:{}};
  const script=api.scriptPrompt({idea:'公园跑步',totalSeconds:15,plan:[{kind:'generate',seconds:15}]});
  assert.match(script,/恰好 1 行.*每行对应一个生成段/);
  assert.match(script,/画面栏.*逐镜描述景别、机位、主要动作与接点/);
  assert.match(api.buildPromptGuidance({}),/逐镜传入同一条执行提示词/);
  for(const role of ['storyboard','prompt-engineer']) {
    const prompt=api.roleInstructions(state,role);
    assert.match(prompt,/按时长、动作、对白、参考与模型能力决定镜数/);
    assert.match(prompt,/动作或视线匹配/);
    assert.doesNotMatch(prompt,/15s 通常尽量少镜头/);
  }
});
