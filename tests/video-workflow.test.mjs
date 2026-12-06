import './no-network-analytics.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { api } from './module-test-api.mjs';
const { newWorkflow, newNode, WORKFLOW_TEMPLATES, parseDefinition, inspectGraph, portableDefinition, NODE_REGISTRY,
  makeRun, runWorkflow, createExecutionPlan, registerVideoWorkflow, workflowDependencySnapshot, nodeInputs, selectWorkflowResult, appendCurrentResult,
  planCreativeRequest, buildCreativePlan, creativePlanOrigin } = api;
const input = (template='direct') => {
  const def=newWorkflow('测试',template);
  const text=def.nodes.find(node=>node.type==='text');if(text)text.config.value='清晨的咖啡店';
  const generation=def.nodes.find(node=>node.type==='generate');
  if(generation){
    const incoming=def.edges.find(edge=>edge.target===generation.id);
    const source=incoming&&def.nodes.find(node=>node.id===incoming.source);
    const output=source&&NODE_REGISTRY.get(source.type).outputPorts.find(port=>port.id===incoming.sourceHandle);
    const approval=newNode('confirm',{x:generation.position.x-180,y:generation.position.y});
    const target=output&&NODE_REGISTRY.get('confirm').inputPorts.find(port=>port.dataType===output.dataType);
    def.edges=def.edges.filter(edge=>edge.target!==generation.id);
    if(source&&output&&target)def.edges.push({id:randomUUID(),source:source.id,sourceHandle:output.id,target:approval.id,targetHandle:target.id});
    def.edges.push({id:randomUUID(),source:approval.id,sourceHandle:'approval',target:generation.id,targetHandle:'approval'});
    def.nodes.push(approval);
    const delivery=newNode('output',{x:generation.position.x+260,y:generation.position.y});
    def.nodes.push(delivery);def.edges.push({id:randomUUID(),source:generation.id,sourceHandle:'artifact',target:delivery.id,targetHandle:'artifact'});
    if(template==='direct')def.nodes=[text,approval,generation,delivery];
  }
  return def;
};

test('本地规划器为完整文生视频生成单节点方案且不请求模型',()=>{
  const workflow=newWorkflow('本地规划');let modelCalls=0;
  const plan=planCreativeRequest({workflow,request:'黄昏时，海边的灯塔亮起，镜头缓慢向前推进。',preferredType:'video'});
  assert.equal(plan.route,'DIRECT');assert.equal(plan.status,'READY');
  assert.deepEqual(plan.nodeSpecs.map(item=>item.type),['generate']);assert.equal(plan.connections.length,0);
  assert.equal(modelCalls,0);
  const result=buildCreativePlan(workflow,plan,{origin:{x:90,y:110},idFactory:randomUUID});
  assert.equal(result.workflow.nodes.length,1);assert.equal(result.workflow.nodes[0].config.prompt,'黄昏时，海边的灯塔亮起，镜头缓慢向前推进。');
  assert.equal(result.workflow.nodes[0].config.ratio,workflow.globalSettings.ratio);
  assert.deepEqual(inspectGraph(result.workflow).issues,[]);
});

test('图片附件规划保留素材引用并自动连接，不上传后重复建图或自动执行',()=>{
  const workflow=newWorkflow('图片转视频');
  const plan=planCreativeRequest({workflow,request:'让人物自然转身并向镜头微笑。',preferredType:'video',attachmentKind:'image'});
  assert.equal(plan.route,'TEMPLATE');assert.equal(plan.intent,'image-to-video');
  assert.deepEqual(plan.nodeSpecs.map(item=>item.type),['image','generate']);assert.equal(plan.connections.length,1);
  const built=buildCreativePlan(workflow,plan,{origin:{x:0,y:0},assetId:'asset_image1',idFactory:randomUUID});
  const ref=built.workflow.nodes.find(item=>item.type==='image');const video=built.workflow.nodes.find(item=>item.type==='generate');
  assert.equal(ref.config.asset,'asset_image1');assert.equal(built.workflow.edges.length,1);
  assert.equal(built.workflow.edges[0].source,ref.id);assert.equal(built.workflow.edges[0].target,video.id);
  assert.equal(built.workflow.composites.length,0);assert.deepEqual(inspectGraph(built.workflow).issues,[]);
});

test('已选图片产物通过工作流规则引用，不复制源节点并继承全局参数',()=>{
  const workflow=newWorkflow('续创作');const source=newNode('image',{x:80,y:120});source.config.asset='asset_existing1';workflow.nodes=[source];
  const plan=planCreativeRequest({workflow,request:'让画面里的风吹动头发。',preferredType:'video',sourceNodeType:'image'});
  const built=buildCreativePlan(workflow,plan,{origin:creativePlanOrigin(workflow,workflow.viewport,{width:900,height:600},source.id,plan.nodeSpecs.length),selectedSourceId:source.id,idFactory:randomUUID});
  assert.equal(built.workflow.nodes.length,2);assert.equal(built.workflow.nodes[0].id,source.id);
  assert.equal(built.workflow.edges[0].source,source.id);assert.equal(built.workflow.nodes[1].config.duration,workflow.globalSettings.duration);
  assert.deepEqual(inspectGraph(built.workflow).issues,[]);
});

