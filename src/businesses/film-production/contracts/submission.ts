import { normalizeScript } from '../scripts/script.document.js';
import { validateArtifact } from '../artifacts/artifact.service.js';
import { STAGE_ARRAYS, ITEM_ARRAYS } from './fields.js';
import { parseJsonContent } from './json-content.js';
/** 仅检查候选，不写材料、不改变修订或批准，更不补造剧情道具。 */
export function checkSubmission(state:any,stage:string,content:unknown) {
 const text=typeof content==='string'?content:'';
 let data:any;
 try {data=typeof content==='string'?parseJsonContent(content):content;} catch(error:any) {
  const match=String(error?.message||'').match(/(?:position|at)\s+(\d+)/i);
  const position=match?Math.min(Number(match[1]),text.length):text.length;
  const before=text.slice(0,position);
  const line=before.split('\n').length;
  const column=position-(before.lastIndexOf('\n')+1)+1;
  const excerpt=text.slice(Math.max(0,position-32),Math.min(text.length,position+32)).replace(/[\r\n\t]+/g,' ');
  const detail=excerpt?` 错误附近：${JSON.stringify(excerpt)}。`:'';
  return {valid:false,error_code:'INVALID_ARTIFACT_JSON',issues:[{path:'content',message:`材料不是合法 JSON（第 ${line} 行，第 ${column} 列，字符位置 ${position}）。检查该位置附近的括号、逗号、引号或代码围栏；只修正 JSON 结构，保留原有创作内容。${detail}`}],expectedRevision:state.revision};
 }
 const arrays=STAGE_ARRAYS[stage]||[];
 if(!data||typeof data!=='object'||Array.isArray(data))return {valid:false,error_code:'INVALID_ARTIFACT',issues:[{path:'content',message:'材料顶层必须是 JSON 对象。'}],expectedRevision:state.revision};
 const issues=arrays.filter(k=>!Array.isArray(data[k])).map(k=>({path:k,message:`顶层 ${k} 必须是数组。${stage==='assets'&&k==='scenes'?'从已批准剧本 scenes 沿用原场次 scene_id，逐场补齐资产登记。':stage==='assets'&&k==='props'?'从已有资产和当前剧本补齐本片道具；确实没有道具才传 props:[]。':'无适用内容时显式提供 []。'}如有已批准内容，须完整保留，不得为通过校验清空。`}));
 for(const [collection,fields] of Object.entries(ITEM_ARRAYS[stage]||{})) {
  if(!Array.isArray(data[collection]))continue;
  data[collection].forEach((item,index)=>{
   if(!item||typeof item!=='object'||Array.isArray(item)){issues.push({path:`${collection}[${index}]`,message:'必须是对象。'});return;}
   for(const key of fields)if(!Array.isArray(item[key]))issues.push({path:`${collection}[${index}].${key}`,message:`${key} 必须是数组；从已批准登记表填写本镜引用，无对应内容才使用 []。`});
  });
 }
 if(issues.length)return {valid:false,error_code:'REQUIRED_ARTIFACT_ARRAYS',issues,expectedRevision:state.revision};
 if(stage==='script'&&state.script_policy==='canonical_v1'&&Array.isArray(data.scenes)&&Array.isArray(data.dialogue)) {
  data.scenes.forEach((scene,index)=>{
   if(!Array.isArray(scene?.beats)||!scene.beats.length)return;
   const refs=new Set(scene.beats.map(beat=>beat?.dialogue_ref));
   const missing=data.dialogue.filter(line=>line?.scene_id===scene.scene_id&&!refs.has(line.dialogue_id)).map(line=>line.dialogue_id);
   if(missing.length)issues.push({path:`scenes[${index}].beats`,message:`BEAT_DIALOGUE_COVERAGE:${scene.scene_id} 缺少 dialogue_ref：${missing.join('、')}。将这些对白编号各引用一次，保持原台词与剧情顺序。`});
  });
 }
 if(stage==='assets'&&Array.isArray(data.scenes)&&Array.isArray(state.artifacts?.script?.data?.scenes)) {
  const allowed=new Set(state.artifacts.script.data.scenes.map(scene=>scene.scene_id));
  data.scenes.forEach((scene,index)=>{
   if(!allowed.has(scene?.scene_id))issues.push({path:`scenes[${index}].scene_id`,message:`SCRIPT_SCENE_REF_MISMATCH:${String(scene?.scene_id)} 不在已批准剧本的场次登记中。沿用现有 scene_id；同场不同布置使用 scene_states。`});
  });
 }
 if(issues.length)return {valid:false,error_code:'ARTIFACT_VALIDATION_FAILED',issues,expectedRevision:state.revision};
 try {data=normalizeScript(state,stage,data);validateArtifact(stage,data,state);}catch(error) {
  return {valid:false,error_code:'ARTIFACT_VALIDATION_FAILED',issues:[{path:stage,message:String(error?.message||'材料未通过校验')}],expectedRevision:state.revision};
 }
 return {valid:true,stage,expectedRevision:state.revision,next_action:'submit',note:'仅候选材料校验通过，尚未保存或批准；submit 仍校验依赖、审批和当前修订。'};
}
