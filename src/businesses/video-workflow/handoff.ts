import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { DATA_DIR } from '../../shared/constants/plugin.js';
import { dshHome } from '../../shared/paths/index.js';
import { acquireFileLock } from '../../shared/utils/file-lock.js';
import { atomicJson, operationDigest, readJson } from '../film-production/projects/operation.repository.js';
import { resolveBaseUrl, resolveModel, snapshotConfig, imageConfig, isVolcengine } from '../video-generation/providers/connection.js';
import { IMAGE_MODEL, resolveImageModel } from '../video-generation/connection-defaults.js';
import { sessionOwner } from '../video-generation/workflow/project.repository.js';
import { appendCurrentResult, completeWorkflowDelivery, nodeInputs, WorkflowError, type WorkflowRun } from './executor.js';
import { isId, workflowDependencySnapshot } from './definition.js';

export const workflowRoot = () => path.join(dshHome(),DATA_DIR,'workflows-v1');
export const imageModel = (config: any) => resolveImageModel(imageConfig(config).imageModel || IMAGE_MODEL);
export const imageModelFingerprint = (config: any) => mediaModelFingerprint(imageConfig(snapshotConfig(config)));
export const safeEndpoint=(config:any)=>{
  try{const url=new URL(resolveBaseUrl(config));return `${url.protocol}//${url.host}${url.pathname.replace(/\/$/,'')}`;}catch{return '';}
};
const safeOptions=(value:any):any=>{
  if(Array.isArray(value))return value.map(safeOptions);
  if(!value||typeof value!=='object')return value;
  return Object.fromEntries(Object.entries(value).filter(([key])=>!/(api.?key|token|secret|authorization|credential|password)/i.test(key)).map(([key,item])=>[key,safeOptions(item)]));
};
export const mediaModelFingerprint = (config: any) => operationDigest({
  model:resolveModel(config),endpoint:safeEndpoint(config),
  submitPath:config.submitPath,queryPath:config.queryPath,extraParams:safeOptions(config.extraParams),watermark:config.watermark,
});
type Binding = {runId:string;nodeId:string;owner:string};
export type Handoff = {ticket:string;owner?:string;callId?:string;resume?:string;projectId?:string;submissionUnknown?:boolean};
type MediaTool = {name:string;execute:(args:any,exec:any)=>Promise<any>};
const runFile=(root:string,id:string)=>path.join(root,'runs',id+'.json');
const ownerFile=(root:string,owner:string)=>path.join(root,'sessions',owner+'.json');
const ticketFile=(root:string,ticket:string)=>path.join(root,'tickets',ticket+'.json');
const activeNativeCalls=new Set<string>();
const isTaskId=(id:unknown)=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,180}$/.test(id);