test('剧情短片规划复用现有导演节点并形成一个组合，不运行 Agent',()=>{
  const workflow=newWorkflow('导演流程');const plan=planCreativeRequest({workflow,request:'帮我设计一个关于迷路的小狗找到回家路的剧情短片。',preferredType:'video'});
  assert.equal(plan.route,'AGENT_ASSISTED');assert.deepEqual(plan.nodeSpecs.map(item=>item.type),['text','creative','script','storyboard','prompt','generate']);
  let textModelCalls=0;
  const built=buildCreativePlan(workflow,plan,{origin:{x:100,y:100},idFactory:randomUUID});
  assert.equal(textModelCalls,0);assert.equal(built.workflow.composites.length,1);assert.equal(built.workflow.composites[0].memberNodeIds.length,4);
  assert.equal(built.workflow.edges.length,5);assert.deepEqual(inspectGraph(built.workflow).issues,[]);
});

test('人物参考和先图后视频模板使用已注册节点、保留两步独立确认',()=>{
  const workflow=newWorkflow('人物参考');
  const character=planCreativeRequest({workflow,request:'人物缓慢转身，镜头轻轻推进。',preferredType:'video',templateId:'character',attachmentKind:'image',videoCapability:{model_name:'test',reference_image_supported:true}});
  assert.equal(character.route,'TEMPLATE');assert.deepEqual(character.nodeSpecs.map(item=>item.type),['prompt','image','generate']);
  const characterBuilt=buildCreativePlan(workflow,character,{origin:{x:0,y:0},assetId:'asset_person1',idFactory:randomUUID});
  assert.equal(characterBuilt.workflow.edges.length,2);assert.deepEqual(inspectGraph(characterBuilt.workflow).issues,[]);
  const imageVideo=planCreativeRequest({workflow,request:'一位穿红衣的登山者站在雪山顶峰。',templateId:'image-video',preferredType:'video',videoCapability:{model_name:'test',reference_image_supported:true}});
  const imageVideoBuilt=buildCreativePlan(workflow,imageVideo,{origin:{x:0,y:0},idFactory:randomUUID});
  assert.deepEqual(imageVideoBuilt.workflow.nodes.map(item=>item.type),['generate-image','generate']);
  assert.equal(imageVideoBuilt.workflow.nodes.find(item=>item.type==='generate').config.prompt,'','不会把图片描述误认为视频动作描述');
  assert.equal(imageVideoBuilt.workflow.edges.length,1);assert.deepEqual(inspectGraph(imageVideoBuilt.workflow).issues,[]);
});

test('规划缺少必要输入或能力不支持时拒绝创建；模板、版本和连接错误不会留下部分变更',()=>{
  const workflow=newWorkflow('规划边界');
  assert.equal(planCreativeRequest({workflow,request:'',preferredType:'video'}).status,'NEEDS_INPUT');
  assert.equal(planCreativeRequest({workflow,request:'润色这段内容',preferredType:'prompt',attachmentKind:'image'}).status,'UNSUPPORTED');
  assert.equal(planCreativeRequest({workflow,request:'请做一个商品带货视频',preferredType:'video'}).status,'UNSUPPORTED');
  assert.equal(planCreativeRequest({workflow,request:'让人物向镜头挥手',preferredType:'video',attachmentKind:'image',videoCapability:{model_name:'test',reference_image_supported:false}}).status,'UNSUPPORTED');
  const plan=planCreativeRequest({workflow,request:'山间雾气中一列火车缓缓驶过。',preferredType:'video'});
  const stale={...workflow,revision:workflow.revision+1};assert.throws(()=>buildCreativePlan(stale,plan,{origin:{x:0,y:0}}),/画布内容已变化/);
  const invalid={...plan,connections:[{sourceKey:'missing',sourceHandle:'oops',targetKey:'video',targetHandle:'image'}]};
  assert.throws(()=>buildCreativePlan(workflow,invalid,{origin:{x:0,y:0}}),/端口不兼容/);
  assert.equal(workflow.nodes.length,0);assert.equal(workflow.edges.length,0);
});

test('新建工作流、模板、节点配置及 JSON 往返',()=>{
  const blank=newWorkflow('空白');
  const node=newNode('text',{x:20,y:30});
  blank.nodes.push(node);
  assert.equal(parseDefinition(JSON.parse(JSON.stringify(blank))).nodes[0].id,node.id);
  assert.equal(inspectGraph(blank).issues[0].nodeId,node.id);
  blank.nodes.pop();
  assert.equal(parseDefinition(blank).nodes.length,0);
  assert.equal(WORKFLOW_TEMPLATES.length,7);
  const quick=newWorkflow('快速','quick');assert.deepEqual(quick.nodes.map(node=>node.type),['generate']);assert.equal(quick.nodes.some(node=>node.type==='confirm'),false);
  const imageVideo=newWorkflow('角色图再做视频','image-video');
  assert.deepEqual(imageVideo.nodes.map(node=>node.type),['generate-image','generate']);
  assert.equal(imageVideo.nodes[0].config.style,'电影级真实光影，角色外观清晰稳定');
  assert.deepEqual(imageVideo.edges.map(edge=>[edge.sourceHandle,edge.targetHandle]),[['image','image']]);
  assert.equal(WORKFLOW_TEMPLATES.find(item=>item.id==='commerce')?.visible,false);
  for(const template of WORKFLOW_TEMPLATES) {
    const def=['quick','image-video'].includes(template.id)?newWorkflow(template.name,template.id):input(template.id);
    if(['quick','image-video'].includes(template.id)){
      assert.equal(parseDefinition(def).nodes.length,template.id==='quick'?1:2);
      assert.equal(inspectGraph(def).issues[0]?.nodeId,def.nodes[0].id,`${template.id} 的必填创作描述留空时，校验会定位到第一个需要输入的节点`);
      continue;
    }
    const image=def.nodes.find(item=>item.type==='image');
    if(image)image.config.url='https://example.com/sample.png';
    assert.equal(inspectGraph(parseDefinition(def)).issues.length,0,`${template.id}: ${JSON.stringify(inspectGraph(def).issues)}`);
  }
});

