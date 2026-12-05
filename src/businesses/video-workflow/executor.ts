import type { Handoff } from './handoff.js';
import { inspectGraph, NODE_REGISTRY, type WorkflowDefinition } from './definition.js';

export type NodeStatus = 'IDLE' | 'PENDING' | 'RUNNING' | 'WAITING_CONFIRMATION' | 'WAITING_HOST' | 'SUCCEEDED' | 'REUSED' | 'FAILED' | 'SKIPPED' | 'CANCELLED' | 'STALE';
export type ExecutionMode = 'RUN_ALL' | 'RUN_NODE' | 'RUN_TO_NODE' | 'RUN_FROM_NODE';
export type ExecutionPlan = {runId:string;workflowId:string;workflowRevision:number;executionMode:ExecutionMode;targetNodeId?:string;
  plannedNodeIds:string[];reusedNodeIds:string[];pendingNodeIds:string[];requiredConfirmations:string[];estimateNodeIds:string[];estimatedCosts:Record<string,number|null>;estimatedCost:number|null;reuseExisting:boolean;createdAt:string};
export type NodeResult = { status: NodeStatus; outputs?: Record<string, any>; startedAt?: string; finishedAt?: string; error?: string; model?: string; usage?: unknown; reuseKey?: string;
  resultId?:string;sourceRunId?:string;inputFingerprint?:string;inputReferences?:unknown;outputReferences?:unknown;modelId?:string;modelVersion?:string;promptVersion?:string;elapsedTime?:number;actualCost?:number|null;costDetails?:unknown;errorType?:string;tokenUsage?:unknown;manualOverride?:boolean; }
export type WorkflowRun = {
  id: string; workflowId: string; workflowRevision: number; workflow: WorkflowDefinition; createdAt: string;
  states: Record<string, NodeResult>; stopped: boolean; confirmations: Record<string, string>; handoffs?: Record<string,Handoff>;
  plan?:ExecutionPlan;results?:Array<NodeResult & {nodeId:string;nodeType:string;workflowId:string;runId:string;workflowRevision:number;createdAt:string}>;currentResults?:Record<string,string>;
};
type Execution = { outputs: Record<string, any>; model?: string; usage?: unknown };
type Inputs = Record<string, any>;
export type WorkflowAdapters = {
  fingerprint?: (type: string, config: Record<string, any>, input: Inputs) => string;
  reusable?: Record<string, NodeResult>;
  asset?: (type: string, settings: Record<string, any>) => Promise<Execution>;
  author: (type: string, config: Record<string, any>, input: Inputs) => Promise<Execution>;
  previewImage?: (config: Record<string, any>, input: Inputs) => Execution;
  preview: (config: Record<string, any>, input: Inputs) => Execution;
  validateReusable?: (nodeId:string,result:NodeResult)=>Promise<boolean>;
  versions?: (type:string)=>{modelVersion?:string;promptVersion?:string};
};

