import type { ScriptData } from '../contracts/types.js';
/** 正文由结构化场次/节拍/对白渲染；不保留第二份独立可编辑的剧情。 */
export function renderScript(data:ScriptData,title='影视剧本') {
 const names=new Map(data.characters.map(c=>[c.character_id,c.name||c.character_id]));
 const lines=new Map(data.dialogue.map(d=>[d.dialogue_id,d]));
 const dialogue=(id:string)=>{const line=lines.get(id);if(!line)throw Error('UNKNOWN_BEAT_DIALOGUE:'+id);return `**${names.get(line.speaker_id)||'说话人待确认'}**：${line.exact_text}`;};
 let elapsed=0;
 let sceneIndex=0;
 const total=data.chapters.reduce((sum,chapter)=>sum+chapter.duration_ms,0);
 return [`# ${title}`,`> ${total/1000} 秒 · ${data.chapters.length} 个章节 · ${data.scenes.length} 个场景`,data.synopsis||'',...data.chapters.flatMap((chapter,index)=>{
  const chapterStart=elapsed;
  const scenes=data.scenes.filter(s=>s.chapter_id===chapter.chapter_id).map(scene=>{
   const start=elapsed;elapsed+=scene.duration_ms;sceneIndex++;
   const sceneLines=data.dialogue.filter(d=>d.scene_id===scene.scene_id);
   const seen=new Set<string>();
   const beats=scene.beats?.length?scene.beats.map(beat=>{
    if(beat.dialogue_ref){if(seen.has(beat.dialogue_ref)||!sceneLines.some(d=>d.dialogue_id===beat.dialogue_ref))throw Error('INVALID_BEAT_DIALOGUE:'+beat.dialogue_ref);seen.add(beat.dialogue_ref);}
    return [beat.action?`- ${beat.action}`:'',beat.dialogue_ref?`- ${dialogue(beat.dialogue_ref)}`:''].filter(Boolean).join('\n');
   }):scene.key_actions.map(action=>`- ${action}`);
   if(scene.beats?.length&&sceneLines.some(d=>!seen.has(d.dialogue_id)))throw Error('BEAT_DIALOGUE_COVERAGE:'+scene.scene_id);
   const context=[scene.location,scene.time_of_day||scene.time].filter(Boolean).join(' · ');
   return [`### 场景 ${sceneIndex}${scene.title||scene.location?' · '+(scene.title||scene.location):''}｜${start/1000}–${elapsed/1000} 秒`,context?`**环境**：${context}`:'',beats.join('\n'),...(!scene.beats?.length?sceneLines.map(d=>dialogue(d.dialogue_id)):[]),`**收束画面**：${scene.exit_state}`].filter(Boolean).join('\n\n');
  });
  return [`## ${chapter.title||'第'+(index+1)+'章'}｜${chapterStart/1000}–${elapsed/1000} 秒`,...scenes];
 })].filter(Boolean).join('\n\n');
}

export function normalizeScript(state:any,stage:string,value:any) {
 if(state.schema_version==='3.1.0'&&stage==='assets'&&Array.isArray(value?.scenes)) {
  const scenes=value.scenes.map((scene:any)=>{
   if(scene?.location_id!==undefined||typeof scene?.loc_id!=='string'||!scene.loc_id.trim())return scene;
   const {loc_id,...fields}=scene;
   return {...fields,location_id:loc_id};
  });
  return {...value,scenes};
 }
 if(state.schema_version==='3.1.0'&&stage==='shots'&&Array.isArray(value?.shots)) {
  const scenes=new Map<string,any>((state.artifacts.script?.data?.scenes||[]).map((scene:{scene_id:string;chapter_id?:string})=>[scene.scene_id,scene]));
  const states=new Map<string,any>((state.artifacts.assets?.data?.scene_states||[]).map((entry:{scene_state_id:string;scene_id?:string;location_id?:string})=>[entry.scene_state_id,entry]));
  const shots=value.shots.map((shot:any)=>{
   if(!shot||typeof shot!=='object'||Array.isArray(shot))return shot;
   const scene=scenes.get(shot.scene_id);
   const locationState=states.get(shot.scene_state_id);
   const locationMatches=locationState&&(locationState.scene_id===undefined||locationState.scene_id===shot.scene_id);
   return {...shot,
    ...(shot.chapter_id===undefined&&typeof scene?.chapter_id==='string'?{chapter_id:scene.chapter_id}:{}),
    ...(shot.location_id===undefined&&locationMatches&&typeof locationState.location_id==='string'?{location_id:locationState.location_id}:{}),
    ...(shot.duration_ms===undefined&&Number.isSafeInteger(shot.start_ms)&&Number.isSafeInteger(shot.end_ms)&&shot.end_ms>shot.start_ms
     ? {duration_ms:shot.end_ms-shot.start_ms}:{}),
   };
  });
  return {...value,shots};
 }
 if(state.schema_version==='3.1.0'&&stage==='prompts'&&Array.isArray(value?.prompts)) {
  const approvedShots=state.artifacts?.shots;
  if(!approvedShots||approvedShots.stale)return value;
  const shots=new Map<string,{duration_ms:number;location_id?:string;scene_state_id?:string}>(
   (approvedShots.data?.shots||[]).map((shot:any)=>[shot.shot_id,shot]));
  const prompts=value.prompts.map((prompt:any)=>{
   if(!prompt||typeof prompt!=='object'||Array.isArray(prompt))return prompt;
   const shot=shots.get(prompt.shot_id);
   if(!shot)return prompt;
   return {...prompt,
    ...(prompt.duration_ms===undefined&&Number.isSafeInteger(shot.duration_ms)?{duration_ms:shot.duration_ms}:{}),
    ...(prompt.location_id===undefined&&typeof shot.location_id==='string'?{location_id:shot.location_id}:{}),
    ...(prompt.scene_state_id===undefined&&typeof shot.scene_state_id==='string'?{scene_state_id:shot.scene_state_id}:{}),
   };
  });
  return {...value,prompts};
 }
 if(stage!=='script'||state.script_policy!=='canonical_v1')return value;
 if(!value||!Array.isArray(value.characters)||!Array.isArray(value.chapters)||!Array.isArray(value.scenes)||!Array.isArray(value.dialogue))return value;
 const next:ScriptData&{document_source?:string}=structuredClone(value);
 for(const scene of next.scenes)if(scene.beats?.length) {
  scene.beats=scene.beats.map((beat,index)=>{
   const input=beat as typeof beat & {type?:string;text?:string};
   if(input?.type!=='action'||input.action!==undefined)return beat;
   if(typeof input.text!=='string'||!input.text.trim())throw Error(`SCENE_ACTION_EVIDENCE_REQUIRED:${scene.scene_id}.beats[${index}].action 缺少动作正文。`);
   const {text,type,...fields}=input;
   return {...fields,action:text};
  });
  scene.key_actions=scene.beats.map(beat=>beat.action).filter((action):action is string=>typeof action==='string'&&!!action.trim());
 }
 next.screenplay=renderScript(next,state.title);
 next.document_source='structured_script_v1';
 return next;
}