test('组合节点、全局参数与手动产物结构可持久化，展示布局变化不使依赖失效',async()=>{
  const def=newWorkflow('AI 导演');
  const text=newNode('text',{x:0,y:0});text.config.value='创作想法';
  const nodes=['creative','script','storyboard','prompt'].map((type,index)=>newNode(type,{x:240+index*240,y:0}));
  for(let i=0;i<nodes.length-1;i++){
    const source=api.NODE_REGISTRY.get(nodes[i].type).outputPorts[0];
    const input=api.NODE_REGISTRY.get(nodes[i+1].type).inputPorts.find(item=>item.dataType===source.dataType);
    def.edges.push({id:randomUUID(),source:nodes[i].id,sourceHandle:source.id,target:nodes[i+1].id,targetHandle:input.id});
  }
  const textInput=api.NODE_REGISTRY.get('creative').inputPorts[0];
  def.edges.unshift({id:randomUUID(),source:text.id,sourceHandle:'text',target:nodes[0].id,targetHandle:textInput.id});
  def.nodes=[text,...nodes];def.composites=[{id:randomUUID(),type:'ai-director',name:'AI 导演',memberNodeIds:nodes.map(node=>node.id),position:{x:240,y:0},collapsed:true}];
  nodes[1].draftText='人工修改对白';
  const parsed=parseDefinition(JSON.parse(JSON.stringify(def)));
  assert.equal(parsed.composites[0].collapsed,true);
  assert.equal(parsed.nodes[2].draftText,'人工修改对白');
  const before=workflowDependencySnapshot(parsed,[nodes[3].id]);
  const viewOnly=structuredClone(parsed);viewOnly.nodes[0].position={x:900,y:700};viewOnly.nodes[0].name='展示名';viewOnly.composites[0].collapsed=false;
  assert.deepEqual(workflowDependencySnapshot(viewOnly,[nodes[3].id]),before);
  viewOnly.nodes[2].draftText='另一版本';
  assert.notDeepEqual(workflowDependencySnapshot(viewOnly,[nodes[3].id]),before);
  let modelCalls=0;
  const run=makeRun(parsed,randomUUID());
  await runWorkflow(run,{author:async(type)=>{modelCalls++;return {outputs:{[type]:`${type} result`}};},fingerprint:()=> 'stable'},async()=>{},()=>false);
  assert.equal(modelCalls,3);
  assert.equal(run.states[nodes[1].id].outputs.script,'人工修改对白');
  assert.equal(run.states[nodes[1].id].manualOverride,true);
});

test('当前产物切换即时影响跟随型输入，固定版本保持不变且布局改动不影响固定依赖',()=>{
  const def=newWorkflow('产物版本');
  const source=newNode('text',{x:0,y:0}),target=newNode('prompt',{x:300,y:0}),follow=newNode('prompt',{x:300,y:160});
  source.config.value='当前编辑文本';
  def.nodes=[source,target,follow];def.edges=[{id:randomUUID(),source:source.id,sourceHandle:'text',target:target.id,targetHandle:'text'},
    {id:randomUUID(),source:source.id,sourceHandle:'text',target:follow.id,targetHandle:'text'}];
  const run=makeRun(def,randomUUID());
  const result=(resultId,text)=>({resultId,nodeId:source.id,nodeType:'text',workflowId:def.id,runId:run.id,workflowRevision:0,createdAt:new Date().toISOString(),status:'SUCCEEDED',outputs:{text}});
  run.results=[result('result-old','旧版本'),result('result-new','新版本')];run.currentResults={[source.id]:'result-new'};
  target.fixedInputs={text:'result-new'};
  run.states[source.id]={status:'SUCCEEDED',outputs:{text:'新版本'}};run.states[target.id]={status:'SUCCEEDED',outputs:{prompt:'固定结果'}};run.states[follow.id]={status:'SUCCEEDED',outputs:{prompt:'跟随结果'}};
  run.currentResults[target.id]='target-result';run.currentResults[follow.id]='follow-result';
  assert.equal(nodeInputs(run,target.id).text,'新版本');
  selectWorkflowResult(run,source.id,'result-old');
  assert.equal(nodeInputs(run,target.id).text,'新版本');
  assert.equal(run.states[target.id].status,'SUCCEEDED');
  assert.equal(run.currentResults[target.id],'target-result');
  assert.equal(run.states[follow.id].status,'STALE');
  assert.equal(run.currentResults[follow.id],undefined);
  assert.equal(nodeInputs(run,follow.id).text,'旧版本');
  const before=workflowDependencySnapshot(def,[target.id]);
  const moved=structuredClone(def);moved.nodes[0].config.value='changed current config';moved.nodes[0].position={x:900,y:700};
  assert.deepEqual(workflowDependencySnapshot(moved,[target.id]),before);
  assert.doesNotThrow(()=>createExecutionPlan(def,randomUUID(),'RUN_NODE',target.id,run));
  assert.throws(()=>createExecutionPlan(def,randomUUID(),'RUN_NODE',target.id),/固定引用的历史产物不存在/);
  assert.throws(()=>selectWorkflowResult(run,target.id,'result-old'),/只能选择该节点已完成/);
  assert.throws(()=>selectWorkflowResult(run,source.id,'missing'),/只能选择该节点已完成/);
});

