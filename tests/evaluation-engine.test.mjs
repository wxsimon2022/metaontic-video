import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { mkdtemp, rm, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const {outputFiles}=await build({stdin:{resolveDir:process.cwd(),contents:`
 export * from './src/businesses/evaluation/schema.ts';
 export * from './src/businesses/evaluation/engine.ts';
 export * from './src/businesses/feedback/feedback.ts';
 export * from './src/businesses/evaluation/prompt-variants.ts';
 export { composePromptRules } from './src/agents/core/prompt-composer.ts';
 export { cinematicLibrary } from './src/agents/examples/core.ts';
`},bundle:true,write:false,platform:'node',format:'esm'});
const api=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));

test('10 evaluation cases are isolated from few-shot library IDs',()=>{
 assert.equal(api.EVALUATION_CASES.length,10);
 assert.equal(api.assertEvaluationCaseIsolation(api.EVALUATION_CASES,api.cinematicLibrary.map(row=>row.id)),true);
 assert.equal(new Set(api.EVALUATION_CASES.map(row=>row.caseId)).size,10);
});

test('snapshot, experiment budget, locked A/B controls, and duplicate task submission guards',()=>{
 const snap=(prompt)=>api.createPromptSnapshot({sourceBuildId:'a'.repeat(64),baselineSource:'current-source',agentPromptVersions:{screenwriter:'build:a'.repeat(64)},promptComposerVersion:'9.0.0',creativeRulesVersion:'8.2.0',genreProfileVersion:'8.2.0',styleProfileVersion:'8.2.0',performanceRulesVersion:'8.4.0',soundRulesVersion:'8.5.0',modelAdapterVersion:'8.3.0',exampleLibraryVersion:'8.6.0',selectedExampleIds:[],finalPrompt:prompt,modelParameters:{model:'doubao-seedance-2-0-mini-260615',duration:15,ratio:'9:16',resolution:'720p',generateAudio:false,watermark:true}});
 const experiment=api.createExperiment({caseId:'eval-rural-pension-comedy',variantA:snap('baseline'),variantB:snap('optimized'),repetitions:2,estimatedCost:4,currency:'CNY'});
 assert.equal(experiment.budget.videos,4);assert.equal(experiment.budget.durationSeconds,60);
 assert.throws(()=>api.createExperiment({caseId:experiment.caseId,variantA:snap('a'),variantB:api.createPromptSnapshot({...snap('b'),modelParameters:{duration:10}})}),/CONTROLS_MISMATCH/);
 const approved=api.approveExperiment(experiment,true);const first=api.prepareNextVariant(approved,'A');assert.equal(first.request.duration,15);assert.equal(first.request.generateAudio,false);assert.equal(first.request.watermark,true);assert.equal(first.request.targetModel,undefined);assert.equal(first.request.prompt,'baseline');
 assert.throws(()=>api.createExperiment({caseId:experiment.caseId,variantA:api.createPromptSnapshot({...snap('a'),modelParameters:{...snap('a').modelParameters,unmappedParameter:1}}),variantB:snap('b')}),/UNMAPPED_MODEL_PARAMETERS/);
 assert.throws(()=>api.prepareNextVariant(first.experiment,'A'),/DUPLICATE_SUBMISSION/);
 const recoverable=structuredClone(first.experiment);
 const unknown=api.attachGenerationResult(first.experiment,'A',{status:'submission_unknown'});assert.equal(unknown.status,'paused');
 assert.throws(()=>api.prepareNextVariant(unknown,'A'),/PAUSED_RECONCILE/);
 assert.throws(()=>api.attachGenerationResult(recoverable,'A',{status:'succeeded'}),/COMPLETED_ARTIFACT_REQUIRED/);
 assert.throws(()=>api.assertEvaluationResultReady(recoverable,'A'),/VIDEO_RESULTS_REQUIRED/);
 const partial=api.attachGenerationResult(recoverable,'A',{status:'succeeded',taskId:'task-1',artifactId:'video-1'});
 assert.throws(()=>api.assertEvaluationResultReady(partial,'A'),/VIDEO_RESULTS_REQUIRED/);
 const second=api.prepareNextVariant(partial,'A',2).experiment;
 const completed=api.attachGenerationResult(second,'A',{status:'succeeded',repetition:2,taskId:'task-2',artifactId:'video-2'});
 assert.equal(api.assertEvaluationResultReady(completed,'A').runs.length,2);
});