const isComplete=(status:NodeStatus)=>status==='SUCCEEDED'||status==='REUSED';
const ancestors=(workflow:WorkflowDefinition,target:string)=>{
  const found=new Set<string>(),todo=[target];
  while(todo.length){const id=todo.pop()!,node=workflow.nodes.find(item=>item.id===id);for(const edge of workflow.edges)if(edge.target===id&&node?.inputSources?.[edge.targetHandle]!=='manual'&&!node?.fixedInputs?.[edge.targetHandle]&&!found.has(edge.source)){found.add(edge.source);todo.push(edge.source);}}
  return found;
};
const descendants=(workflow:WorkflowDefinition,target:string)=>{
  const found=new Set<string>(),todo=[target];
  while(todo.length){const id=todo.pop()!;for(const edge of workflow.edges){const node=edge.target===id?null:workflow.nodes.find(item=>item.id===edge.target);if(edge.source===id&&node?.inputSources?.[edge.targetHandle]!=='manual'&&!node?.fixedInputs?.[edge.targetHandle]&&!found.has(edge.target)){found.add(edge.target);todo.push(edge.target);}}}
  return found;
};
export function createExecutionPlan(workflow:WorkflowDefinition,runId:string,mode:ExecutionMode='RUN_ALL',targetNodeId?:string,prior?:WorkflowRun,reuseExisting=true):ExecutionPlan {
  const graph=inspectGraph(workflow,false);if(graph.issues.length)throw new WorkflowError(graph.issues[0].message);
  if(!['RUN_ALL','RUN_NODE','RUN_TO_NODE','RUN_FROM_NODE'].includes(mode))throw new WorkflowError('运行模式无效。');
  if(mode!=='RUN_ALL'&&(!targetNodeId||!workflow.nodes.some(node=>node.id===targetNodeId)))throw new WorkflowError('请选择有效的目标节点。');
  const selected=new Set<string>();
  if(mode==='RUN_ALL')graph.order.forEach(id=>selected.add(id));
  if(mode==='RUN_NODE')selected.add(targetNodeId!);
  if(mode==='RUN_TO_NODE'){for(const id of ancestors(workflow,targetNodeId!))selected.add(id);selected.add(targetNodeId!);}
  if(mode==='RUN_FROM_NODE'){selected.add(targetNodeId!);for(const id of descendants(workflow,targetNodeId!))selected.add(id);}
  const plannedNodeIds=graph.order.filter(id=>selected.has(id));
  const plannedSet=new Set(plannedNodeIds);
  for(const id of plannedNodeIds){
    const item=workflow.nodes.find(node=>node.id===id)!,definition=NODE_REGISTRY.get(item.type)!;
    const inputs=workflow.edges.filter(edge=>edge.target===id);
    const has=(handle:string)=>inputs.some(edge=>edge.targetHandle===handle);
    const textPorts={creative:['text'],script:['creative'],storyboard:['script'],prompt:['text','storyboard','image'],confirm:['text','prompt'],
      'generate-image':['text'],generate:['text','prompt','image','reference']}[item.type]||[];
    const manual=String(item.config.manualInput||item.config.prompt||'').trim();
    const approvalCarriesContent=item.type==='generate'&&inputs.some(edge=>edge.targetHandle==='approval'&&workflow.nodes.find(node=>node.id===edge.source)?.type==='confirm');
    const needsText=['creative','script','storyboard','prompt','confirm','generate-image','generate'].includes(item.type)&&!textPorts.some(handle=>has(handle)&&item.inputSources?.[handle]!=='manual')&&!manual&&!approvalCarriesContent;
    const empty=Object.entries(definition.configSchema).find(([key,spec])=>spec.required&&(item.config[key]===undefined||String(item.config[key]).trim()===''));
    const missing=definition.inputPorts.find(input=>input.required&&!has(input.id));
    if((['image','video'].includes(item.type)&&!item.config.url&&!item.config.asset)||needsText||empty||missing)
      throw new WorkflowError(`节点「${item.name}」缺少${empty?.[1].label||missing?.name||'上游提示词或素材'}。`);
    for(const edge of inputs){
      if(item.inputSources?.[edge.targetHandle]==='manual'||item.fixedInputs?.[edge.targetHandle]){
        const fixed=item.fixedInputs?.[edge.targetHandle];
        if(fixed&&(!prior||!prior.results?.some(result=>result.resultId===fixed&&result.nodeId===edge.source&&isComplete(result.status)&&Object.hasOwn(result.outputs||{},edge.sourceHandle))))
          throw new WorkflowError(`「${item.name}」固定引用的历史产物不存在，请重新选择版本。`);
        continue;
      }
      if(plannedSet.has(edge.source))continue;
      const state=prior?.states[edge.source];
      if(!state||!isComplete(state.status)||state.outputs?.[edge.sourceHandle]===undefined)
        throw new WorkflowError(`「${workflow.nodes.find(node=>node.id===edge.source)?.name||edge.source}」的上游结果缺失或已失效。请先执行到「${item.name}」。`);
    }
  }
  if(mode==='RUN_NODE'||mode==='RUN_FROM_NODE'){
    const required=ancestors(workflow,targetNodeId!);
    for(const id of required){const old=prior?.states[id];if(!old||!isComplete(old.status)||!old.outputs)throw new WorkflowError(`「${workflow.nodes.find(node=>node.id===id)?.name||id}」的上游结果缺失或已失效。请先执行到「${workflow.nodes.find(node=>node.id===targetNodeId)?.name}」。`);}
  }
  const reusedNodeIds:string[]=[];
  const requiredConfirmations=plannedNodeIds.filter(id=>['confirmation','host-image','host-media'].includes(NODE_REGISTRY.get(workflow.nodes.find(node=>node.id===id)!.type).executionPolicy));
  const pendingNodeIds=plannedNodeIds.slice();
  const mediaNodes=plannedNodeIds.filter(id=>['generate','generate-image'].includes(workflow.nodes.find(node=>node.id===id)!.type));
  const estimateNodeIds=mediaNodes.length?mediaNodes:plannedNodeIds.filter(id=>workflow.nodes.find(node=>node.id===id)!.type==='confirm');
  const estimatedCosts=Object.fromEntries(estimateNodeIds.map(id=>[id,null]));
  return {runId,workflowId:workflow.id,workflowRevision:workflow.revision,executionMode:mode,targetNodeId,plannedNodeIds,reusedNodeIds,pendingNodeIds,requiredConfirmations,estimateNodeIds,estimatedCosts,
    estimatedCost:estimateNodeIds.length?null:0,reuseExisting,createdAt:new Date().toISOString()};
}
function setEstimatedCost(run:WorkflowRun,nodeId:string,value:unknown){
  if(!run.plan)return;
  let targets=run.plan.estimateNodeIds.includes(nodeId)?[nodeId]:[];
  if(!targets.length&&run.workflow.nodes.find(node=>node.id===nodeId)?.type==='confirm'){
    const downstream=new Set<string>(),todo=[nodeId];
    while(todo.length){const current=todo.pop()!;for(const edge of run.workflow.edges)if(edge.source===current&&!downstream.has(edge.target)){downstream.add(edge.target);todo.push(edge.target);}}
    targets=run.plan.estimateNodeIds.filter(id=>downstream.has(id));
  }
  for(const target of targets)run.plan.estimatedCosts[target]=typeof value==='number'&&Number.isFinite(value)?value:null;
  run.plan.estimatedCost=run.plan.estimateNodeIds.every(id=>run.plan!.estimatedCosts[id]!==null)
    ?run.plan.estimateNodeIds.reduce((sum,id)=>sum+Number(run.plan!.estimatedCosts[id]),0):null;
}