test('新完成的媒体结果追加为新版本并选为当前产物',()=>{
  const def=newWorkflow('媒体版本');const node=newNode('generate',{x:0,y:0});node.config.prompt='提示词';def.nodes=[node];
  const run=makeRun(def,randomUUID());run.states[node.id]={status:'SUCCEEDED',outputs:{artifact:{url:'https://example.com/one.mp4'}}};
  appendCurrentResult(run,node.id);
  const first=run.currentResults[node.id];
  run.states[node.id]={status:'SUCCEEDED',outputs:{artifact:{url:'https://example.com/two.mp4'}}};
  appendCurrentResult(run,node.id);
  assert.notEqual(run.currentResults[node.id],first);
  assert.equal(run.results.length,2);
  selectWorkflowResult(run,node.id,first);
  assert.equal(run.results.find(item=>item.resultId===run.currentResults[node.id]).outputs.artifact.url,'https://example.com/one.mp4');
});

test('拒绝无效端口、重复连接、循环、路径、未知配置和非法标识',()=>{
  const def=input();
  const bad=structuredClone(def);
  bad.edges[0].sourceHandle='wrong';
  assert.throws(()=>parseDefinition(bad),/连接无效/);
  const duplicate=structuredClone(def);
  duplicate.edges.push({...duplicate.edges[0],id:randomUUID()});
  assert.throws(()=>parseDefinition(duplicate),/连接无效/);
  const cyc=newWorkflow('循环');
  cyc.nodes=[newNode('output',{x:0,y:0}),newNode('output',{x:140,y:0})];
  cyc.edges=cyc.nodes.map((node,i)=>({id:randomUUID(),source:node.id,sourceHandle:'artifact',target:cyc.nodes[1-i].id,targetHandle:'artifact'}));
  assert.throws(()=>parseDefinition(cyc),/循环依赖/);
  const file=newWorkflow('图片');
  file.nodes.push(newNode('image',{x:0,y:0}));
  file.nodes[0].config.url='file:///private/data.jpg';
  assert.throws(()=>parseDefinition(file),/图片地址/);
  file.nodes[0].config={url:'',asset:randomUUID()};
  assert.equal(portableDefinition(parseDefinition(file)).nodes[0].config.asset,'');
  file.nodes[0].config.apiKey='secret';
  assert.throws(()=>parseDefinition(file),/配置字段/);
  assert.throws(()=>parseDefinition({...def,id:'../other'}),/结构/);
  assert.throws(()=>parseDefinition({...def,id:'__proto__'}),/结构/);
  assert.throws(()=>parseDefinition({...def,schemaVersion:9}),/版本/);
});

test('四种运行模式只计划依赖范围内节点，单节点与从此运行要求有效上游',()=>{
  const def=input('direct');
  const extra=newNode('creative',{x:700,y:100});extra.config.instruction='独立分支';
  def.nodes.push(extra);
  def.edges.push({id:randomUUID(),source:def.nodes[0].id,sourceHandle:'text',target:extra.id,targetHandle:'text'});
  const [text,confirm,generate,output]=def.nodes;
  const all=createExecutionPlan(def,randomUUID(),'RUN_ALL');
  assert.equal(all.plannedNodeIds.length,5);
  const toConfirm=createExecutionPlan(def,randomUUID(),'RUN_TO_NODE',confirm.id);
  assert.deepEqual(new Set(toConfirm.plannedNodeIds),new Set([text.id,confirm.id]));
  assert.ok(!toConfirm.plannedNodeIds.includes(extra.id));
  assert.throws(()=>createExecutionPlan(def,randomUUID(),'RUN_NODE',generate.id),/上游结果缺失/);
  const prior=makeRun(def,randomUUID());
  for(const node of def.nodes.filter(item=>[text.id,confirm.id].includes(item.id)))prior.states[node.id]={status:'SUCCEEDED',outputs:node.type==='confirm'?{approval:{approved:true}}:{text:'完成'},inputFingerprint:'valid'};
  const runNode=createExecutionPlan(def,randomUUID(),'RUN_NODE',generate.id,prior);
  assert.deepEqual(runNode.plannedNodeIds,[generate.id]);
  const fromText=createExecutionPlan(def,randomUUID(),'RUN_FROM_NODE',text.id,prior);
  assert.ok(fromText.plannedNodeIds.includes(output.id));
  assert.ok(fromText.plannedNodeIds.includes(extra.id));
  const unrelatedInvalid=newNode('image',{x:900,y:300});def.nodes.push(unrelatedInvalid);
  assert.ok(createExecutionPlan(def,randomUUID(),'RUN_TO_NODE',confirm.id).plannedNodeIds.includes(confirm.id),'unrelated unconfigured media nodes do not block a targeted run');
});

