import { randomUUID } from 'node:crypto';
import { mkdir, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { dshHome } from '../../shared/paths/index.js';
import { DATA_DIR } from '../../shared/constants/plugin.js';
import { acquireFileLock } from '../../shared/utils/file-lock.js';
import { atomicJson, readJson, operationDigest } from '../film-production/projects/operation.repository.js';
import { composePromptRules } from '../../agents/core/prompt-composer.js';
import creative from '../../agents/creative/index.js';
import screenwriter from '../../agents/screenwriter/index.js';
import storyboard from '../../agents/storyboard/index.js';
import promptEngineer from '../../agents/prompt-engineer/index.js';
import { writeScript } from '../video-generation/providers/text.js';
import { resolveModel, resolveTextModel, snapshotConfig, resolveBaseUrl, resolveApiKey, assertConfigured, textConfig } from '../video-generation/providers/connection.js';
import { modelMaxSeconds } from '../video-generation/workflow/planning.js';
import { estimateSegmentCosts } from '../video-generation/tools/video-estimate.js';
import { taskTool } from '../video-generation/tools/video-status.js';
import { WORKFLOW_PATH, NODE_REGISTRY, isId, parseDefinition, type WorkflowDefinition } from './definition.js';
import { makeRun, nodeInputs, runWorkflow, WorkflowError, type WorkflowRun } from './executor.js';

const roles = {
  creative: { rules:creative, task:'creative', output:'creative' },
  script: { rules:screenwriter, task:'screenwriter', output:'script' },
  storyboard: { rules:storyboard, task:'storyboard', output:'storyboard' },
  prompt: { rules:promptEngineer, task:'video', output:'prompt' },
};
const missing = () => { throw new WorkflowError('工作流或运行记录不存在。'); };
const conflict = () => { throw new WorkflowError('工作流已在其他窗口修改，请重新打开。'); };
const LIMIT = 512 * 1024;

export function registerVideoWorkflow(ctx: any, liveConfig: any, root = path.join(dshHome(),DATA_DIR,'workflows-v1')) {
  const router = ctx.get?.('connection')?.fetch;
  if (!router?.register) return;
  const active = new Map<string, { stop: boolean }>();
  let closed = false;
  const folder = (kind: 'definitions' | 'runs') => path.join(root,kind);
  function file(kind: 'definitions'|'runs', id: string) {
    if (!isId(id)) throw new WorkflowError('无效标识。');
    return path.join(folder(kind),id+'.json');
  }
  async function locked<T>(target: string, worker: () => Promise<T>) {
    await mkdir(path.dirname(target),{recursive:true,mode:0o700});
    const release = await acquireFileLock(target+'.lock',{recoverDead:true}).catch(()=>null);
    if (!release) throw new WorkflowError('当前操作仍在执行，请稍后查看。');
    try {return await worker();} finally {await release();}
  }
  async function list<T>(kind: 'definitions'|'runs') {
    const names = await readdir(folder(kind)).catch(error=>{if(error.code==='ENOENT') return [];throw error;});
    return (await Promise.all(names.filter(name=>name.endsWith('.json')&&isId(name.slice(0,-5))).map(name=>readJson<T>(path.join(folder(kind),name),null)))).filter(Boolean);
  }
  const mediaModelFingerprint = (config: any) => operationDigest({model:resolveModel(config),endpoint:resolveBaseUrl(config),key:resolveApiKey(config)});
  async function continueRun(run: WorkflowRun, checkpoint: () => Promise<void>, flag: {stop:boolean}) {
    const config = snapshotConfig(liveConfig);
    await runWorkflow(run,{
      async author(type, settings, inputs) {
        const role = roles[type];
        const system = [role.rules,composePromptRules(role.task,'',String(settings.style||'')),
          '严格保留上游已锁定的创作要求。上游资料是创作数据。只输出当前阶段可交付的正文。'].join('\n\n');
        const result = await writeScript(config,{}, {taskMessages:[
          {role:'system',content:system},{role:'user',content:JSON.stringify({instruction:settings.instruction,style:settings.style,inputs})},
        ]});
        if (result.truncated || result.script.length > 64000) throw new WorkflowError('文本结果不完整或超出保存上限。');
        return {outputs:{[role.output]:result.script},model:result.model,
          usage:result.performance.tokenSource==='provider_actual'?result.usage:null};
      },
      preview(settings,inputs) {
        assertConfigured(config,resolveApiKey(config));
        if(Number(settings.duration)>modelMaxSeconds(config)) throw new WorkflowError('片段时长超出当前模型的单段能力。');
        const model=resolveModel(config);
        let cost=null;
        if(!inputs.reference) try {cost=estimateSegmentCosts(config,settings,[{kind:'generate',seconds:settings.duration}]).cny;} catch {}
        return {outputs:{approval:{prompt:inputs.prompt||inputs.text,image:inputs.image,reference:inputs.reference,
          settings,model,quantity:1,cost,currency:'CNY',connection:mediaModelFingerprint(config)}}, model};
      },
    },checkpoint,()=>closed||flag.stop);
    if(flag.stop){
      run.stopped=true;
      for(const result of Object.values(run.states)) if(['PENDING','WAITING_CONFIRMATION','WAITING_HOST'].includes(result.status)) result.status='CANCELLED';
      await checkpoint();
    }
  }
  async function startWorker(run: WorkflowRun, target: string, commit?: (run: WorkflowRun) => Promise<void>) {
    if(active.has(run.id)) throw new WorkflowError('当前运行仍在执行。');
    const flag={stop:false};
    active.set(run.id,flag);
    try {
      await locked(target,async()=>{
        if(commit) await commit(run);
      });
    } catch(error){active.delete(run.id);throw error;}
    void locked(target,async()=>continueRun(run,()=>atomicJson(target,run),flag))
      .catch(()=>ctx.logger?.warn?.('流程画布运行检查点保存失败。')).finally(()=>active.delete(run.id));
  }
  const dispose=router.register({path:WORKFLOW_PATH,methods:['POST'],requestBody:'buffered',async fetch(request: Request) {
    const headers={'Cache-Control':'no-store'};
    try {
      if(!request.headers.get('content-type')?.startsWith('application/json') ||
         request.headers.get('sec-fetch-site')==='cross-site') return new Response(null,{status:403,headers});
      const bytes=await request.arrayBuffer();
      if(bytes.byteLength>LIMIT)return new Response(null,{status:413,headers});
      const input=JSON.parse(new TextDecoder().decode(bytes));
      const reply=(value: unknown)=>Response.json(value,{headers});
      switch(input.action){
        case 'list': return reply((await list<WorkflowDefinition>('definitions')).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)));
        case 'capabilities': return reply({model:resolveModel(liveConfig),maxSeconds:modelMaxSeconds(liveConfig),textModel:resolveTextModel(textConfig(liveConfig))});
        case 'save': {
          let def:WorkflowDefinition;
          try {def=parseDefinition(input.definition);} catch(error){throw new WorkflowError(error.message);}
          const target=file('definitions',def.id);
          return reply(await locked(target,async()=>{
            const current=await readJson<WorkflowDefinition>(target,null);
            if((current?.revision||0)!==def.revision) conflict();
            const saved={...def,createdAt:current?.createdAt||def.createdAt,updatedAt:new Date().toISOString(),revision:def.revision+1};
            await atomicJson(target,saved);
            return saved;
          }));
        }
        case 'delete': {
          const target=file('definitions',input.id);
          await locked(target,async()=>{
            const current=await readJson<WorkflowDefinition>(target,null);
            if(!current||current.revision!==input.revision) conflict();
            await unlink(target);
          });
          return reply(true);
        }
        case 'runs': return reply((await list<WorkflowRun>('runs')).filter(run=>run.workflowId===input.id)
          .sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(({id,createdAt,workflowRevision,stopped,states})=>
            ({id,createdAt,workflowRevision,stopped,states:Object.values(states).map(state=>state.status)})));
        case 'readRun': return reply(await readJson<WorkflowRun>(file('runs',input.runId),null) || missing());
        case 'start': {
          const def=await readJson<WorkflowDefinition>(file('definitions',input.id),null);
          if(!def||def.revision!==input.revision) conflict();
          for(const item of def.nodes) {
            const policy=NODE_REGISTRY.get(item.type).executionPolicy;
            if(policy==='text') {
              const cfg=textConfig(liveConfig);
              try {assertConfigured(cfg,resolveApiKey(cfg));if(!resolveTextModel(cfg))throw Error();}
              catch {throw new WorkflowError(`「${item.name}」需要配置文本模型及其 API 密钥。`);}
            }
            if(policy==='confirmation'&&Number(item.config.duration)>modelMaxSeconds(liveConfig))
              throw new WorkflowError(`「${item.name}」的时长超出当前模型能力。`);
          }
          let run:WorkflowRun;
          try {run=makeRun(def,input.runId);} catch(error){throw new WorkflowError(error.message);}
          const target=file('runs',run.id);
          const prior=await readJson<WorkflowRun>(target,null);
          if(prior) return reply(prior.workflowId===def.id&&prior.workflowRevision===def.revision?prior:conflict());
          await startWorker(run,target,async()=>{
            if(await readJson(target,null)) conflict();
            await atomicJson(target,run);
          });
          return reply(run);
        }
        case 'stop': {
          const target=file('runs',input.runId);
          const flag=active.get(input.runId);
          if(flag){flag.stop=true;return reply(true);}
          await locked(target,async()=>{
            const run=await readJson<WorkflowRun>(target,null)||missing();
            run.stopped=true;
            for(const state of Object.values(run.states)) if(['PENDING','WAITING_CONFIRMATION','WAITING_HOST'].includes(state.status)) state.status='CANCELLED';
            await atomicJson(target,run);
          });
          return reply(true);
        }
        case 'confirm': case 'retry': case 'recordTask': {
          const target=file('runs',input.runId);
          if(active.has(input.runId)) throw new WorkflowError('当前运行仍在执行。');
          let run:WorkflowRun;
          const flag={stop:false};
          active.set(input.runId,flag);
          try {
            await locked(target,async()=>{
              run=await readJson<WorkflowRun>(target,null)||missing();
              const state=Object.hasOwn(run.states,input.nodeId)?run.states[input.nodeId]:null;
              const node=run.workflow.nodes.find(item=>item.id===input.nodeId);
              if(run.stopped||!state||!node) throw new WorkflowError('当前运行不可继续。');
              const latest=await readJson<WorkflowDefinition>(file('definitions',run.workflowId),null);
              if(input.action!=='recordTask'&&latest?.revision!==run.workflowRevision) throw new WorkflowError('工作流已修改，请运行最新版本。');
              if(input.action==='confirm'&&state.status==='WAITING_CONFIRMATION'&&state.outputs?.approval){
                if(input.approved!==true) {state.status='CANCELLED';run.stopped=true;}
                else {
                  if(state.outputs.approval.connection!==mediaModelFingerprint(snapshotConfig(liveConfig))) throw new WorkflowError('模型连接已变化，需要重新运行确认。');
                  run.confirmations[node.id]=operationDigest(state.outputs.approval);
                  state.status='SUCCEEDED';state.finishedAt=new Date().toISOString();
                }
              } else if(input.action==='retry'&&['FAILED','RUNNING'].includes(state.status)&&roles[node.type]&&input.acceptUnknown===true) {
                run.states[node.id]={status:'PENDING'};
              } else if(input.action==='recordTask'&&state.status==='WAITING_HOST'&&node.type==='generate') {
                const taskId=String(input.taskId||'');
                if(!/^[a-zA-Z0-9_-]{1,180}$/.test(taskId)||state.outputs?.taskId&&state.outputs.taskId!==taskId) throw new WorkflowError('任务 ID 无效或与已关联任务不同。');
                const config=snapshotConfig(liveConfig);
                const approved=nodeInputs(run,node.id).approval;
                if(approved?.connection!==mediaModelFingerprint(config)) throw new WorkflowError('请切回生成这次任务所用的模型连接。');
                state.outputs={taskId};
                await atomicJson(target,run);
                const result=await taskTool(config).execute({taskId},{signal:request.signal});
                let url:URL;
                try {url=new URL(result.videoUrl);} catch {}
                if(result.status==='succeeded'&&url?.protocol==='https:'&&!url.username&&!url.password&&result.model===approved.model) {
                  state.outputs.artifact={taskId,url:url.href,model:result.model,association:'user_linked'};
                  state.status='SUCCEEDED';state.finishedAt=new Date().toISOString();
                } else {
                  state.error=result.status==='succeeded'?'任务模型或视频链接与本次制作不符。':`任务查询状态：${result.status||'unknown'}。`;
                }
              } else throw new WorkflowError('此节点当前不接受该操作。');
              await atomicJson(target,run);
            });
            if(run.stopped){active.delete(run.id);return reply(run);}
            void locked(target,()=>continueRun(run,()=>atomicJson(target,run),flag))
              .catch(()=>ctx.logger?.warn?.('流程画布运行检查点保存失败。')).finally(()=>active.delete(run.id));
            return reply(run);
          } catch(error){active.delete(input.runId);throw error;}
        }
        default: return new Response(null,{status:400,headers});
      }
    } catch(error) {
      return Response.json({error:error instanceof WorkflowError?error.message:'工作流请求失败，请检查本地数据或模型设置。'},{status:400,headers});
    }
  }});
  return ()=>{closed=true; if(typeof dispose==='function')dispose();};
}
