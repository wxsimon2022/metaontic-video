import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';

const scenarios = [
  { id:'comedy-dialogue', task:'screenwriter', genre:'comedy', queryText:'两位老人谈凳子为什么响，原对白保留', duration:15 },
  { id:'product-detail', task:'prompt-engineer', genre:'product-ad', style:'commercial', queryText:'护肤品玻璃瓶，标签保持一致，只展示泵头和质地', duration:15 },
  { id:'rural-observation', task:'director', genre:'documentary', style:'realistic', queryText:'记录农人修理灌溉闸口，不编造人物经历', duration:30 },
  { id:'image-motion', task:'storyboard', genre:'image-to-video', style:'cinematic', queryText:'参考图人物只转头看窗外，服装和外貌不变', duration:5, mode:'image-to-video' },
  { id:'sound-priority', task:'sound', genre:'documentary', queryText:'克制旁白、真实环境声，不要背景音乐', duration:30 },
];
const { outputFiles } = await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export { composePromptRules } from './src/agents/core/prompt-composer.ts';
    export { cinematicLibrary, selectExamples } from './src/agents/examples/core.ts';
  `},
  bundle:true,write:false,platform:'node',format:'esm',
});
const { composePromptRules, cinematicLibrary, selectExamples } = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
const comparisons = scenarios.map(query=>{
  const withExamples=composePromptRules(query.task,'','',undefined,query);
  const marker='【案例库 8.6.0】';
  const index=withExamples.indexOf(marker);
  const withoutExamples=index>=0?withExamples.slice(0,index).trim():withExamples;
  const selected=selectExamples({...query,tokenBudget:700});
  return {
    id:query.id,task:query.task,query,
    promptRulesWithoutExamples:withoutExamples,
    promptRulesWithExamples:withExamples,
    selectedExampleIds:selected.selected.map(row=>row.item.id),
    promptRuleCharactersBefore:Array.from(withoutExamples).length,
    promptRuleCharactersAfter:Array.from(withExamples).length,
    injectedCharacters:selected.estimatedPromptChars,
    providerTokenizerMeasurement:false,
    textModelCalls:0,videoCalls:0,
    interpretation:'这是程序生成的提示词规则对照，不是模型回答或真实视频质量对比。',
  };
});
const genreCounts=Object.fromEntries([...new Set(cinematicLibrary.map(item=>item.genre))].sort().map(genre=>[genre,cinematicLibrary.filter(item=>item.genre===genre).length]));
const statusCounts=Object.fromEntries([...new Set(cinematicLibrary.map(item=>item.validationStatus))].sort().map(status=>[status,cinematicLibrary.filter(item=>item.validationStatus===status).length]));
const report={
  revision:'8.6.0',generatedAt:new Date().toISOString(),
  library:{total:cinematicLibrary.length,positive:cinematicLibrary.filter(item=>item.exampleType!=='negative').length,coreSeedExamples:cinematicLibrary.filter(item=>item.id.startsWith('core-')).length,specializedSkillExamples:cinematicLibrary.filter(item=>item.id.startsWith('skill-')).length,negative:cinematicLibrary.filter(item=>item.exampleType==='negative').length,genreCounts,statusCounts,allOriginalAuthored:cinematicLibrary.every(item=>item.source==='original-authored')},
  target:{coreReviewed:30,seedTotal:100,remainingSeedExamples:70,negativeMinimum:30},
  comparisons,limitations:['未调用文本模型；不代表输出质量提升。','未调用视频或音频模型；无视频质量验证。','长度按Unicode字符预算统计，未接入模型Tokenizer。','当前30个正例达到首批规则审查规模；后续种子扩展需新增独立创作内容。'],
};
await writeFile('docs/prompts/V8.6-EXAMPLE-EVALUATION.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({examples:report.library,statusCounts,comparisons:comparisons.map(({id,selectedExampleIds,promptRuleCharactersBefore,promptRuleCharactersAfter})=>({id,selectedExampleIds,promptRuleCharactersBefore,promptRuleCharactersAfter}))},null,2));