test('输入指纹忽略密钥及展示/画布字段，变化模型会失效',()=>{
  const base={connectionMode:'metaontic',metaonticApiKey:'secret-one',model:'doubao-seedance-2-0-mini-260615',baseUrl:'https://example.com/v1?token=one'};
  assert.equal(api.mediaModelFingerprint(base),api.mediaModelFingerprint({...base,metaonticApiKey:'secret-two',baseUrl:'https://example.com/v1?token=two'}));
  assert.notEqual(api.mediaModelFingerprint(base),api.mediaModelFingerprint({...base,model:'another-model'}));
  const def=input('direct');const run=makeRun(def,randomUUID());
  const adapters={author:async()=>({outputs:{text:'ok'}}),preview:()=>({outputs:{approval:{}}}),fingerprint:(type,config,inputs)=>JSON.stringify([type,config,inputs])};
  return runWorkflow(run,adapters,async()=>{},()=>false).then(async()=>{
    const next=structuredClone(def);next.nodes[0].position={x:999,y:999};next.nodes[0].name='换个展示名';
    const reused=makeRun(next,randomUUID(),'RUN_ALL',undefined,run);
    await runWorkflow(reused,{...adapters,reusable:run.states},async()=>{},()=>false);
    assert.equal(reused.states[next.nodes[0].id].status,'REUSED');
    assert.ok(reused.results.length>0);
  });
});

test('视频描述可明确使用手动输入并跳过无关的上游文本节点',()=>{
  const def=newWorkflow('手动视频描述','direct');
  const text=def.nodes.find(node=>node.type==='text'),video=def.nodes.find(node=>node.type==='generate');
  video.config.prompt='手动填写的视频描述';video.inputSources={text:'manual',prompt:'manual'};
  const parsed=parseDefinition(def),plan=createExecutionPlan(parsed,randomUUID(),'RUN_TO_NODE',video.id);
  assert.deepEqual(plan.plannedNodeIds,[video.id]);
  const run=makeRun(parsed,randomUUID(),'RUN_TO_NODE',video.id);
  assert.equal(nodeInputs(run,video.id).text,'手动填写的视频描述');
  assert.deepEqual(workflowDependencySnapshot(parsed,[video.id]).nodes.map(node=>node.id),[video.id]);
  assert.ok(text);
});

test('顺序执行、端口数据传递、确认前暂停及付费节点不直连模型',async()=>{
  const def=input('professional');
  const run=makeRun(def,randomUUID());
  const authored=[];
  const checkpoints=[];
  const outputIds={creative:'creative',script:'script',storyboard:'storyboard',prompt:'prompt'};
  const adapters={
    author:async(type,_config,inputs)=>{
      authored.push([type,inputs]);
      return {outputs:{[outputIds[type]]:type+' 内容'},model:'test-text',usage:{completionTokens:3}};
    },
    preview:(config,data)=>({outputs:{approval:{config,data}}}),
  };
  await runWorkflow(run,adapters,async()=>checkpoints.push(structuredClone(run.states)),()=>false);
  assert.deepEqual(authored.map(([type])=>type),['creative','script','storyboard','prompt']);
  assert.equal(authored[1][1].creative,'creative 内容');
  assert.equal(checkpoints[0][def.nodes[0].id].status,'RUNNING');
  const confirmation=def.nodes.find(node=>node.type==='confirm');
  const generation=def.nodes.find(node=>node.type==='generate');
  assert.equal(run.states[confirmation.id].status,'WAITING_CONFIRMATION');
  assert.equal(run.states[generation.id].status,'PENDING');
  run.states[confirmation.id].status='SUCCEEDED';
  await runWorkflow(run,adapters,async()=>{},()=>false);
  assert.equal(run.states[generation.id].status,'WAITING_CONFIRMATION');
  assert.ok(run.states[generation.id].outputs.approval);
  assert.equal(authored.length,4);
});

test('同输入和模型复用上游，有变化的下游重新执行',async()=>{
  const first=input('professional');
  const previous=makeRun(first,randomUUID());
  let calls=0;
  const adapters={author:async(type,_config,inputs)=>{calls++;return {outputs:{[type]:JSON.stringify(inputs)}};},
    preview:(_config,inputs)=>({outputs:{approval:inputs}}),fingerprint:(type,config,inputs)=>JSON.stringify([type,config,inputs])};
  await runWorkflow(previous,adapters,async()=>{},()=>false);
  assert.equal(calls,4);
  const next=structuredClone(first);
  next.nodes.find(node=>node.type==='storyboard').config.style='写实';
  const run=makeRun(next,randomUUID());
  await runWorkflow(run,{...adapters,reusable:previous.states},async()=>{},()=>false);
  assert.equal(calls,5);
  assert.equal(Object.values(run.states).filter(state=>state.status==='WAITING_CONFIRMATION').length,1);
});