export async function lockWorkflowFile<T>(file:string, invoke:()=>Promise<T>) {
  await mkdir(path.dirname(file),{recursive:true,mode:0o700});
  const release=await acquireFileLock(file+'.lock',{recoverDead:true}).catch(()=>null);
  if(!release)throw new WorkflowError('当前操作仍在执行，请稍后查看。');
  try{return await invoke();}finally{await release();}
}
export async function writeWorkflowTicket(root:string,ticket:string,runId:string,nodeId:string) {
  const file=ticketFile(root,ticket);
  await mkdir(path.dirname(file),{recursive:true,mode:0o700});
  await atomicJson(file,{runId,nodeId});
}
const resolveReference=(value:any)=>typeof value==='string'?value:value?.path;
function requireApproval(run:WorkflowRun,nodeId:string,config:any) {
  const image=run.workflow.nodes.find(node=>node.id===nodeId)?.type==='generate-image';
  const approval=image||run.workflow.nodes.find(node=>node.id===nodeId)?.type==='generate'?run.states[nodeId]?.outputs?.approval:nodeInputs(run,nodeId).approval;
  const source=image||run.workflow.nodes.find(node=>node.id===nodeId)?.type==='generate'?
    run.workflow.edges.find(edge=>edge.target===nodeId&&edge.targetHandle==='approval')?.source||nodeId:
    run.workflow.edges.find(edge=>edge.target===nodeId&&edge.targetHandle==='approval')?.source;
  if(!approval||!source||run.confirmations[source]!==operationDigest(approval)||
    approval.connection!==(image?imageModelFingerprint(config):mediaModelFingerprint(snapshotConfig(config))))
    throw new WorkflowError('画布的制作确认不可用或模型连接已变化，请回到画布重新确认。');
  return approval;
}
function safeUrl(value:any) {
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:undefined;}catch{return undefined;}
}
function checkExactRequest(tool:string,args:any,approval:any) {
  if(approval.kind==='image'){
    if(tool!=='video_prepare_image'||args.operation!=='create_character'||args.prompt?.trim()!==approval.prompt?.trim()||
      args.style!==approval.settings.style||args.characterType!==approval.settings.characterType||
      Object.keys(args).some(key=>args[key]!==undefined&&!['operation','prompt','style','characterType'].includes(key)))
      throw new WorkflowError('图片制作参数与画布确认不一致。');
    return;
  }
  const image=resolveReference(approval.image),video=resolveReference(approval.reference);
  const images=[args.firstFrameUrl,args.lastFrameUrl,...(args.referenceImages||[]),...(args.characterReferenceImages||[])].filter(Boolean);
  const submittedFields=new Set(['projectId','prompt','duration','ratio','resolution','generateAudio','videoUrl','referenceImages','firstFrameUrl','characterReferenceImages','referenceImagesReviewed','merge','productionStrategy','segments','mode','direction','wording']);
  const invalidExtra=Object.keys(args).some(key=>args[key]!==undefined&&!submittedFields.has(key));
  const specification=(args.mode===undefined||args.mode==='continuous')&&(args.direction===undefined||args.direction==='backward')&&(args.wording===undefined||args.wording==='extend');
  const sameImage=image?images.length===1&&images[0]===image:!images.length;
  if(invalidExtra||!specification||tool!==(video?'video_extend':'video_generate')||args.prompt?.trim()!==approval.prompt?.trim()||
      args.duration!==approval.settings.duration||args.ratio!==approval.settings.ratio||args.resolution!==approval.settings.resolution||
      args.generateAudio!==approval.settings.audio||(args.videoUrl||undefined)!==video||!sameImage||
      args.sourceTaskId||args.productionStrategy==='independent_shots'||args.segmentPrompts?.length||args.shotFrames?.length||
      (args.segments!==undefined&&args.segments!==1))
    throw new WorkflowError('实际提交与画布确认的提示词、素材或生成参数不一致。请使用 video_workflow_claim 返回的参数，或在画布修改方案后重新确认。');
}
const bindingOf=async(root:string,exec:any)=>{
  let owner:string;
  try {owner=sessionOwner(exec);} catch {return null;}
  return await readJson<Binding>(ownerFile(root,owner),null);
};
async function currentWorkflow(run:WorkflowRun,root:string,nodeId:string){
  const current=await readJson<WorkflowRun['workflow']>(path.join(root,'definitions',run.workflowId+'.json'),null);
  if(!current||operationDigest(workflowDependencySnapshot(current,[nodeId]))!==operationDigest(workflowDependencySnapshot(run.workflow,[nodeId])))
    throw new WorkflowError('当前节点或其上游内容已变化，不能启动新的付费任务。');
}

