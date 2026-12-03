import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { audioCases } from '../src/agents/examples/audio-cases.mjs';
import { cinematicCases } from '../src/agents/examples/cinematic-cases.mjs';
import { performanceCases } from '../src/agents/examples/performance-cases.mjs';
import { creativeProfileCases } from '../src/agents/examples/creative-profile-cases.mjs';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export { cinematicLibrary, ExampleRegistry, validateLibrary, findNearDuplicateExamples, retrieveExamples, selectExamples, renderExampleLessons } from './src/agents/examples/core.ts';
    export { validateCreativeExamples } from './src/agents/quality/example-validator.ts';
    export { createExampleCandidate } from './src/agents/examples/candidates.ts';
    export { composePromptRules } from './src/agents/core/prompt-composer.ts';
  ` }, bundle:true, write:false, platform:'node', format:'esm',
});
let api;
try { api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64')); }
catch (error) { throw new Error(`V8.6 test bundle load failed: ${error.name}: ${error.message}`); }
const positiveExamples=api.cinematicLibrary.filter(item=>item.exampleType!=='negative');
const negativeExamples=api.cinematicLibrary.filter(item=>item.exampleType==='negative');

test('V8.6 provides 35 authored core examples, 10 reusable skill examples and 30 reviewed negative patterns', () => {
  assert.equal(positiveExamples.length,48);
  assert.equal(positiveExamples.filter(item=>item.id.startsWith('core-')).length,35);
  assert.equal(positiveExamples.filter(item=>item.id.startsWith('skill-')).length,10);
  assert.equal(positiveExamples.filter(item=>item.genre==='product-ad'||item.genre==='commercial').length,17);
  const commercialComplete=positiveExamples.filter(item=>item.id.startsWith('commercial-complete-'));
  assert.equal(commercialComplete.length,3);
  assert.deepEqual(new Set(commercialComplete.map(item=>item.tags.find(tag=>['agriculture','beauty','home'].includes(tag)))),new Set(['agriculture','beauty','home']));
  assert.ok(commercialComplete.every(item=>item.originalUserInput&&item.creativeBrief&&item.script&&item.storyboard&&item.soundDesign&&item.finalPrompt&&item.knownRisks.length));
  assert.equal(negativeExamples.length,30);
  assert.equal(api.cinematicLibrary.length,78);
  assert.equal(new Set(api.cinematicLibrary.map(item=>item.id)).size,78);
  assert.deepEqual(api.validateLibrary(),[]);
  assert.deepEqual(api.validateCreativeExamples(api.cinematicLibrary),[]);
  assert.ok(positiveExamples.every(item=>item.source==='original-authored'&&item.validationStatus==='REVIEWED'));
  assert.ok(positiveExamples.every(item=>item.reviewEvidence&&!/真实生成成功/u.test(item.reviewEvidence)));
});

const scenarios = [
  ['short drama','screenwriter','short-drama','夫妻餐桌对话，原台词不改'],
  ['comedy','creative','comedy','农村老人凳子响，留出反应停顿'],
  ['product ad','prompt-engineer','product-ad','展示梨切面，不编造甜度'],
  ['documentary','director','documentary','观察农人开渠，不编人物经历'],
  ['talking head','screenwriter','talking-head','普通话口播，眼神看镜头'],
  ['landscape','storyboard','landscape','沙漠绿洲高位远景，参考地貌'],
  ['image-to-video','prompt-engineer','image-to-video','参考人物只转头，衣着不变'],
  ['dance','storyboard','dance','全身两步重心转移后站稳'],
  ['animation','creative','animation','纸船沿水迹移动，折痕一致'],
  ['long-form','screenwriter','multi-segment','三章果园劳动，人物服装连续'],
  ['cinematography','storyboard','short-drama','固定双人中景只保留一个机位'],
  ['performance','character','comedy','得意转尴尬，用动作表达'],
  ['audio','sound','documentary','克制旁白叠真实环境音'],
  ['negative-review','reviewer','short-drama','检查多余人物和意图漂移'],
  ['incompatible-model','prompt-engineer','image-to-video','模型不匹配过滤'],
  ['local-edit','screenwriter','short-drama','只改一句对白并保留其他内容'],
  ['simple-task','prompt-engineer','product-ad','5秒静物一个光线变化'],
  ['style-difference','storyboard','product-ad','同一产品使用极简主义表达'],
  ['locked-constraints','reviewer','comedy','不增加人物，不改原话'],
  ['retrieval-query','creative','documentary','真实生活观察，不增加旁白事实'],
];
for (const [id,task,genre,queryText] of scenarios) {
  test(`V8.6 retrieval scenario: ${id}`, () => {
    const result = api.selectExamples({task,genre,queryText,duration:15,mode:'text-to-video',tokenBudget:700});
    assert.ok(result.selected.length<=3);
    assert.ok(result.estimatedPromptChars<=result.budget);
    if (id==='incompatible-model') {
      const candidate={...positiveExamples.find(item=>item.genre==='image-to-video'),applicableModels:['model-a']};
      assert.equal(api.retrieveExamples({task,genre,queryText,mode:'image-to-video',model:'model-z'},[candidate]).length,0);
    }
  });
}

test('retrieval is role-specific, duplicate-aware, budget-limited and safely degrades without a match', () => {
  const script = api.retrieveExamples({task:'screenwriter',genre:'comedy',queryText:'两位老人凳子响'});
  const sound = api.retrieveExamples({task:'sound',genre:'documentary',queryText:'环境声 旁白'});
  assert.notDeepEqual(script.slice(0,2).map(row=>row.item.id),sound.slice(0,2).map(row=>row.item.id));
  assert.equal(api.selectExamples({task:'screenwriter',queryText:'zzzxxyy',tokenBudget:0}).selected.length,0);
  assert.equal(api.renderExampleLessons({task:'reviewer',queryText:'完全不相关 qqqxyz',genre:'none',tokenBudget:0}), '');
});

test('review-only negative examples are scoped to reviewer; model and low-status cases are excluded', () => {
  const query={task:'screenwriter',genre:'comedy',queryText:'对话'};
  assert.ok(api.retrieveExamples(query).every(row=>row.item.exampleType!=='negative'));
  const candidate={...positiveExamples[0],validationStatus:'DRAFT',id:'draft-example'};
  assert.equal(api.retrieveExamples({...query,genre:candidate.genre},[candidate]).length,0);
  assert.ok(api.retrieveExamples({task:'reviewer',genre:'cross-genre',queryText:'串词'},negativeExamples).length>0);
});

test('registry keeps versions, enables rollback and blocks duplicate/lower version replacement', () => {
  const registry=new api.ExampleRegistry([positiveExamples[0]]);
  const newer={...positiveExamples[0],version:2,title:'Updated'};
  registry.register(newer);
  assert.deepEqual(registry.versions(newer.id),[1,2]);
  registry.setVersion(newer.id,1);
  assert.equal(registry.get(newer.id).title,positiveExamples[0].title);
  assert.throws(()=>registry.register(newer),/EXAMPLE_VERSION_ALREADY_EXISTS/);
  registry.setEnabled(newer.id,false);
  assert.equal(registry.get(newer.id).enabled,false);
});

test('near-duplicate check catches repeated instructional content without rejecting different methods', () => {
  const first=positiveExamples.find(item=>item.id==='core-short-drama-01');
  const duplicate={...first,id:'near-duplicate',version:1};
  assert.deepEqual(api.findNearDuplicateExamples([first,duplicate]),[[first.id,duplicate.id]]);
  assert.deepEqual(api.findNearDuplicateExamples([first,positiveExamples.find(item=>item.id==='core-short-drama-02')]),[]);
});

test('private work candidate requires explicit authorization and remains outside shared registry', () => {
  const input={userAuthorized:true,projectId:'p1',originalIdea:'私人创意',approvedPlan:'已批准方案',finalPrompt:'模型提示词'};
  assert.throws(()=>api.createExampleCandidate({...input,userAuthorized:false}),/REQUIRES_USER_AUTHORIZATION/);
  const candidate=api.createExampleCandidate(input);
  assert.equal(candidate.status,'DRAFT');
  assert.ok(!api.cinematicLibrary.some(item=>item.id===candidate.id));
});

test('prompt composer injects only compact role-relevant examples and locks their priority below user constraints', () => {
  const result=api.composePromptRules('quick','','',undefined,{queryText:'想拍两位农村老人凳子响',genre:'comedy',duration:15,hardConstraints:['不增加人物']});
  assert.match(result,/案例库 8\.6\.0/u);
  assert.match(result,/只借鉴创作方法，不复制人物/u);
  assert.match(result,/用户硬约束、已确认成果和模型能力优先/u);
  assert.match(result,/不增加人物/u);
});

test('existing V8.1-V8.5 fixture sets remain available as regression assets', () => {
  assert.ok(cinematicCases.length>=15);
  assert.ok(performanceCases.length>=10);
  assert.ok(audioCases.length>=18);
  assert.ok(creativeProfileCases.length>=6);
});
