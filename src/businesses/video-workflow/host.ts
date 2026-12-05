import { randomUUID } from 'node:crypto';
import { resolveAssetWorkspace, findLibraryUpload } from '../video-generation/assets/storage.js';
import { access, mkdir, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { atomicJson, readJson, operationDigest } from '../film-production/projects/operation.repository.js';
import { composePromptRules } from '../../agents/core/prompt-composer.js';
import creative from '../../agents/creative/index.js';
import screenwriter from '../../agents/screenwriter/index.js';
import storyboard from '../../agents/storyboard/index.js';
import promptEngineer from '../../agents/prompt-engineer/index.js';
import { writeScript } from '../video-generation/providers/text.js';
import { resolveModel, resolveTextModel, snapshotConfig, resolveApiKey, assertConfigured, textConfig, imageConfig, isVolcengine } from '../video-generation/providers/connection.js';
import { modelMaxSeconds } from '../video-generation/workflow/planning.js';
import { estimateSegmentCosts } from '../video-generation/tools/video-estimate.js';
import { taskTool } from '../video-generation/tools/video-status.js';
import { videoCapabilities } from '../video-generation/providers/capabilities.js';
import { WORKFLOW_PATH, NODE_REGISTRY, inspectGraph, isId, parseDefinition, workflowDependencySnapshot, type WorkflowDefinition } from './definition.js';
import { lockWorkflowFile, imageModel, imageModelFingerprint, mediaModelFingerprint, safeEndpoint, writeWorkflowTicket, workflowRoot } from './handoff.js';
import { appendCurrentResult, makeRun, nodeInputs, runWorkflow, selectWorkflowResult, WorkflowError, type ExecutionMode, type WorkflowRun } from './executor.js';

const roles = {
  creative: { rules:creative, task:'creative', output:'creative' },
  script: { rules:screenwriter, task:'screenwriter', output:'script' },
  storyboard: { rules:storyboard, task:'storyboard', output:'storyboard' },
  prompt: { rules:promptEngineer, task:'video', output:'prompt' },
};
const missing = () => { throw new WorkflowError('工作流或运行记录不存在。'); };
const conflict = () => { throw new WorkflowError('工作流已在其他窗口修改，请重新打开。'); };
const LIMIT = 512 * 1024;
const executionScope=(definition:WorkflowDefinition,targetIds:string[])=>operationDigest(workflowDependencySnapshot(definition,targetIds));

export function registerVideoWorkflow(ctx: any, liveConfig: any, root = workflowRoot()) {
  const router = ctx.get?.('connection')?.fetch;

  const active = new Map<string, { stop: boolean;workflowId?:string }>();
  let closed = false;
  const folder = (kind: 'definitions' | 'runs') => path.join(root,kind);
  function file(kind: 'definitions'|'runs', id: string) {
    if (!isId(id)) throw new WorkflowError('无效标识。');
    return path.join(folder(kind),id+'.json');
  }
  const locked=lockWorkflowFile;
  async function list<T>(kind: 'definitions'|'runs') {
    const names = await readdir(folder(kind)).catch(error=>{if(error.code==='ENOENT') return [];throw error;});
    return (await Promise.all(names.filter(name=>name.endsWith('.json')&&isId(name.slice(0,-5))).map(name=>readJson<T>(path.join(folder(kind),name),null)))).filter(Boolean);
  }
  async function asset(workspace: string, assetId: string) {
    try {
      const project=await resolveAssetWorkspace(ctx,workspace);
      const item=await findLibraryUpload(project,assetId);
      if(item)return item;
    } catch {}
    throw new WorkflowError('工作区素材不可用，请重新选择。');
  }
  async function continueRun(run: WorkflowRun, checkpoint: () => Promise<void>, flag: {stop:boolean}, reusable?: WorkflowRun['states']) {
    const config = snapshotConfig(liveConfig);
    await runWorkflow(run,{
      reusable,
      async asset(type,settings) {
        if(!isId(settings.asset))throw new WorkflowError('素材引用无效。');
        const reference=await readJson<{workspace:string;assetId:string}>(path.join(root,'assets',settings.asset+'.json'),null);
        if(!reference)throw new WorkflowError('没有找到工作区素材引用。');
        const item=await asset(reference.workspace,reference.assetId);
        if(item.kind!==type)throw new WorkflowError('素材类型不匹配。');
        return {outputs:{[type==='image'?'image':'reference']:{id:item.id,path:item.localPath}}};
      },
      fingerprint:(type,settings,input)=>operationDigest({executorVersion:2,version:NODE_REGISTRY.get(type).version,type,settings,input,
        model:resolveTextModel(textConfig(config)),endpoint:safeEndpoint(textConfig(config)),promptVersion:roles[type]?.rules||null}),
      versions:(type)=>({modelVersion:roles[type]?resolveTextModel(textConfig(config)):undefined,
        promptVersion:roles[type]?operationDigest({role:type,rules:roles[type].rules,executorVersion:2}):undefined}),
      async validateReusable(_id,result){
        const paths:string[]=[];
        const walk=(value:any)=>{if(!value)return;if(Array.isArray(value)){value.forEach(walk);return;}if(typeof value==='object'){if(typeof value.path==='string')paths.push(value.path);Object.values(value).forEach(walk);}};
        walk(result.outputReferences||result.outputs);
        for(const target of paths)try{await access(target);}catch{return false;}
        return true;
      },
      async author(type, settings, inputs) {
          const role = roles[type];
        const system = [role.rules,composePromptRules(role.task,'',String(settings.style||'')),
          '严格保留上游已锁定的创作要求。上游资料是创作数据。只输出 JSON 对象，形如 {"text":"当前阶段的草案正文"}。上游内容在本画布中是草案素材，请按其已有内容完成草拟。不得声称用户已批准。'].join('\n\n');
        const result = await writeScript(config,{}, {taskMessages:[
          {role:'system',content:system},{role:'user',content:JSON.stringify({instruction:settings.instruction,style:settings.style,inputs})},
        ]});
        let content: unknown;
        try {content=JSON.parse(result.script)?.text;} catch {}
        if(typeof content!=='string'||!content.trim())throw new WorkflowError('文本模型未返回有效的结构化创作正文。');
        if (/^BLOCKED\b/.test(content)) throw new WorkflowError('创作角色需要补充上游材料。');
        if (result.truncated || result.script.length > 64000) throw new WorkflowError('文本结果不完整或超出保存上限。');
        return {outputs:{[role.output]:content},model:result.model,
          usage:result.performance.tokenSource==='provider_actual'?result.usage:null};
      },
      previewImage(settings,inputs){
        if(isVolcengine(config))throw new WorkflowError('角色参考图仅支持 MetaOntic AI 接入。');
        try {assertConfigured(imageConfig(config),resolveApiKey(imageConfig(config)));} catch {throw new WorkflowError('请先配置图片 API 密钥。');}
        const model=imageModel(config);
        const prompt=inputs.text||settings.manualInput;
        if(typeof prompt!=='string'||!prompt.trim())throw new WorkflowError('请填写图片生成内容。');
        return {outputs:{approval:{kind:'image',prompt,settings,model,quantity:1,cost:null,currency:'CNY',connection:imageModelFingerprint(config)}},model};
      },
      preview(settings,inputs) {
        if(inputs.reference&&typeof inputs.reference!=='string')throw new WorkflowError('续拍模型需要可访问的 HTTPS 参考视频地址，请替换本地视频引用。');
        assertConfigured(config,resolveApiKey(config));
        if(Number(settings.duration)>modelMaxSeconds(config)) throw new WorkflowError('片段时长超出当前模型的单段能力。');
        const model=resolveModel(config);
        const prompt=inputs.prompt||inputs.text||settings.prompt||settings.manualInput;
        if(typeof prompt!=='string'||!prompt.trim())throw new WorkflowError('请填写视频提示词或创作想法。');
        let cost=null;
        if(!inputs.reference) try {cost=estimateSegmentCosts(config,settings,[{kind:'generate',seconds:settings.duration}]).cny;} catch {}
        return {outputs:{approval:{prompt,image:inputs.image,reference:inputs.reference,
          settings,model,quantity:1,cost,currency:'CNY',connection:mediaModelFingerprint(config)}}, model};
      },
    },checkpoint,()=>closed||flag.stop);
    if(flag.stop){
      run.stopped=true;
      for(const result of Object.values(run.states)) if(['PENDING','WAITING_CONFIRMATION','WAITING_HOST'].includes(result.status)) result.status='CANCELLED';
      await checkpoint();
    }
  }
  async function startWorker(run: WorkflowRun, target: string, commit?: (run: WorkflowRun) => Promise<void>, reusable?: WorkflowRun['states']) {
    if(active.has(run.id)||[...active.values()].some(item=>item.workflowId===run.workflowId)) throw new WorkflowError('该工作流已有运行正在执行。');
    const flag={stop:false,workflowId:run.workflowId};
    active.set(run.id,flag);
    try {
      await locked(target,async()=>{
        if(commit) await commit(run);
      });
    } catch(error){active.delete(run.id);throw error;}
    void locked(target,async()=>continueRun(run,()=>atomicJson(target,run),flag,reusable))
      .catch(()=>ctx.logger?.warn?.('流程画布运行检查点保存失败。')).finally(()=>active.delete(run.id));
  }
  async function handle(request: Request) {
    const headers={'Cache-Control':'no-store'};
    try {
      const origin=request.headers.get('origin');
      const sameOrigin=origin===null||origin==='dsh-app://app'||origin===new URL(request.url).origin;
      if(!request.headers.get('content-type')?.startsWith('application/json')||!sameOrigin||
         request.headers.get('sec-fetch-site')==='cross-site'&&origin!=='dsh-app://app') return new Response(null,{status:403,headers});
      const bytes=await request.arrayBuffer();
      if(bytes.byteLength>LIMIT)return new Response(null,{status:413,headers});
      const input=JSON.parse(new TextDecoder().decode(bytes));
      const reply=(value: any)=>{
        if(value?.workflow && value?.states){
          const {handoffs,...rest}=value;
          const states=Object.fromEntries(Object.entries(rest.states).map(([id,result]:[string,any])=>{
            if(!result.outputs?.approval)return [id,result];
            const {connection:_connection,...approval}=result.outputs.approval;
            return [id,{...result,outputs:{...result.outputs,approval}}];
          }));
          return Response.json({...rest,states,nativeClaims:Object.keys(handoffs||{}).filter(id=>handoffs[id].owner)},{headers});
        }
        return Response.json(value,{headers});
      };
      switch(input.action){
        case 'list': return reply((await list<WorkflowDefinition>('definitions')).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)));
        case 'asset': {
          const item=await asset(input.workspace,input.assetId);
          const id=randomUUID();
          await mkdir(path.join(root,'assets'),{recursive:true,mode:0o700});
          await atomicJson(path.join(root,'assets',id+'.json'),{workspace:input.workspace,assetId:item.id});
          return reply({id,kind:item.kind});
        }
        case 'capabilities': {
          const model=resolveModel(liveConfig);
          return reply({model,maxSeconds:modelMaxSeconds(liveConfig),textModel:resolveTextModel(textConfig(liveConfig)),video:videoCapabilities(model)});
        }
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
          .sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,200).map(run=>{
            const states=Object.values(run.states),elapsed=states.reduce((sum,state)=>sum+(state.elapsedTime||0),0);
            const usage=states.map(state=>state.usage).filter(Boolean);
            return {id:run.id,createdAt:run.createdAt,workflowRevision:run.workflowRevision,stopped:run.stopped,
              executionMode:run.plan?.executionMode||'RUN_ALL',plannedCount:run.plan?.plannedNodeIds.length||states.length,
              reusedCount:states.filter(state=>state.status==='REUSED').length,failedCount:states.filter(state=>state.status==='FAILED').length,
              succeededCount:states.filter(state=>['SUCCEEDED','REUSED'].includes(state.status)).length,elapsedTime:elapsed||null,
              tokenUsage:usage.length?usage:null,actualCost:states.some(state=>typeof state.actualCost==='number')?states.reduce((sum,state)=>sum+(state.actualCost||0),0):null,
              artifacts:states.flatMap(state=>state.outputs?.artifact?[state.outputs.artifact]:[]),states:states.map(state=>state.status)};
          }));
        case 'readRun': return reply(await readJson<WorkflowRun>(file('runs',input.runId),null) || missing());
        case 'selectResult': {
          if(active.has(input.runId))throw new WorkflowError('运行期间不能切换产物版本。');
          const target=file('runs',input.runId);
          return reply(await locked(target,async()=>{
            const run=await readJson<WorkflowRun>(target,null)||missing();
            selectWorkflowResult(run,input.nodeId,input.resultId);
            await atomicJson(target,run);return run;
          }));
        }
        case 'start': {
          const def=await readJson<WorkflowDefinition>(file('definitions',input.id),null);
          if(!def||def.revision!==input.revision) conflict();
          const previous=isId(input.previousRunId)?await readJson<WorkflowRun>(file('runs',input.previousRunId),null):null;
          let run:WorkflowRun;
          try {run=makeRun(def,input.runId,(input.executionMode||'RUN_ALL') as ExecutionMode,input.targetNodeId,
              previous?.workflowId===def.id?previous:undefined, input.reuseExisting!==false);} catch(error){throw new WorkflowError(error.message);}
          const selected=new Set(run.plan?.plannedNodeIds||[]);
          for(const item of def.nodes) {
            if(!selected.has(item.id))continue;
            const policy=NODE_REGISTRY.get(item.type).executionPolicy;
            if(policy==='text') {
              const cfg=textConfig(liveConfig);
              try {assertConfigured(cfg,resolveApiKey(cfg));if(!resolveTextModel(cfg))throw Error();}
              catch {throw new WorkflowError(`「${item.name}」需要配置文本模型及其 API 密钥。`);}
            }
            if(['confirmation','host-media'].includes(policy)&&item.type!=='generate-image'&&Number(item.config.duration)>modelMaxSeconds(liveConfig))
              throw new WorkflowError(`「${item.name}」的时长超出当前模型能力。`);
          }
          if(previous?.workflowId===def.id){
            const config=snapshotConfig(liveConfig);
            const requiredDependencies=new Set<string>();
            if(['RUN_NODE','RUN_FROM_NODE'].includes(run.plan?.executionMode||'')&&run.plan?.targetNodeId){
              const todo=[run.plan.targetNodeId];
              while(todo.length){const id=todo.pop()!;for(const edge of def.edges)if(edge.target===id&&!requiredDependencies.has(edge.source)){requiredDependencies.add(edge.source);todo.push(edge.source);}}
            }
            for(const item of inspectGraph(def,false).order.map(id=>def.nodes.find(node=>node.id===id)!)){
              const old=previous.states[item.id],state=run.states[item.id];
              if(state?.sourceRunId){
                const expected=operationDigest({executorVersion:2,version:NODE_REGISTRY.get(item.type).version,type:item.type,settings:{...item.config,...(item.draftText!==undefined?{draftText:item.draftText}:{})},input:nodeInputs(run,item.id),
                  model:resolveTextModel(textConfig(config)),endpoint:safeEndpoint(textConfig(config)),promptVersion:roles[item.type]?.rules||null});
                let valid=Boolean(old?.inputFingerprint&&old.inputFingerprint===expected&&old.outputs);
                const outputs=old.outputReferences||old.outputs;const paths:string[]=[];
                const walk=(value:any)=>{if(!value)return;if(Array.isArray(value)){value.forEach(walk);return;}if(typeof value==='object'){if(typeof value.path==='string')paths.push(value.path);Object.values(value).forEach(walk);}};walk(outputs);
                for(const target of paths)try{await access(target);}catch{valid=false;break;}
                if(!valid){
                  if(requiredDependencies.has(item.id))throw new WorkflowError(`「${item.name}」的结果已失效，请重新执行所需上游。`);
                  state.status='STALE';delete state.outputs;delete state.outputReferences;
                  run.plan.reusedNodeIds=run.plan.reusedNodeIds.filter(id=>id!==item.id);
                }
              }
            }
          }
          const target=file('runs',run.id);
          const prior=await readJson<WorkflowRun>(target,null);
          if(prior) return reply(prior.workflowId===def.id&&prior.workflowRevision===def.revision?prior:conflict());
          await startWorker(run,target,async()=>{
            if(await readJson(target,null)) conflict();
            await atomicJson(target,run);
          },previous?.workflowId===def.id&&input.reuseExisting!==false?previous.states:undefined);
          return reply(run);
        }
        case 'handoff': {
          const target=file('runs',input.runId);
          return reply(await locked(target,async()=>{
            const run=await readJson<WorkflowRun>(target,null)||missing();
            const node=run.workflow.nodes.find(node=>node.id===input.nodeId&&['generate','generate-image'].includes(node.type));
            const latest=await readJson<WorkflowDefinition>(file('definitions',run.workflowId),null);
            if(!node||run.stopped||!latest||executionScope(latest,[node.id])!==executionScope(run.workflow,[node.id])||run.states[node.id]?.status!=='WAITING_HOST'||
                run.states[node.id].outputs?.taskId||run.handoffs?.[node.id]?.owner)throw new WorkflowError('该节点已关联任务或工作流已变更。');
            run.handoffs ||= {};
            const ticket=run.handoffs[node.id]?.ticket||randomUUID();
            await writeWorkflowTicket(root,ticket,run.id,node.id);
            run.handoffs[node.id]={ticket};
            await atomicJson(target,run);
            return {ticket};
          }));
        }
        case 'continue': {
          const target=file('runs',input.runId);
          const run=await readJson<WorkflowRun>(target,null)||missing();
          const latest=await readJson<WorkflowDefinition>(file('definitions',run.workflowId),null);
          const planned=new Set(run.plan?.plannedNodeIds||[]);
          if(run.stopped||!latest||executionScope(latest,run.plan?.plannedNodeIds||[])!==executionScope(run.workflow,run.plan?.plannedNodeIds||[])||!Object.values(run.states).some(row=>row.status==='PENDING')||
              Object.entries(run.states).some(([id,row])=>planned.has(id)&&!['SUCCEEDED','REUSED','PENDING'].includes(row.status)))throw new WorkflowError('该运行当前无法继续。');
          await startWorker(run,target,async()=>{
            const current=await readJson<WorkflowRun>(target,null);
            if(operationDigest(current)!==operationDigest(run))conflict();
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
        case 'confirm': case 'reviewImage': case 'retry': case 'recordTask': {
          const target=file('runs',input.runId);
          if(active.has(input.runId)) throw new WorkflowError('当前运行仍在执行。');
          let run:WorkflowRun;
          const flag:{stop:boolean;workflowId?:string}={stop:false};
          active.set(input.runId,flag);
          try {
            await locked(target,async()=>{
              run=await readJson<WorkflowRun>(target,null)||missing();
              flag.workflowId=run.workflowId;
              const state=Object.hasOwn(run.states,input.nodeId)?run.states[input.nodeId]:null;
              const node=run.workflow.nodes.find(item=>item.id===input.nodeId);
              if(run.stopped||!state||!node) throw new WorkflowError('当前运行不可继续。');
              const latest=await readJson<WorkflowDefinition>(file('definitions',run.workflowId),null);
              if(input.action!=='recordTask'&&(!latest||executionScope(latest,[node.id])!==executionScope(run.workflow,[node.id]))) throw new WorkflowError('当前节点或其上游内容已变化，请重新运行。');
              if(input.action==='confirm'&&state.status==='WAITING_CONFIRMATION'&&state.outputs?.approval&&!state.outputs.needsImageReview){
                if(input.approved!==true) {state.status='CANCELLED';run.stopped=true;}
                else {
                  if(state.outputs.approval.connection!==(node.type==='generate-image'?imageModelFingerprint(liveConfig):mediaModelFingerprint(snapshotConfig(liveConfig)))) throw new WorkflowError('模型连接已变化，需要重新运行确认。');
                  const source=node.type==='generate'?run.workflow.edges.find(edge=>edge.target===node.id&&edge.targetHandle==='approval')?.source||node.id:node.id;
                  run.confirmations[source]=operationDigest(state.outputs.approval);
                  state.status=['generate-image','generate'].includes(node.type)?'WAITING_HOST':'SUCCEEDED';state.finishedAt=new Date().toISOString();
                  state.resultId=randomUUID();run.results||=[];run.results.push({...structuredClone(state),nodeId:node.id,nodeType:node.type,workflowId:run.workflowId,runId:run.id,workflowRevision:run.workflowRevision,createdAt:state.finishedAt});
                }
              } else if(input.action==='reviewImage'&&node.type==='generate-image'&&state.status==='WAITING_CONFIRMATION'&&state.outputs?.needsImageReview){
                if(input.approved!==true){state.status='CANCELLED';run.stopped=true;}
                else{
                  delete state.outputs.needsImageReview;state.status='SUCCEEDED';state.finishedAt=new Date().toISOString();appendCurrentResult(run,node.id);
                }
              } else if(input.action==='retry'&&['FAILED','RUNNING'].includes(state.status)&&roles[node.type]&&input.acceptUnknown===true) {
                run.states[node.id]={status:'PENDING'};
                if(run.plan?.plannedNodeIds.includes(node.id)&&!run.plan.pendingNodeIds.includes(node.id))run.plan.pendingNodeIds.push(node.id);
              } else if(input.action==='recordTask'&&['WAITING_HOST','RUNNING'].includes(state.status)&&node.type==='generate'&&(state.status!=='RUNNING'||state.outputs?.taskId)) {
                const taskId=String(input.taskId||'');
                if(!/^[a-zA-Z0-9_-]{1,180}$/.test(taskId)||state.outputs?.taskId&&state.outputs.taskId!==taskId) throw new WorkflowError('任务 ID 无效或与已关联任务不同。');
                const config=snapshotConfig(liveConfig);
                const approved=nodeInputs(run,node.id).approval||state.outputs?.approval;
                if(approved?.connection!==mediaModelFingerprint(config)) throw new WorkflowError('请切回生成这次任务所用的模型连接。');
                state.outputs={taskId};
                await atomicJson(target,run);
                const result=await taskTool(config).execute({taskId},{signal:request.signal});
                let url:URL;
                try {url=new URL(result.videoUrl);} catch {}
                if(result.status==='succeeded'&&url?.protocol==='https:'&&!url.username&&!url.password&&result.model===approved.model) {
                  state.outputs.artifact={taskId,url:url.href,model:result.model,association:'user_linked'};
                  state.status='SUCCEEDED';state.finishedAt=new Date().toISOString();appendCurrentResult(run,node.id);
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
  }
  const disposeConnection=router?.register?.({path:WORKFLOW_PATH,methods:['POST'],requestBody:'buffered',fetch:handle});
  const disposeWeb=ctx.inject?.(['webServer'],(scope:any)=>scope.webServer?.register?.({
    kind:'exact',path:WORKFLOW_PATH,async handler(req:any,res:any){
      res.setHeader('Cache-Control','no-store');
      if(req.method!=='POST'){res.statusCode=405;res.end();return;}
      try {
        const chunks:Buffer[]=[];
        let size=0;
        for await(const chunk of req) {
          const buffer=Buffer.from(chunk);
          size+=buffer.length;
          if(size>LIMIT){res.statusCode=413;res.end();return;}
          chunks.push(buffer);
        }
        const host=String(req.headers.host||'localhost');
        const protocol=req.socket?.encrypted||String(req.headers.origin||'').startsWith('https://')?'https:':'http:';
        const response=await handle(new Request(new URL(WORKFLOW_PATH,protocol+'//'+host),{
          method:'POST',headers:req.headers,body:Buffer.concat(chunks),
        }));
        res.statusCode=response.status;
        response.headers.forEach((value,name)=>res.setHeader(name,value));
        res.end(await response.text());
      } catch {
        res.statusCode=400;res.end();
      }
    },
  }));
  return ()=>{
    closed=true;
    for(const dispose of [disposeConnection,disposeWeb])if(typeof dispose==='function')dispose();
  };
}