export function workflowClaimTool(config:any,root=workflowRoot()){
  return {
    name:'video_workflow_claim',
    description:'在用户从流程画布打开的专用会话里认领工作流制作请求。仅使用用户消息中的 ticket，在 prepare 之前调用。返回已确认的原样参数。认领只绑定会话，之后仍须使用现有项目审核、原生费用确认和视频工具。不得修改返回的制作参数。',
    parameters:{type:'object',properties:{ticket:{type:'string'}},required:['ticket']},
    output:{schema:{type:'object'},render(_args,value){return [{type:'text',text:JSON.stringify(value)}];}},
    isConcurrencySafe:()=>false,
    async execute({ticket},exec){
      if(!isId(ticket))throw new WorkflowError('工作流制作凭证无效。');
      const ref=await readJson<Pick<Binding,'runId'|'nodeId'>>(ticketFile(root,ticket),null);
      if(!ref)throw new WorkflowError('没有找到画布的待制作请求。');
      const owner=sessionOwner(exec);
      const target=runFile(root,ref.runId);
      return lockWorkflowFile(target,async()=>{
        const run=await readJson<WorkflowRun>(target,null);
        const handoff=run?.handoffs?.[ref.nodeId];
        if(!run||run.stopped||handoff?.ticket!==ticket||run.states[ref.nodeId]?.status!=='WAITING_HOST'||handoff.owner&&handoff.owner!==owner)
          throw new WorkflowError('画布请求已停止、已使用，或已关联另一会话。');
        await currentWorkflow(run,root,ref.nodeId);
        const approval=requireApproval(run,ref.nodeId,config);
        await lockWorkflowFile(ownerFile(root,owner),async()=>{
          const existing=await bindingOf(root,exec);
          if(existing&&(existing.runId!==ref.runId||existing.nodeId!==ref.nodeId))throw new WorkflowError('该会话已关联另一工作流制作。');
          handoff.owner=owner;
          await atomicJson(target,run);
          await atomicJson(ownerFile(root,owner),{...ref,owner});
        });
        if(approval.kind==='image'){
          if(isVolcengine(config))throw new WorkflowError('角色图生成需要 MetaOntic AI 接入。');
          return {tool:'video_prepare_image',model:approval.model,arguments:{operation:'create_character',prompt:approval.prompt,
            style:approval.settings.style,characterType:approval.settings.characterType}};
        }
        const image=resolveReference(approval.image),video=resolveReference(approval.reference);
        return {tool:video?'video_extend':'video_generate',model:approval.model,arguments:{
          prompt:approval.prompt,duration:approval.settings.duration,ratio:approval.settings.ratio,
          resolution:approval.settings.resolution,generateAudio:approval.settings.audio,
          ...(video?{videoUrl:video}:{}),...(image?video?{characterReferenceImages:[image]}:{referenceImages:[image]}:{}),
        }};
      });
    },
  };
}

export async function recordWorkflowTask(exec:any,taskId:string,root=workflowRoot()){
  if(!isTaskId(taskId))return;
  const link=await bindingOf(root,exec);
  if(!link)return;
  const target=runFile(root,link.runId);
  await lockWorkflowFile(target,async()=>{
    const run=await readJson<WorkflowRun>(target,null);
    const linkState=run?.handoffs?.[link.nodeId];
    const result=run?.states[link.nodeId];
    if(!result||linkState?.callId!==exec.callId)return;
    result.outputs={...result.outputs,taskId};
    await atomicJson(target,run);
  });
}

export async function recordWorkflowCost(exec:any,cost:any,root=workflowRoot()){
  const amount=typeof cost?.amount==='number'&&Number.isFinite(cost.amount)?cost.amount:null;
  if(!cost||amount===null&&typeof cost.quota!=='number')return;
  const details={status:['pending','partial','settled'].includes(cost.status)?cost.status:'unknown',
    quota:typeof cost.quota==='number'&&Number.isFinite(cost.quota)?cost.quota:null,amount,
    currency:typeof cost.currency==='string'&&/^[A-Z]{3}$/.test(cost.currency)?cost.currency:null,
    tasks:Array.isArray(cost.tasks)?cost.tasks.slice(0,100).map((item:any)=>({taskId:isTaskId(item.taskId)?item.taskId:'',status:String(item.status||'unknown').slice(0,24),
      quota:typeof item.quota==='number'&&Number.isFinite(item.quota)?item.quota:null,amount:typeof item.amount==='number'&&Number.isFinite(item.amount)?item.amount:null})):[]};
  const link=await bindingOf(root,exec);if(!link)return;
  const target=runFile(root,link.runId);
  await lockWorkflowFile(target,async()=>{
    const run=await readJson<WorkflowRun>(target,null);const state=run?.states[link.nodeId];
    if(!run||!state)return;
    state.actualCost=amount;state.costDetails=details;
    const latest=run.results?.find(result=>result.resultId===state.resultId);
    if(latest){latest.actualCost=amount;latest.costDetails=details;}
    await atomicJson(target,run);
  });
}

