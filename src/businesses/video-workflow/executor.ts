import type { Handoff } from './handoff.js';
import { inspectGraph, NODE_REGISTRY, type WorkflowDefinition } from './definition.js';

export type NodeStatus = 'IDLE' | 'PENDING' | 'RUNNING' | 'WAITING_CONFIRMATION' | 'WAITING_HOST' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED' | 'CANCELLED' | 'STALE';
export type NodeResult = { status: NodeStatus; outputs?: Record<string, any>; startedAt?: string; finishedAt?: string; error?: string; model?: string; usage?: unknown; reuseKey?: string };
export type WorkflowRun = {
  id: string; workflowId: string; workflowRevision: number; workflow: WorkflowDefinition; createdAt: string;
  states: Record<string, NodeResult>; stopped: boolean; confirmations: Record<string, string>; handoffs?: Record<string,Handoff>;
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
};

export function nodeInputs(run: WorkflowRun, id: string) {
  return Object.fromEntries(run.workflow.edges.filter(edge => edge.target === id)
    .map(edge => [edge.targetHandle, run.states[edge.source]?.outputs?.[edge.sourceHandle]]));
}
export function makeRun(workflow: WorkflowDefinition, id: string): WorkflowRun {
  const issue = inspectGraph(workflow).issues[0];
  if (issue) throw Error(issue.message);
  return { id, workflowId:workflow.id,workflowRevision:workflow.revision,workflow,createdAt:new Date().toISOString(),
    states:Object.fromEntries(workflow.nodes.map(node=>[node.id,{status:'PENDING'}])),stopped:false,confirmations:{} };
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
    if (result.status === 'SUCCEEDED') continue;
    if (result.status !== 'PENDING') return;
    const node = byId.get(id);
    const definition = NODE_REGISTRY.get(node.type);
    const input = nodeInputs(run,id);
    const reusable = definition.executionPolicy === 'text' && adapters.reusable?.[id];
    const reuseKey = definition.executionPolicy === 'text' ? adapters.fingerprint?.(node.type,node.config,input) : undefined;
    if (reusable && reusable.status==='SUCCEEDED' && reuseKey && reusable.reuseKey===reuseKey) {
      Object.assign(result,{status:'SUCCEEDED',outputs:reusable.outputs,model:reusable.model,reuseKey,finishedAt:new Date().toISOString()});
      await checkpoint();
      continue;
    }
    result.startedAt = new Date().toISOString();
    result.status = 'RUNNING';
    await checkpoint();
    try {
      if (definition.executionPolicy === 'confirmation') {
        Object.assign(result, adapters.preview(node.config,input), {status:'WAITING_CONFIRMATION'});
      } else if (definition.executionPolicy === 'host-image') {
        if(!adapters.previewImage)throw new WorkflowError('图片模型不可用。');
        Object.assign(result, adapters.previewImage(node.config,input), {status:'WAITING_CONFIRMATION'});
      } else if (definition.executionPolicy === 'host-media') {
        const source = run.workflow.edges.find(edge=>edge.target===id && edge.targetHandle==='approval')?.source;
        if (!input.approval || !source || !run.confirmations[source]) throw new WorkflowError('缺少有效的制作确认。');
        result.status = 'WAITING_HOST';
      } else {
        const value = definition.executionPolicy === 'text'
          ? await adapters.author(node.type,node.config,input) : node.config.asset && adapters.asset ?
            await adapters.asset(node.type,node.config) : localOutputs[node.type](node.config,input);
        Object.assign(result,value,{status:'SUCCEEDED',reuseKey,finishedAt:new Date().toISOString()});
      }
    } catch (error) {
      result.status = 'FAILED';
      result.finishedAt = new Date().toISOString();
      result.error = error instanceof WorkflowError ? error.message : '节点执行失败。请核对配置或服务状态。';
    }
    await checkpoint();
    if ((result as NodeResult).status !== 'SUCCEEDED') return;
  }
}
export class WorkflowError extends Error {}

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