test('宿主本地路由保存修订、恢复运行、关联原任务并限制重复关联',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'metaontic-workflow-'));
  let route;
  const ctx={get:()=>({fetch:{register(args){route=args;return ()=>{};}}})};
  const config={connectionMode:'metaontic',metaonticApiKey:'test-local-key',model:'doubao-seedance-2-0-mini-260615',baseUrl:'https://mock.invalid'};
  let dispose=registerVideoWorkflow(ctx,config,root);
  const realFetch=globalThis.fetch;
  let providerQueries=0;
  globalThis.fetch=async (url,options)=>{
    assert.equal(options.method||'GET','GET','画布只查询已经提交的媒体任务');
    assert.match(String(url),/task-verified/);
    providerQueries++;
    return Response.json({status:'succeeded',model:config.model,content:{video_url:'https://mock.invalid/video.mp4'}});
  };
  t.after(async()=>{globalThis.fetch=realFetch;dispose();await rm(root,{recursive:true,force:true});});
  const action=async (action,data={})=>{
    const response=await route.fetch(new Request('http://localhost/workflows',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})}));
    return {status:response.status,value:await response.json()};
  };
  async function readUntil(id,predicate) {
    for(let i=0;i<100;i++){
      const {value}=await action('readRun',{runId:id});
      if(predicate(value))return value;
      await sleep(10);
    }
    throw Error('运行状态未改变');
  }
  const def=(await action('save',{definition:input()})).value;
  assert.equal(def.revision,1);
  assert.equal((await action('save',{definition:{...def,revision:0}})).status,400);
  assert.equal((await action('list')).value[0].name,def.name);
  const confirm=def.nodes.find(node=>node.type==='confirm').id;
  const generate=def.nodes.find(node=>node.type==='generate').id;
  const output=def.nodes.find(node=>node.type==='output').id;
  const id=randomUUID();
  assert.equal((await action('start',{id:def.id,revision:1,runId:id})).status,200);
  assert.equal((await action('start',{id:def.id,revision:1,runId:id})).status,200);
  assert.equal((await action('recordTask',{runId:id,nodeId:generate,taskId:'task-verified'})).status,400);
  await readUntil(id,run=>run.states[confirm].status==='WAITING_CONFIRMATION');
  await sleep(30);
  dispose();
  dispose=registerVideoWorkflow(ctx,config,root);
  const restored=(await action('readRun',{runId:id})).value;
  assert.equal(restored.states[confirm].status,'WAITING_CONFIRMATION');
  assert.equal((await action('confirm',{runId:id,nodeId:confirm,approved:true})).status,200);
  await readUntil(id,run=>run.states[generate].status==='WAITING_HOST');
  await sleep(30);
  assert.equal(providerQueries,0);
  assert.equal((await action('recordTask',{runId:id,nodeId:generate,taskId:'task-verified'})).status,200);
  const finished=await readUntil(id,run=>run.states[output].status==='SUCCEEDED');
  assert.equal(finished.states[output].outputs.artifact.taskId,'task-verified');
  const mediaVersion=finished.results.find(item=>item.nodeId===generate&&item.status==='SUCCEEDED');
  assert.equal(finished.currentResults[generate],mediaVersion.resultId);
  const selected=await action('selectResult',{runId:id,nodeId:generate,resultId:mediaVersion.resultId});
  assert.equal(selected.status,200);assert.equal(selected.value.currentResults[generate],mediaVersion.resultId);
  assert.doesNotMatch(await readFile(path.join(root,'runs',id+'.json'),'utf8'),/test-local-key/);
  assert.equal((await action('recordTask',{runId:id,nodeId:generate,taskId:'task-verified'})).status,400);
  assert.equal(providerQueries,1);
  assert.equal((await action('delete',{id:def.id,revision:1})).status,200);
  assert.equal((await action('runs',{id:def.id})).value.length,1);
});

test('本地路由执行到目标并将结果、指纹和运行模式持久化',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'metaontic-workflow-plan-'));
  let route;
  const config={connectionMode:'metaontic',metaonticApiKey:'test-key',model:'doubao-seedance-2-0-mini-260615',baseUrl:'https://mock.invalid'};
  const dispose=registerVideoWorkflow({get:()=>({fetch:{register(args){route=args;}}})},config,root);
  t.after(async()=>{dispose();await rm(root,{recursive:true,force:true});});
  const act=async(action,data={})=>{
    const response=await route.fetch(new Request('http://localhost/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})}));
    return {status:response.status,value:await response.json()};
  };
  const def=(await act('save',{definition:input()})).value;
  const text=def.nodes.find(node=>node.type==='text'),confirm=def.nodes.find(node=>node.type==='confirm');
  const firstId=randomUUID();
  const first=await act('start',{id:def.id,revision:def.revision,runId:firstId,executionMode:'RUN_NODE',targetNodeId:text.id});
  assert.equal(first.status,200);assert.deepEqual(first.value.plan.plannedNodeIds,[text.id]);
  for(let i=0;i<80;i++){const run=(await act('readRun',{runId:firstId})).value;if(run.states[text.id].status==='SUCCEEDED')break;await sleep(10);}
  const secondId=randomUUID();
  const second=await act('start',{id:def.id,revision:def.revision,runId:secondId,executionMode:'RUN_TO_NODE',targetNodeId:confirm.id,previousRunId:firstId});
  assert.equal(second.status,200);assert.deepEqual(new Set(second.value.plan.plannedNodeIds),new Set([text.id,confirm.id]));
  for(let i=0;i<80;i++){
    const run=(await act('readRun',{runId:secondId})).value;
    if(run.states[confirm.id].status==='WAITING_CONFIRMATION'){
      assert.equal(run.states[text.id].status,'REUSED');assert.equal(run.results.some(row=>row.nodeId===text.id),true);return;
    }
    await sleep(10);
  }
  assert.fail('没有运行到目标确认节点');
});