function appendResult(run:WorkflowRun,nodeId:string,nodeType:string,state:NodeResult){
  const result={...state,nodeId,nodeType,workflowId:run.workflowId,runId:run.id,workflowRevision:run.workflowRevision,createdAt:new Date().toISOString()};
  run.results||=[];run.results.push(result);
  run.results=run.results.filter((item,index,all)=>item.nodeId!==nodeId||all.slice(index+1).filter(next=>next.nodeId===nodeId).length<20).slice(-1000);
  run.currentResults||={};run.currentResults[nodeId]=result.resultId;
  state.resultId=result.resultId;
}
export function appendCurrentResult(run:WorkflowRun,nodeId:string){
  const node=run.workflow.nodes.find(item=>item.id===nodeId),state=run.states[nodeId];
  if(!node||!state||!state.outputs)return;
  state.resultId=randomId();appendResult(run,nodeId,node.type,state);
}
export function selectWorkflowResult(run:WorkflowRun,nodeId:string,resultId:string){
  if(Object.values(run.states).some(state=>['PENDING','RUNNING','WAITING_CONFIRMATION','WAITING_HOST'].includes(state.status)))throw new WorkflowError('运行期间不能切换产物版本。');
  if(!run.results?.some(result=>result.nodeId===nodeId&&result.resultId===resultId&&isComplete(result.status)))throw new WorkflowError('只能选择该节点已完成的历史产物版本。');
  if(run.currentResults?.[nodeId]===resultId)return;
  run.currentResults||={};run.currentResults[nodeId]=resultId;
  const invalidated=new Set([nodeId]);
  for(const id of inspectGraph(run.workflow,false).order){
    const depends=run.workflow.edges.some(edge=>edge.target===id&&invalidated.has(edge.source)&&
      run.workflow.nodes.find(item=>item.id===id)?.inputSources?.[edge.targetHandle]!=='manual'&&
      !run.workflow.nodes.find(item=>item.id===id)?.fixedInputs?.[edge.targetHandle]);
    if(!depends)continue;
    invalidated.add(id);if(run.states[id]&&isComplete(run.states[id].status)){run.states[id].status='STALE';delete run.currentResults[id];}
  }
}

