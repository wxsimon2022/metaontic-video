import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { cinematicCases } from '../examples/cinematic-cases.mjs';
const cwd=process.cwd();
// Run from the repository root with dependencies installed and the baseline commit available.
const baseline = 'b2275e4';
const contents=`
export {roleInstructions,routeIntent} from './src/businesses/film-production/roles/index.ts';
export {buildPromptGuidance} from './src/businesses/video-generation/prompts/guidance.ts';
export {creativeVideoDesigner} from './src/agents/creative-video-designer/index.ts';
export {scriptPrompt} from './src/businesses/video-generation/providers/text.ts';
export {buildGenerationPrompt} from './src/businesses/video-generation/prompts/generation.ts';
export {WORKFLOW_DECISION_GUIDANCE} from './src/businesses/video-generation/prompts/orchestration.ts';
export {FILM_WORKFLOW_GUIDANCE, ORCHESTRATION_GUIDANCE, INTENT_GUIDANCE, PRODUCTION_STRATEGY_GUIDANCE} from './src/businesses/film-production/prompts/guidance.ts';`;
async function load(before) {
 const plugins=before?[{name:'checked-in-baseline',setup(builder){
  builder.onLoad({filter:/\.ts$/},args=>{
   const rel=path.relative(cwd,args.path);
   if(!rel.startsWith('src/'))return;
   return {contents:execFileSync('git',['show',baseline+':'+rel],{encoding:'utf8'}),loader:'ts'};
  });
 }}]:[];
 const {outputFiles}=await build({stdin:{contents,resolveDir:cwd},plugins,bundle:true,platform:'node',format:'esm',write:false});
 return import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
}
const [old,current]=await Promise.all([load(true),load(false)]);
const cfg={connectionMode:'metaontic',model:'seedance-2-0'};
const state=(type='DRAMA',seconds=15,source_brief='')=>({
 duration_ms:seconds*1000,script_policy:'canonical_v1',source_brief, revision:1, project_id:'fixture',
 project_spec:{work_type:type,profile_revision:'1'}, artifacts:{},approvals:{},
});
function scope(api,phase){
 const film=api.FILM_WORKFLOW_GUIDANCE+api.INTENT_GUIDANCE+(phase==='creation'?'':api.ORCHESTRATION_GUIDANCE+api.PRODUCTION_STRATEGY_GUIDANCE);
 return api.buildPromptGuidance(cfg,phase)+'\n\n'+film;
}
const agents=(api)=>Object.fromEntries([
 ['video-director:creation',scope(api,'creation')],['video-director:production',scope(api,'production')],
 ['creative-video-designer',api.creativeVideoDesigner.prompt(cfg)],
 ...['director','creative','screenwriter','character','scene','storyboard','prompt-engineer','reviewer'].map(role=>[role,api.roleInstructions(state(),role)]),
]);
const before=agents(old), after=agents(current);
const measure=(value)=>({jsChars:value.length,utf8Bytes:Buffer.byteLength(value),sha256:createHash('sha256').update(value).digest('hex')});
const agentReport=Object.keys(before).map(id=>({id,before:before[id],after:after[id],baseline:measure(before[id]),candidate:measure(after[id])}));
const summary='本地确定性投影。没有运行文本模型或视频生成，不能对真实艺术与Token下结论。';
const difference={
 'rural-comedy':'把笑点拆成可见铺垫与反应，保留两位老人。',
 'couple-dialogue':'新增锁定原文与顺序保护，真实工具Mock另有篡改负例。',
 'minqin-melon':'限定已证实卖点、标签和材质，不添加糖度。',
 skincare:'锁外观与包装，以灯光与动作说明材质和使用。',
 mandarin:'补普通话原文归属、停顿与声音；不证明实际发音。',
 oasis:'画面以真实地貌与航拍路径为依据，不补虚构地物。',
 dog:'10秒优先动作路线和停稳，保留无对白要求。',
 'reference-dance':'实际直出拼装增加仅有图时的参考外观与变化规则。',
 'rural-documentary':'保留60秒创作章节语义，终审/章节接口不变。',
 'five-second-product':'用单动作及有依据的产品细节填满5秒，不强制切镜。',
 'speech-overflow':'候选在调用前拒绝，保留原话并等待延长或精简决定。',
 'edit-one-line':'同一改稿意图和实体范围，只下发相关角色指令。',
 'ratio-only':'导演规则要求单改规格保持原剧本；未跑真实会话。',
 'complete-prompt':'工作流指示使用原稿并核对规格；未跑真实会话。',
 'simple-idea':'增加表达目标、可信细节与自然落点。'
};
function draft(api,item,legacy){
 const idea=item.input+(item.dialogue?.length?'\n'+item.dialogue.map(line=>line.speaker+'：“'+line.text+'”').join('\n'):'');
 if(item.route==='image')return api.buildGenerationPrompt({prompt:item.input,seconds:item.duration,model:'seedance-2-0',hasImageReference:true});
 if(item.route==='professional')return api.roleInstructions(state(item.type,item.duration,idea),'screenwriter')+'\n\n【任务输入】'+idea;
 if(item.route==='local-edit')return api.routeIntent(state(item.type,item.duration,idea),'revise_dialogue',['D2']).instructions+'\n\n【任务输入】'+idea;
 if(item.route==='direction')return api.WORKFLOW_DECISION_GUIDANCE+'\n\n【任务输入】'+idea;
 if(item.id==='speech-overflow'&&!legacy)return null;
 return api.scriptPrompt({idea:legacy?idea:item.input,totalSeconds:item.duration,ratio:'9:16',work_type:item.type,plan:[{kind:'generate',seconds:item.duration}],...(!legacy&&item.dialogue?{lockedDialogue:item.dialogue}:{})});
}
const report=cinematicCases.map(item=>{
 const before=draft(old,item,true),after=draft(current,item,false), blocked=after===null;
 const result=blocked?'预检阻断，未请求模型':'静态投影，实际成片未知';
 return {
 ...item,before,after,beforeSize:measure(before),afterSize:after===null?null:measure(after),result,
 constraints:item.focus,durationCheck:blocked?'保守对白预算超限':`${item.duration} 秒为固定输入；未评估真实口播和表演节奏`,
 modelCheck:item.route==='image'?'Seedance 2.0 本地投影，不验证实际生成':'保留现有模型路由；未调用渠道',
 plannedCalls:!item.route?{legacy:1,candidate:blocked?0:1}:null,
 actualPaidCalls:0,providerTokens:null,findings:difference[item.id],conclusion:result,
 };
});
await writeFile('docs/prompts/V8.1-AGENT-PROMPTS.json',JSON.stringify({baseline,revision:'8.1.0',summary,agentReport},null,2)+'\n');
await writeFile('docs/prompts/V8.1-CASE-RESULTS.json',JSON.stringify({baseline,revision:'8.1.0',summary,cases:report},null,2)+'\n');
console.log(agentReport.map(x=>[x.id,x.baseline.jsChars,x.candidate.jsChars]));
console.log(report.length+' cases');