test('N/A weights renormalize, missing scores stay unscored, hard blockers fail acceptance',()=>{
 const dimensions=[{id:'intent',label:'意图',weight:50},{id:'audio',label:'声音',weight:50,applicable:false}];
 const pass=api.scoreEvaluation({dimensions,scores:[{dimension:'intent',score:4,source:'human'}],hardConstraints:[{constraint:'台词',status:'pass',severity:'BLOCKER'}]});
 assert.equal(pass.weightedScore,80);assert.equal(pass.evaluatedWeight,50);assert.equal(pass.accepted,true);
 const fail=api.scoreEvaluation({dimensions,scores:[{dimension:'intent',score:5,source:'human'}],hardConstraints:[{constraint:'人数',status:'fail',severity:'BLOCKER'}]});
 assert.equal(fail.weightedScore,100);assert.equal(fail.accepted,false);
 const empty=api.emptyEvaluation();assert.equal(empty.weightedScore,null);assert.equal(empty.accepted,false);
 assert.throws(()=>api.scoreEvaluation({dimensions,scores:[{dimension:'intent',score:4,source:'human'},{dimension:'intent',score:5,source:'human'}],hardConstraints:[]}),/SCORE_INVALID/);
 assert.throws(()=>api.scoreEvaluation({dimensions,scores:[],hardConstraints:[{constraint:'x',status:'pass',severity:'BLOCKER'},{constraint:'x',status:'pass',severity:'BLOCKER'}]}),/HARD_CONSTRAINT_INVALID/);
});

test('budget, A/B export and no paid execution path',()=>{
 const plan=api.buildInitialExperimentPlan();assert.equal(plan.length,10);assert.equal(plan.reduce((sum,row)=>sum+row.videos,0),20);
 assert.ok(plan.every(row=>row.estimateTotal===null||row.estimateTotal>=0));
 const snap=api.createPromptSnapshot({sourceBuildId:'b'.repeat(64),baselineSource:'current-source',agentPromptVersions:{},promptComposerVersion:'9.0.0',creativeRulesVersion:'8.2.0',genreProfileVersion:'8.2.0',styleProfileVersion:'8.2.0',performanceRulesVersion:'8.4.0',soundRulesVersion:'8.5.0',modelAdapterVersion:'8.3.0',exampleLibraryVersion:'8.6.0',selectedExampleIds:[],finalPrompt:'prompt',modelParameters:{}});
 const exp=api.createExperiment({caseId:'eval-dog-run',variantA:snap,variantB:{...snap,finalPrompt:'prompt B'}});
 assert.match(api.exportExperimentMarkdown(exp),/费用：未知/);assert.deepEqual(exp.variants.map(v=>v.generation.status),['not_queued','not_queued']);
});