export function nodeInputs(run: WorkflowRun, id: string) {
  const node=run.workflow.nodes.find(item=>item.id===id),definition=node&&NODE_REGISTRY.get(node.type);
  if(!node||!definition)return {};
  return Object.fromEntries(definition.inputPorts.map(port=>{
    const edge=run.workflow.edges.find(item=>item.target===id&&item.targetHandle===port.id);
    const manual=port.dataType==='TEXT'?node.config.manualInput??node.config.prompt:port.dataType==='VIDEO_PROMPT'?node.config.prompt:
      ['creative','script','storyboard'].includes(node.type)?node.config.manualInput:undefined;
    const fixed=node.fixedInputs?.[port.id];
    const fixedResult=fixed&&run.results?.find(result=>result.resultId===fixed&&result.nodeId===edge?.source);
    const currentResultId=edge&&run.currentResults?.[edge.source];
    const selectedResult=currentResultId&&run.results?.find(result=>result.resultId===currentResultId&&result.nodeId===edge?.source);
    const connected=edge?(fixed?fixedResult?.outputs?.[edge.sourceHandle]:selectedResult?.outputs?.[edge.sourceHandle]??
      (run.states[edge.source]?.status==='STALE'?undefined:run.states[edge.source]?.outputs?.[edge.sourceHandle])):undefined;
    const selected=node.inputSources?.[port.id];
    return [port.id,selected==='manual'?manual:fixed?connected:connected??manual];
  }));
}
export function makeRun(workflow: WorkflowDefinition, id: string, mode:ExecutionMode='RUN_ALL',targetNodeId?:string,prior?:WorkflowRun,reuseExisting=true): WorkflowRun {
  const issue = inspectGraph(workflow,false).issues[0];
  if (issue) throw Error(issue.message);
  const plan=createExecutionPlan(workflow,id,mode,targetNodeId,prior,reuseExisting);
  const states:Record<string,NodeResult>=Object.fromEntries(workflow.nodes.map(node=>[node.id,{status:plan.plannedNodeIds.includes(node.id)?'PENDING':'SKIPPED'}]));
  if(prior&&prior.workflowId===workflow.id){
    for(const id of inspectGraph(workflow,false).order)if(!plan.plannedNodeIds.includes(id)){
      const old=prior.states[id];
      if(old&&isComplete(old.status)&&old.outputs){states[id]={...structuredClone(old),status:'REUSED',sourceRunId:prior.id};plan.reusedNodeIds.push(id);}
    }
  }
  return { id, workflowId:workflow.id,workflowRevision:workflow.revision,workflow,createdAt:new Date().toISOString(),plan,
    states,stopped:false,confirmations:{},results:structuredClone(prior?.workflowId===workflow.id?prior.results||[]:[]),currentResults:structuredClone(prior?.workflowId===workflow.id?prior.currentResults||{}:{}) };
}

const localOutputs: Record<string,(config: Record<string, any>, input: Inputs) => Execution> = {
  text: config => ({outputs:{text:config.value}}),
  image: config => ({outputs:{image:config.url}}),
  video: config => ({outputs:{reference:config.url}}),
  output: (_config, input) => ({outputs:{artifact:input.artifact}}),
};