export function withWorkflowMedia<T extends MediaTool>(tool:T,config:any,root=workflowRoot()):T{
  return {...tool,async execute(args,exec){
    const link=await bindingOf(root,exec);
    if(!link)return tool.execute(args,exec);
    const target=runFile(root,link.runId);
    const uniqueCall=target+':'+link.nodeId;
    await lockWorkflowFile(target,async()=>{
      const run=await readJson<WorkflowRun>(target,null);
      const state=run?.states[link.nodeId], handoff=run?.handoffs?.[link.nodeId];
      if(!state||!handoff||handoff.owner!==link.owner)throw new WorkflowError('工作流制作关联已失效。');
      const image=run.workflow.nodes.find(node=>node.id===link.nodeId)?.type==='generate-image';
      if(image&&tool.name!=='video_prepare_image'||!image&&tool.name==='video_prepare_image')
        throw new WorkflowError('本会话制作工具与画布已确认的节点类型不一致。');
      const imageQuery=Boolean(image&&args?.taskId&&args.taskId===state.outputs?.taskId);
      const resuming=imageQuery||Boolean(args?.resume&&handoff.resume&&args.resume===handoff.resume&&state.outputs?.taskId);
      if(activeNativeCalls.has(uniqueCall)||state.status==='RUNNING'&&!resuming)throw new WorkflowError('原制作调用仍在执行。');
      if(state.status==='SUCCEEDED'||handoff.submissionUnknown&&!resuming||run.stopped&&!resuming||
        !resuming&&(state.status!=='WAITING_HOST'||state.outputs?.taskId||args?.resume))
        throw new WorkflowError('已有或不确定的原任务必须先核对，不重新提交。');
      const approval=requireApproval(run,link.nodeId,config);
      if(!resuming){await currentWorkflow(run,root,link.nodeId);checkExactRequest(tool.name,args,approval);}
      handoff.callId=exec.callId;
      if(args.projectId)handoff.projectId ||= args.projectId;
      handoff.submissionUnknown=true;
      state.status='RUNNING';
      state.startedAt ||= new Date().toISOString();
      delete state.error;
      await atomicJson(target,run);
      activeNativeCalls.add(uniqueCall);
    });
    let result:any;
    try{return result=await tool.execute(args,exec);}
    finally{
      // 留下原任务证据。回写失败不影响成熟工具的交付和恢复流程。
      await lockWorkflowFile(target,async()=>{
        const run=await readJson<WorkflowRun>(target,null);
        const state=run?.states[link.nodeId],handoff=run?.handoffs?.[link.nodeId];
        if(!state||handoff?.callId!==exec.callId||state.status==='SUCCEEDED')return;
        const segment=result?.segments?.at(-1);
        const taskId=result?.pendingTaskId||segment?.taskId||state.outputs?.taskId;
        const url=safeUrl(segment?.videoUrl||result?.videoUrl);
        const localPath=typeof result?.videoPath==='string'?result.videoPath:undefined;
        if(tool.name==='video_prepare_image'){
          const imageTask=result?.taskId||state.outputs?.taskId;
          const imageUrl=safeUrl(result?.imageUrl);
          state.outputs={...state.outputs,...(isTaskId(imageTask)?{taskId:imageTask}:{})};
          if(imageUrl&&isTaskId(imageTask)){
            state.outputs.image=imageUrl;
            state.outputs.needsImageReview=true;
            state.status=run.stopped?'CANCELLED':'WAITING_CONFIRMATION';
            state.error=undefined;
          }else{state.status='WAITING_HOST';state.error='图片任务未返回可审核的结果，请在原会话核对。';}
          await atomicJson(target,run);
          return;
        }
        if(isTaskId(taskId))state.outputs={taskId};
        if(result?.resumeDir)handoff.resume=result.resumeDir;
        if(result?.status==='succeeded'&&!result.paused&&!result.pendingTaskId&&isTaskId(taskId)&&(url||localPath)){
          state.outputs.artifact={taskId,url,path:localPath,model:resolveModel(config),association:'native_session',projectId:handoff.projectId};
          state.status='SUCCEEDED';
          state.finishedAt=new Date().toISOString();
          appendCurrentResult(run,link.nodeId);
          completeWorkflowDelivery(run,link.nodeId);
        }else{
          state.status='WAITING_HOST';
          state.error=isTaskId(taskId)?'使用原任务 ID 查询或在原会话恢复。':'生成结果未确认，请在原会话核对提交记录。';
          if(result?.status==='review_required'&&!taskId){handoff.submissionUnknown=false;state.error='请先在原会话完成参考图审核。';}
        }
        await atomicJson(target,run);
      }).catch(()=>{}).finally(()=>activeNativeCalls.delete(uniqueCall));
    }
  }};
}