test('local evaluation persistence, feedback privacy, candidate lifecycle, scoped retrieval, and patch rollback primitives',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'mov-eval-'));const original=process.env.DSH_HOME;process.env.DSH_HOME=root;t.after(async()=>{if(original===undefined)delete process.env.DSH_HOME;else process.env.DSH_HOME=original;await rm(root,{recursive:true,force:true});});
 const snapshot=api.createPromptSnapshot({sourceBuildId:'c'.repeat(64),baselineSource:'current-source',agentPromptVersions:{},promptComposerVersion:'9.0.0',creativeRulesVersion:'8.2.0',genreProfileVersion:'8.2.0',styleProfileVersion:'8.2.0',performanceRulesVersion:'8.4.0',soundRulesVersion:'8.5.0',modelAdapterVersion:'8.3.0',exampleLibraryVersion:'8.6.0',selectedExampleIds:[],finalPrompt:'immutable',modelParameters:{}});
 const experiment=await api.saveExperiment(api.createExperiment({caseId:'eval-dog-run',variantA:snapshot,variantB:{...snapshot,finalPrompt:'B'}}));assert.equal((await api.getExperiment(experiment.experimentId)).caseId,'eval-dog-run');
 const feedback=api.createFeedback({projectId:'project-1',videoArtifactId:'artifact-1',satisfaction:'needs_changes',issueCategories:['SPEAKER_MISMATCH'],issueDescriptions:['第二个人说话时，第一个人也在张嘴。'],timestamps:['00:00:05'],userComment:'',preservedRequirements:['保留原对白'],requestedChanges:['清楚区分说话人与倾听者'],source:'user'});
 assert.equal(feedback.authorization,'local_only');await api.saveFeedback(feedback);assert.equal((await api.listFeedback('project-1')).length,1);
 const analysis=api.proposeFeedbackAnalysis(feedback);assert.equal(analysis.hypotheses[0].verified,false);assert.equal(analysis.callsAdded,0);
 assert.deepEqual(api.classifyFeedbackText('第二个人说话的时候，第一个人也在张嘴。'),['SPEAKER_MISMATCH']);
 const candidate=await api.createCandidateExperience({title:'角色说话时指定其他人物倾听',category:'SPEAKER_MISMATCH',problem:'多个角色同时张嘴',suspectedCause:'说话人与倾听状态没有明确标注',optimizationRule:'明确 speakerId 与 listener 状态',applicableGenres:['comedy'],applicableStyles:[],applicableModels:['seedance'],applicableModelVersions:[],applicableModes:['t2v'],applicableConditions:[],excludedConditions:[],evidenceIds:[feedback.feedbackId],experimentIds:[],knownRisks:[]});
 assert.equal(candidate.validationStatus,'CANDIDATE');assert.equal(api.retrieveExperiences([candidate],{category:'SPEAKER_MISMATCH'}).length,0);
 await assert.rejects(()=>api.setExperienceStatus(candidate.experienceId,'ACTIVE','developer'),/REQUIRES_VERIFICATION/);
 assert.doesNotMatch(api.composePromptRules('screenwriter','','',undefined,{}, {activeExperienceRules:[{experienceId:'x',validationStatus:'CANDIDATE',optimizationRule:'never inject'}]}),/never inject/);
 const patch=api.createPromptPatch({sourcePromptVersion:'p1',targetSection:'dialogue',issueIds:['i1'],originalContent:'A speaks',proposedContent:'A speaks; B listens',changeReason:'Fix role ambiguity',preservedConstraints:['原台词'],affectedArtifacts:['prompt'],expectedImprovement:'减少串词',knownRisks:[]});
 assert.equal(api.patchDiff(patch).changed,true);await api.savePromptPatch(patch);assert.equal((await api.listPromptPatches()).length,1);await api.setPromptPatchStatus(patch.patchId,'rejected');assert.throws(()=>api.applyPatchToStructuredSection({dialogue:'A speaks'},'dialogue','new',{dialogue:'original'}),/LOCKED_CONSTRAINT_CHANGED/);
 const version=await api.savePromptVersion({scope:'project',projectId:'project-1',content:'v1',changeReason:'feedback patch',evidenceIds:[feedback.feedbackId],status:'stable'});const next=await api.savePromptVersion({scope:'project',projectId:'project-1',content:'v2',parentVersionId:version.versionId,changeReason:'test candidate',evidenceIds:[],status:'candidate'});
 const rollback=await api.rollbackProjectPromptVersion('project-1',next.versionId,version.versionId);assert.equal(rollback.content,'v1');
 const activated=await api.activateProjectPromptVersion('project-1',version.versionId);assert.equal(activated.status,'stable');
 await assert.rejects(()=>api.savePromptVersion({scope:'plugin',content:'unreviewed',changeReason:'no',evidenceIds:[],status:'candidate'}),/SOURCE_REVIEW/);
 await assert.rejects(()=>api.saveExcellentWorkCandidate({projectId:'project-1',videoArtifactId:'artifact-1',promptSnapshotId:'snapshot-1',modelId:'seedance',modelVersion:'2.0',generationParameters:{},userEvaluation:'great',successfulMethods:[],knownIssues:[],explicitConsent:false}),/EXPLICIT_CONSENT/);
 const savedCandidate=await api.saveExcellentWorkCandidate({projectId:'project-1',videoArtifactId:'artifact-1',promptSnapshotId:'snapshot-1',modelId:'seedance',modelVersion:'2.0',generationParameters:{},userEvaluation:'great',successfulMethods:['specific blocking'],knownIssues:[],explicitConsent:true});assert.equal(savedCandidate.status,'CANDIDATE');
});

test('反馈记录结构异常时拒绝追加，保留原始文件供恢复', async t => {
 const root = await mkdtemp(path.join(os.tmpdir(),'mov-invalid-feedback-'));
 const original = process.env.DSH_HOME;
 process.env.DSH_HOME = root;
 t.after(async () => {
  if (original === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = original;
  await rm(root,{recursive:true,force:true});
 });
 const file = path.join(root,'state','metaontic-video','creative-feedback','feedback.json');
 await mkdir(path.dirname(file),{recursive:true});
 const originalContent = JSON.stringify({records:[{userComment:'已有反馈'}]});
 await writeFile(file,originalContent);
 await assert.rejects(()=>api.listFeedback(),/FEEDBACK_STORE_INVALID/);
 await assert.rejects(()=>api.saveFeedback(api.createFeedback({
  projectId:'project',videoArtifactId:'clip',userComment:'新反馈',issueDescriptions:[],
 })),/FEEDBACK_STORE_INVALID/);
 assert.equal(await readFile(file,'utf8'),originalContent);
});
