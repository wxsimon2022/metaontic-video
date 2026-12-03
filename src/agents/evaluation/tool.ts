import { EVALUATION_CASES } from './schema.js';
import { approveExperiment, attachGenerationResult, calculateBudget, createExperiment, createPromptSnapshot, exportExperimentJson, exportExperimentMarkdown, getExperiment, listExperiments, prepareNextVariant, saveExperiment, scoreEvaluation } from './engine.js';

/** Developer-only control surface. Returned request must still be sent through video_generate. */
export function evaluationTool(){return {name:'video_quality_lab',description:'仅供开发者显式启用的本地视频质量实验室。生成请求只作为 video_generate 参数预览；真正生成仍走原脚本审核、费用确认、防重与恢复流程。',parameters:{type:'object',properties:{action:{type:'string',enum:['cases','create','confirm_budget','next','attach_result','report','list']},experimentId:{type:'string'},caseId:{type:'string'},projectId:{type:'string',description:'必须是 video_project 审核通过的真实项目ID。'},promptA:{type:'string'},promptB:{type:'string'},sourceCommit:{type:'string'},modelParameters:{type:'object'},repetitions:{type:'integer',minimum:1,maximum:5},estimatedSingleVideoCost:{oneOf:[{type:'number'},{type:'null'}]},currency:{type:'string'},priceSource:{type:'string'},confirmBudget:{type:'boolean'},variantId:{type:'string',enum:['A','B']},repetition:{type:'integer',minimum:1},generationStatus:{type:'string',enum:['submitted','submission_unknown','succeeded','failed']},taskId:{type:'string'},artifactId:{type:'string'},errorCategory:{type:'string'},format:{type:'string',enum:['json','markdown']},scoreIntent:{type:'integer',minimum:0,maximum:5},scoreStory:{type:'integer',minimum:0,maximum:5},scoreVisual:{type:'integer',minimum:0,maximum:5},scoreCharacter:{type:'integer',minimum:0,maximum:5},hardConstraintPass:{type:'boolean'}},required:['action']},output:{schema:{type:'object'},render(_args,value){return [{type:'text',text:JSON.stringify(value,null,2)}];}},isConcurrencySafe(){return false;},async execute(args){
 if(args.action==='cases')return EVALUATION_CASES;
 if(args.action==='list')return await listExperiments();
 if(args.action==='create'){
  const item=EVALUATION_CASES.find(x=>x.caseId===args.caseId);if(!item)throw Error('EVALUATION_CASE_NOT_FOUND');if(!args.sourceCommit||!args.promptA?.trim()||!args.promptB?.trim())throw Error('SOURCE_COMMIT_AND_REAL_PROMPT_SNAPSHOTS_REQUIRED');
  const params=args.modelParameters||{model:item.targetModel,duration:item.duration,ratio:item.aspectRatio,resolution:item.resolution,generateAudio:true};
  const base={sourceCommit:args.sourceCommit,baselineSource:'current-source' as const,agentPromptVersions:{sourceCommit:args.sourceCommit},promptComposerVersion:'8.7.0',creativeRulesVersion:'8.2.0',genreProfileVersion:'8.2.0',styleProfileVersion:'8.2.0',performanceRulesVersion:'8.4.0',soundRulesVersion:'8.5.0',modelAdapterVersion:'8.3.0',exampleLibraryVersion:'8.6.0',selectedExampleIds:[],modelParameters:params};
  const [variantA,variantB]=[args.promptA,args.promptB].map(finalPrompt=>createPromptSnapshot({...base,finalPrompt}));
  const budget=calculateBudget({caseItem:item,repetitions:args.repetitions||1,estimatedSingleVideoCost:args.estimatedSingleVideoCost??null,currency:args.currency||null,priceSource:args.priceSource||'未给出经核实单价，费用未知'});
  const experiment=createExperiment({caseId:item.caseId,variantA,variantB,repetitions:args.repetitions,estimatedCost:budget.estimatedCost,currency:budget.currency,priceSource:budget.priceSource});experiment.budget=budget;return await saveExperiment(experiment);
 }
 if(args.action==='confirm_budget'){
  const experiment=await getExperiment(args.experimentId);if(!experiment)throw Error('EVALUATION_NOT_FOUND');if(args.confirmBudget!==true)throw Error('EVALUATION_BUDGET_CONFIRMATION_REQUIRED');return await saveExperiment(approveExperiment(experiment,true));
 }
 if(args.action==='next'){
  const experiment=await getExperiment(args.experimentId);if(!experiment)throw Error('EVALUATION_NOT_FOUND');if(!args.projectId)throw Error('EVALUATION_REQUIRES_REVIEWED_PROJECT_ID');const result=prepareNextVariant(experiment,args.variantId,args.repetition||1);const request={...result.request,ratio:result.request.aspectRatio,projectId:args.projectId};delete request.aspectRatio;delete request.targetModel;await saveExperiment(result.experiment);return {experimentId:experiment.experimentId,variantId:args.variantId,warning:'将这组参数用于已经 review 通过的 video_project；video_generate 仍会执行原脚本审核、费用确认和任务防重。',video_generate_arguments:request};
 }
 if(args.action==='attach_result'){
  const experiment=await getExperiment(args.experimentId);if(!experiment)throw Error('EVALUATION_NOT_FOUND');return await saveExperiment(attachGenerationResult(experiment,args.variantId,{status:args.generationStatus,taskId:args.taskId,artifactId:args.artifactId,errorCategory:args.errorCategory}));
 }
 if(args.action==='score'){
  const experiment=await getExperiment(args.experimentId);if(!experiment)throw Error('EVALUATION_NOT_FOUND');const dimensions=EVALUATION_CASES.find(x=>x.caseId===experiment.caseId)!.evaluationDimensions;
  const score=(id,value)=>({dimension:id,score:Number.isInteger(value)?value:null,source:Number.isInteger(value)?'human' as const:'unevaluated' as const});
  const hardConstraints=EVALUATION_CASES.find(x=>x.caseId===experiment.caseId)!.lockedConstraints.map(constraint=>({constraint,status:args.hardConstraintPass===true?'pass' as const:'fail' as const,severity:'BLOCKER' as const}));
  const result=scoreEvaluation({dimensions,scores:[score('intent',args.scoreIntent),score('story',args.scoreStory),score('visual',args.scoreVisual),score('character',args.scoreCharacter)],hardConstraints});experiment.evaluations[args.variantId]=result;if(experiment.variants.every(v=>experiment.evaluations[v.variantId]))experiment.status='completed';return await saveExperiment(experiment);
 }
 if(args.action==='report'){
  const experiment=await getExperiment(args.experimentId);if(!experiment)throw Error('EVALUATION_NOT_FOUND');return args.format==='json'?exportExperimentJson(experiment):exportExperimentMarkdown(experiment);
 }
 throw Error('EVALUATION_ACTION_UNSUPPORTED');
}};}