export async function runWorkflow(run: WorkflowRun, adapters: WorkflowAdapters, checkpoint: () => Promise<void>, shouldStop: () => boolean) {
  const byId = new Map(run.workflow.nodes.map(node => [node.id,node]));
  for (const id of inspectGraph(run.workflow).order) {
    if (run.stopped || shouldStop()) return;
    const result = run.states[id];
    if (!run.plan?.plannedNodeIds.includes(id)) continue;
    if (isComplete(result.status)) {run.plan.pendingNodeIds=run.plan.pendingNodeIds.filter(item=>item!==id);continue;}
    if (result.status !== 'PENDING') return;
    const node = byId.get(id);
    const definition = NODE_REGISTRY.get(node.type);
    const input = nodeInputs(run,id);
    const canReuse=['text','local'].includes(definition.executionPolicy);
    const reusable = canReuse && adapters.reusable?.[id];
    const settings={...node.config,...(node.draftText!==undefined?{draftText:node.draftText}:{})};
    const reuseKey = adapters.fingerprint?.(node.type,settings,input);
    if (run.plan.reuseExisting && reusable && isComplete(reusable.status) && reuseKey && reusable.inputFingerprint===reuseKey && reusable.outputs &&
      (!adapters.validateReusable||await adapters.validateReusable(id,reusable))) {
      Object.assign(result,{status:'REUSED',outputs:reusable.outputs,model:reusable.model,usage:undefined,reuseKey,inputFingerprint:reuseKey,
        inputReferences:input,outputReferences:reusable.outputReferences||reusable.outputs,finishedAt:new Date().toISOString(),resultId:randomId()});
      run.plan.reusedNodeIds.push(id);run.plan.pendingNodeIds=run.plan.pendingNodeIds.filter(item=>item!==id);
      appendResult(run,id,node.type,result);
      await checkpoint();
      continue;
    }
    result.startedAt = new Date().toISOString();
    result.status = 'RUNNING';
    result.inputFingerprint=reuseKey;
    result.inputReferences=structuredClone(input);
    await checkpoint();
    const started=Date.now();
    try {
      if(node.draftText!==undefined){
        const outputKey=({creative:'creative',script:'script',storyboard:'storyboard',prompt:'prompt'} as Record<string,string>)[node.type];
        if(!outputKey)throw new WorkflowError('该节点不支持手动文本产物。');
        Object.assign(result,{outputs:{[outputKey]:node.draftText},status:'SUCCEEDED',manualOverride:true,finishedAt:new Date().toISOString()});
      } else if (definition.executionPolicy === 'confirmation') {
        Object.assign(result, adapters.preview(node.config,input), {status:'WAITING_CONFIRMATION'});
        setEstimatedCost(run,id,result.outputs?.approval?.cost);
      } else if (definition.executionPolicy === 'host-image') {
        if(!adapters.previewImage)throw new WorkflowError('图片模型不可用。');
        Object.assign(result, adapters.previewImage(node.config,input), {status:'WAITING_CONFIRMATION'});
        setEstimatedCost(run,id,result.outputs?.approval?.cost);
      } else if (definition.executionPolicy === 'host-media') {
        const source = run.workflow.edges.find(edge=>edge.target===id && edge.targetHandle==='approval')?.source||id;
        const approval=input.approval||result.outputs?.approval;
        if(!approval){
          Object.assign(result,adapters.preview(node.config,input),{status:'WAITING_CONFIRMATION'});
          setEstimatedCost(run,id,result.outputs?.approval?.cost);
        }else{
          setEstimatedCost(run,id,approval.cost);
          result.outputs={...(result.outputs||{}),approval};
          if(!run.confirmations[source])Object.assign(result,{status:'WAITING_CONFIRMATION'});
          else result.status='WAITING_HOST';
        }
      } else {
        const value = definition.executionPolicy === 'text'
          ? await adapters.author(node.type,node.config,input) : node.config.asset && adapters.asset ?
            await adapters.asset(node.type,node.config) : localOutputs[node.type](node.config,input);
        Object.assign(result,value,{status:'SUCCEEDED',reuseKey,finishedAt:new Date().toISOString()});
      }
      Object.assign(result,{modelId:result.model,modelVersion:adapters.versions?.(node.type).modelVersion||result.model,
        promptVersion:adapters.versions?.(node.type).promptVersion,tokenUsage:result.usage,actualCost:null});
      result.elapsedTime=Date.now()-started;
      if(['SUCCEEDED','WAITING_CONFIRMATION','WAITING_HOST'].includes(result.status)){
        result.resultId=randomId();result.outputReferences=structuredClone(result.outputs||{});
        appendResult(run,id,node.type,result);
      }
    } catch (error) {
      result.status = 'FAILED';
      result.finishedAt = new Date().toISOString();
      result.error = error instanceof WorkflowError ? error.message : '节点执行失败。请核对配置或服务状态。';
      result.errorType=error instanceof WorkflowError?'BUSINESS_VALIDATION':'NODE_EXECUTION';
      result.elapsedTime=Date.now()-started;result.resultId=randomId();appendResult(run,id,node.type,result);
    }
    if((result as NodeResult).status!=='PENDING')run.plan.pendingNodeIds=run.plan.pendingNodeIds.filter(item=>item!==id);
    await checkpoint();
    if (!isComplete(result.status)) return;
  }
}
export class WorkflowError extends Error {}
const randomId=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(16).slice(2)}`;

/** A completed native media call may advance only its downstream local delivery nodes. */
export function completeWorkflowDelivery(run: WorkflowRun, source: string) {
  if(run.stopped)return;
  const completed=new Set([source]);
  for(const id of inspectGraph(run.workflow).order){
    const node=run.workflow.nodes.find(item=>item.id===id);
    const state=run.states[id];
    if(node.type!=='output'||state.status!=='PENDING'||!run.workflow.edges.some(edge=>edge.target===id&&completed.has(edge.source)))continue;
    const input=nodeInputs(run,id);
    if(!input.artifact)continue;
    const now=new Date().toISOString();
    Object.assign(state,localOutputs.output(node.config,input),{status:'SUCCEEDED',startedAt:now,finishedAt:now});
    completed.add(id);
  }
}