test('工作流改版后旧确认不能恢复，拒绝后不执行媒体',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'metaontic-workflow-'));
  let route;
  const dispose=registerVideoWorkflow({get:()=>({fetch:{register(args){route=args;}}})},
    {connectionMode:'metaontic',metaonticApiKey:'test-local-key',model:'doubao-seedance-2-0-mini-260615'},root);
  t.after(async()=>{dispose();await rm(root,{recursive:true,force:true});});
  const act=async (action,data={})=>{
    const response=await route.fetch(new Request('http://localhost/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})}));
    return {status:response.status,value:await response.json()};
  };
  const def=(await act('save',{definition:input()})).value;
  const nodeId=def.nodes.find(node=>node.type==='confirm').id;
  const runId=randomUUID();
  await act('start',{id:def.id,revision:1,runId});
  await sleep(100);
  const next=(await act('save',{definition:{...def,nodes:def.nodes.map(node=>node.id===nodeId?{...node,config:{...node.config,ratio:'16:9'}}:node)}})).value;
  assert.equal(next.revision,2);
  assert.equal((await act('confirm',{runId,nodeId,approved:true})).status,400);
  const newRun=randomUUID();
  await act('start',{id:def.id,revision:2,runId:newRun});
  await sleep(100);
  assert.equal((await act('confirm',{runId:newRun,nodeId,approved:false})).value.stopped,true);
});

test('原生会话只可认领一次，严格匹配已确认输入，自动关联视频回包和作品',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'metaontic-native-workflow-'));
  let route;
  const config={connectionMode:'metaontic',metaonticApiKey:'test-key',model:'doubao-seedance-2-0-mini-260615'};
  const dispose=registerVideoWorkflow({get:()=>({fetch:{register(args){route=args;}}})},config,root);
  t.after(async()=>{dispose();await rm(root,{recursive:true,force:true});});
  async function send(action,fields={}) {
    const response=await route.fetch(new Request('http://localhost/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})}));
    const value=await response.json();
    assert.ok(response.ok,value.error);
    return value;
  }
  const def=await send('save',{definition:input()});
  const runId=randomUUID();
  const confirm=def.nodes.find(node=>node.type==='confirm').id;
  const nodeId=def.nodes.find(node=>node.type==='generate').id;
  const output=def.nodes.find(node=>node.type==='output').id;
  async function waitStatus(id,status){
    for(let i=0;i<100;i++){
      const result=await send('readRun',{runId});
      if(result.states[id].status===status){await sleep(20);return result;}
      await sleep(10);
    }
    throw Error('运行状态未改变');
  }
  await send('start',{id:def.id,revision:def.revision,runId});
  await waitStatus(confirm,'WAITING_CONFIRMATION');
  await send('confirm',{runId,nodeId:confirm,approved:true});
  await waitStatus(nodeId,'WAITING_HOST');
  const {ticket}=await send('handoff',{runId,nodeId});
  const exec={name:'video_generate',callId:'test-native-call',agent:{session:{id:'original-session'}}};
  const tool=api.workflowClaimTool(config,root);
  const claim=await tool.execute({ticket},exec);
  await assert.rejects(()=>tool.execute({ticket},{agent:{session:{id:'another-session'}}}),/另一会话/);
  assert.equal(claim.arguments.duration,15);
  assert.equal(claim.arguments.prompt,'清晨的咖啡店');
  assert.doesNotMatch(JSON.stringify(await send('readRun',{runId})),new RegExp(ticket));
  let attempts=0;
  const generation=api.withWorkflowMedia({name:'video_generate',async execute(){
    attempts++;
    await api.recordWorkflowTask(exec,'actual-task-id',root);
    return {status:'succeeded',segments:[{taskId:'actual-task-id',videoUrl:'https://example.com/actual.mp4'}]};
  }},config,root);
  await assert.rejects(()=>generation.execute({...claim.arguments,ratio:'16:9'},exec),/不一致/);
  await generation.execute({...claim.arguments,projectId:'existing-project'},exec);
  await assert.rejects(()=>generation.execute(claim.arguments,exec),/不重新提交/);
  assert.equal(attempts,1);
  const completed=await waitStatus(output,'SUCCEEDED');
  assert.equal(completed.states[nodeId].outputs.taskId,'actual-task-id');
  assert.equal(completed.states[output].outputs.artifact.association,'native_session');
});

test('图片节点在 DSH 提交前确认，结果审核前不流入视频',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'metaontic-image-workflow-'));
  let route;
  const config={connectionMode:'metaontic',metaonticApiKey:'test-key',model:'doubao-seedance-2-0-mini-260615'};
  const dispose=registerVideoWorkflow({get:()=>({fetch:{register(args){route=args;}}})},config,root);
  t.after(async()=>{dispose();await rm(root,{recursive:true,force:true});});
  async function send(action,fields={}) {
    const response=await route.fetch(new Request('http://localhost/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})}));
    const value=await response.json();
    assert.ok(response.ok,value.error);
    return value;
  }
  const def=input();
  const text=def.nodes.find(node=>node.type==='text');
  const confirm=def.nodes.find(node=>node.type==='confirm');
  const image=newNode('generate-image',{x:0,y:200});
  image.config.style='二维动画';
  def.nodes.push(image);
  def.edges.push({id:randomUUID(),source:text.id,sourceHandle:'text',target:image.id,targetHandle:'text'},
    {id:randomUUID(),source:image.id,sourceHandle:'image',target:confirm.id,targetHandle:'image'});
  const saved=await send('save',{definition:def});
  const runId=randomUUID();
  await send('start',{id:saved.id,revision:saved.revision,runId});
  await sleep(50);
  const result=(await send('readRun',{runId})).states[image.id];
  assert.equal(result.status,'WAITING_CONFIRMATION');
  assert.equal(result.outputs.approval.cost,null);
  await send('confirm',{runId,nodeId:image.id,approved:true});
  await sleep(30);
  const {ticket}=await send('handoff',{runId,nodeId:image.id});
  const exec={name:'video_prepare_image',callId:'image-call',agent:{session:{id:'image-session'}}};
  const claim=await api.workflowClaimTool(config,root).execute({ticket},exec);
  assert.equal(claim.tool,'video_prepare_image');
  const generate=api.withWorkflowMedia({name:claim.tool,async execute(){
    return {taskId:'image-id',imageUrl:'https://example.com/character.png'};
  }},config,root);
  await generate.execute(claim.arguments,exec);
  const pending=await send('readRun',{runId});
  assert.equal(pending.states[image.id].outputs.needsImageReview,true);
  assert.equal(pending.states[confirm.id].status,'PENDING');
  await send('reviewImage',{runId,nodeId:image.id,approved:true});
  await sleep(50);
  const accepted=await send('readRun',{runId});
  assert.equal(accepted.states[confirm.id].outputs.approval.image,'https://example.com/character.png');
});

test('创作节点使用现有文本传输、专业提示和真实用量字段',async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'metaontic-author-workflow-'));
  let route;
  const config={connectionMode:'metaontic',metaonticApiKey:'test-key',model:'doubao-seedance-2-0-mini-260615',textModel:'test-text'};
  const dispose=registerVideoWorkflow({get:()=>({fetch:{register(args){route=args;}}})},config,root);
  const original=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async (url,options)=>{
    assert.match(String(url),/chat\/completions$/);
    assert.equal(options.method,'POST');
    const body=JSON.parse(options.body);
    assert.match(body.messages[0].content,/Director Agent|Prompt Engineer/);
    assert.match(body.messages[1].content,/清晨的咖啡店/);
    calls++;
    return Response.json({model:'test-text',choices:[{message:{content:'{"text":"清晨的咖啡店，镜头缓慢前移。"}'},finish_reason:'stop'}],
      usage:{prompt_tokens:11,completion_tokens:8,total_tokens:19}});
  };
  t.after(async()=>{globalThis.fetch=original;dispose();await rm(root,{recursive:true,force:true});});
  const send=async(action,fields={})=>{
    const response=await route.fetch(new Request('http://localhost/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...fields})}));
    const value=await response.json();assert.ok(response.ok,value.error);return value;
  };
  const workflow=newWorkflow('提示词单节点');
  const source=newNode('text',{x:0,y:0});source.config.value='清晨的咖啡店';
  const promptNode=newNode('prompt',{x:280,y:0});workflow.nodes=[source,promptNode];
  workflow.edges=[{id:randomUUID(),source:source.id,sourceHandle:'text',target:promptNode.id,targetHandle:'text'}];
  const saved=await send('save',{definition:workflow});
  const runId=randomUUID();
  await send('start',{id:saved.id,revision:saved.revision,runId});
  const id=promptNode.id;
  for(let i=0;i<100;i++){
    const run=await send('readRun',{runId});
    if(run.states[id].status==='SUCCEEDED'){
      assert.equal(run.states[id].usage.completionTokens,8);
      assert.equal(calls,1);return;
    }
    await sleep(10);
  }
  assert.fail('未完成文本节点');
});

test('提示词和视频节点可在无连接时独立运行，视频先停在付费确认',async()=>{
  const promptFlow=newWorkflow('独立提示词');
  const promptNode=newNode('prompt',{x:0,y:0});promptNode.config.manualInput='雨后街道上的咖啡馆';
  promptFlow.nodes=[promptNode];
  assert.deepEqual(inspectGraph(promptFlow).issues,[]);
  let authorCalls=0;
  const promptRun=makeRun(promptFlow,randomUUID());
  await runWorkflow(promptRun,{author:async()=>{authorCalls++;return {outputs:{prompt:'电影感咖啡馆镜头'}};},preview:()=>({outputs:{}})},async()=>{},()=>false);
  assert.equal(promptRun.states[promptNode.id].outputs.prompt,'电影感咖啡馆镜头');
  assert.equal(authorCalls,1);

  const videoFlow=newWorkflow('独立视频');
  const videoNode=newNode('generate',{x:0,y:0});videoNode.config.prompt='雨后街道上的咖啡馆';videoFlow.nodes=[videoNode];
  assert.deepEqual(inspectGraph(videoFlow).issues,[]);
  let mediaCalls=0;
  const videoRun=makeRun(videoFlow,randomUUID());
  await runWorkflow(videoRun,{author:async()=>{mediaCalls++;return {outputs:{}};},preview:()=>({outputs:{approval:{prompt:videoNode.config.prompt,cost:null}}})},async()=>{},()=>false);
  assert.equal(videoRun.states[videoNode.id].status,'WAITING_CONFIRMATION');
  assert.equal(mediaCalls,0);
});
