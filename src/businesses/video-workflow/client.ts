import { WORKFLOW_PATH, NODE_REGISTRY, inspectGraph, parseDefinition, portableDefinition, safeMediaUrl, type WorkflowDefinition, type WorkflowNode, type WorkflowEdge } from './definition.js';
import { newNode, newWorkflow, WORKFLOW_TEMPLATES } from './templates.js';
import { nodeInputs, type WorkflowRun } from './executor.js';

const style = `
.mov-flow{min-width:0;display:grid;gap:12px;padding:16px;color:var(--home-text);font-size:13px}
.mov-flow :is(h2,h3,p){margin:0}.mov-flow input:not([type=checkbox]),.mov-flow textarea,.mov-flow select{max-width:100%;min-width:0}
.mov-flow textarea{width:100%;padding:8px;resize:vertical}.mov-flow-bar,.mov-flow-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mov-flow-bar{padding-bottom:8px;border-bottom:1px solid var(--home-border)}.mov-flow-bar .mov-ws-input{width:min(190px,100%)}
.mov-flow button[aria-pressed=true]{border-color:var(--home-brand);background:var(--home-brand-soft);color:var(--home-brand-text)}
.mov-flow-list{display:grid;gap:8px}.mov-flow-list article{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:12px;border:1px solid var(--home-border);border-radius:8px;background:var(--home-surface)}
.mov-flow-list article strong{overflow-wrap:anywhere}.mov-flow-editor{display:grid;grid-template-columns:auto minmax(0,1fr) auto;min-height:440px;border:1px solid var(--home-border);border-radius:10px;overflow:hidden}
.mov-flow-editor[data-library=false]{grid-template-columns:minmax(0,1fr) auto}.mov-flow-editor[data-properties=false]{grid-template-columns:auto minmax(0,1fr)}.mov-flow-editor[data-library=false][data-properties=false]{grid-template-columns:minmax(0,1fr)}
.mov-flow-side{box-sizing:border-box;width:clamp(130px,17cqi,206px);min-width:0;padding:10px;display:grid;align-content:start;gap:8px;border-inline-end:1px solid var(--home-border);background:var(--home-surface)}
.mov-flow-properties{border-inline:1px solid var(--home-border);border-inline-end:0}
.mov-flow-side label,.mov-flow-side details{display:grid;gap:4px}.mov-flow-side .mov-ws-input{width:100%}.mov-flow-side input[type=number]{width:100%}
.mov-flow-library{height:360px;overflow:auto;display:grid;align-content:start;gap:5px}.mov-flow-library button{justify-content:flex-start;text-align:left}
.mov-flow-board{position:relative;min-height:440px;overflow:hidden;touch-action:none;background-color:var(--home-canvas);background-image:radial-gradient(var(--home-border-strong) 1px,transparent 1px);background-size:18px 18px}
.mov-flow-plane{position:absolute;inset:0;transform-origin:0 0}.mov-flow-wires{position:absolute;overflow:visible;pointer-events:none}
.mov-flow-wires path{fill:none;stroke:var(--home-muted);stroke-width:1.5;pointer-events:stroke;cursor:pointer}
.mov-flow-wires path:focus-visible{stroke:var(--home-brand);stroke-width:3}
.mov-flow-node{position:absolute;width:186px;min-height:76px;display:grid;gap:6px;padding:8px;background:var(--home-surface);border:1px solid var(--home-border-strong);border-radius:8px;box-shadow:var(--home-shadow);user-select:none}
.mov-flow-node[aria-selected=true]{border-color:var(--home-brand);outline:1px solid var(--home-brand)}
.mov-flow-node-title{display:flex;width:100%;gap:6px;align-items:center;cursor:grab;border:0;padding:0;color:inherit;background:none;text-align:left;touch-action:none}
.mov-flow-node-title strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mov-flow-node small{color:var(--home-muted);font-size:11px}
.mov-flow-ports{display:flex;justify-content:space-between;gap:3px}.mov-flow-ports>div{display:grid;gap:4px}
.mov-flow-port{border:0;padding:1px 0;background:none;color:var(--home-secondary);font-size:10px;text-align:start;cursor:crosshair}
.mov-flow-port:before{content:'';display:inline-block;width:7px;height:7px;margin-inline-end:3px;border:1px solid var(--home-brand);border-radius:50%}
.mov-flow-port[aria-pressed=true]:before{background:var(--home-brand)}
.mov-flow-status{display:flex;gap:8px;align-items:center;flex-wrap:wrap;color:var(--home-secondary)}
.mov-flow-log{padding:10px;border:1px solid var(--home-border);border-radius:8px;background:var(--home-surface);max-height:340px;overflow:auto}
.mov-flow-log ul{margin:4px 0;padding-inline-start:18px}.mov-flow pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;max-height:200px;overflow:auto}
.mov-flow-zoom{position:absolute;bottom:8px;left:8px;display:flex;gap:4px}.mov-flow-minimap{position:absolute;right:8px;bottom:8px;border:1px solid var(--home-border);border-radius:6px;background:var(--home-surface)}
.mov-flow-error{color:var(--wb-error);overflow-wrap:anywhere}
@container mov-panel-width (max-width:720px){.mov-flow-side{width:128px}.mov-flow-editor{grid-template-columns:auto minmax(0,1fr)}.mov-flow-editor[data-library=false]{grid-template-columns:minmax(0,1fr)}.mov-flow-properties{grid-column:1/-1;width:auto;border-top:1px solid var(--home-border);border-inline:0}}
`;

const statusNames = {IDLE:'未运行',PENDING:'等待上游',RUNNING:'运行中',WAITING_CONFIRMATION:'等待确认',WAITING_HOST:'等待 DSH 任务',SUCCEEDED:'已完成',REUSED:'复用结果',FAILED:'失败',SKIPPED:'本次跳过',CANCELLED:'已停止',STALE:'已失效'};
const uid = () => crypto.randomUUID();
async function request(action: string, data: Record<string, unknown> = {}, signal?: AbortSignal) {
  const response = await fetch(WORKFLOW_PATH,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data}),signal});
  const result = await response.json().catch(()=>null);
  if(!response.ok)throw Error(result?.error||'工作流服务不可用。');
  return result;
}
function exportDefinition(definition: WorkflowDefinition) {
  const blob=new Blob([JSON.stringify(portableDefinition(definition),null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement('a');
  anchor.href=url;anchor.download=definition.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+'.json';
  anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const primaryText=(type:string,outputs:any)=>outputs?.[type==='creative'?'creative':type==='script'?'script':type==='storyboard'?'storyboard':type==='prompt'?'prompt':type==='text'?'text':'artifact'];
function textDiff(before:string,after:string){
  const a=before.split('\n'),b=after.split('\n');let start=0,endA=a.length-1,endB=b.length-1;
  while(start<=endA&&start<=endB&&a[start]===b[start])start++;
  while(endA>=start&&endB>=start&&a[endA]===b[endB]){endA--;endB--;}
  return [...a.slice(0,start).map(text=>({kind:'same',text})),...a.slice(start,endA+1).map(text=>({kind:'removed',text})),
    ...b.slice(start,endB+1).map(text=>({kind:'added',text})),...a.slice(endA+1).map(text=>({kind:'same',text}))];
}
const clone = (workflow: WorkflowDefinition): WorkflowDefinition => {
  const now=new Date().toISOString();
  return {...workflow,id:uid(),name:(workflow.name.slice(0,112)+'（副本）'),revision:0,createdAt:now,updatedAt:now};
};
export function createWorkflowView(React: any, h: any, icon: (name: string) => any) {
  const button = (label: string, onClick: () => void, opts: Record<string,unknown>={}) =>
    h('button',{type:'button',className:'mov-wb-button',onClick,...opts},label);
  function AssetChooser({workspace,kind,onChange,hasAsset}:any) {
    const [assets,setAssets]=React.useState([]);
    const [error,setError]=React.useState('');
    const [busy,setBusy]=React.useState(false);
    const [cursor,setCursor]=React.useState('');
    const [selected,setSelected]=React.useState(null);
    const source=React.useRef(null);
    const list=async (next:string,signal?:AbortSignal)=>{
      const res=await fetch(`/metaontic-video/assets?project=${encodeURIComponent(workspace)}&cursor=${encodeURIComponent(next)}`,{signal});
      if(!res.ok)throw Error('素材库不可用。');
      const page=await res.json();
      if(signal?.aborted)return;
      setAssets(old=>[...(next?old:[]),...(page.assets||[]).filter(item=>item.kind===kind)]);
      setCursor(page.nextCursor||'');
    };
    React.useEffect(()=>{
      if(!workspace)return;
      const abort=new AbortController();source.current=abort;
      void list('',abort.signal).catch(()=>{if(!abort.signal.aborted)setError('素材库不可用。');});
      return ()=>abort.abort();
    },[workspace,kind]);
    const choose=async (item:any)=>{
      const reference=await request('asset',{workspace,assetId:item.id},source.current?.signal);
      if(reference.kind!==kind)throw Error('素材类型不匹配。');
      setSelected(item);onChange(reference.id);
    };
    const action=async (operation:()=>Promise<void>)=>{
      setBusy(true);setError('');
      try{await operation();}catch(failure){setError(failure.message);}finally{setBusy(false);}
    };
    if(!workspace)return hasAsset?h('p',null,'已保存工作区素材引用。'):null;
    return h('div',null,[
      h('label',null,['工作区素材',h('select',{className:'mov-ws-select',value:selected?.id||'',disabled:busy,onChange:event=>{
        const item=assets.find(row=>row.id===event.target.value);
        if(item)void action(()=>choose(item));else {setSelected(null);onChange('');}
      }},[h('option',{value:''},hasAsset&&!selected?'已保存素材（可另选）':'选择已有素材'),...assets.map(item=>h('option',{key:item.id,value:item.id},item.name))])]),
      cursor?button('加载更多素材',()=>action(()=>list(cursor,source.current?.signal)),{disabled:busy}):null,
      h('label',null,['上传本地素材',h('input',{type:'file',disabled:busy,accept:kind==='image'?'.png,.jpg,.jpeg,.gif,.webp':'.mp4,.mov,.webm',onChange:event=>{
        const file=event.target.files?.[0];event.target.value='';
        if(!file)return;
        void action(async()=>{
          const response=await fetch(`/metaontic-video/assets?project=${encodeURIComponent(workspace)}&name=${encodeURIComponent(file.name)}`,{
            method:'POST',headers:{'content-type':'application/octet-stream'},body:file,signal:source.current?.signal,
          });
          const result=await response.json();
          if(!response.ok)throw Error('素材上传失败。');
          await list('',source.current?.signal);await choose(result.asset);
        });
      }})]),
      kind==='image'&&selected?.localPath?h('img',{src:`/api/file?path=${encodeURIComponent(selected.localPath)}`,alt:'工作区参考图片',style:{maxWidth:'100%'}}):null,
      error?h('p',{role:'alert',className:'mov-flow-error'},error):null,
    ]);
  }
  const NodeCard=React.memo(({node,definition,selected,status,elapsed,position,activePort,handlers}:any)=>h('article',{
    className:'mov-flow-node',role:'group','aria-label':node.name,'aria-selected':selected,style:{left:position.x,top:position.y},
    onPointerDown:event=>event.stopPropagation(),
  },[
    h('button',{type:'button',className:'mov-flow-node-title',onPointerDown:event=>handlers.current.startPointer(event,node),onClick:event=>{if(!event.detail)handlers.current.select(node.id);}},
      [icon(definition.icon),h('strong',null,node.name)]),
    h('small',null,`${status}${elapsed!==undefined?` · ${elapsed} ms`:''}`),
    h('div',{className:'mov-flow-ports'},[
      h('div',null,definition.inputPorts.map((input:any)=>h('button',{key:input.id,type:'button',className:'mov-flow-port',title:input.dataType,onClick:()=>handlers.current.connect(node.id,input.id)},input.name))),
      h('div',null,definition.outputPorts.map((output:any)=>h('button',{key:output.id,type:'button',className:'mov-flow-port',title:output.dataType,
        'aria-pressed':activePort===output.id,onClick:()=>handlers.current.setPort({node:node.id,id:output.id})},output.name))),
    ]),
  ]));
  return function WorkflowView({ startSession, workspace }: {startSession?: (prompt:string)=>void;workspace?:string}) {
    const [list,setList]=React.useState([] as WorkflowDefinition[]);
    const [loaded,setLoaded]=React.useState(false);
    const [doc,setDoc]=React.useState(null as WorkflowDefinition|null);
    const [saved,setSaved]=React.useState(null as WorkflowDefinition|null);
    const [past,setPast]=React.useState([] as WorkflowDefinition[]);
    const [future,setFuture]=React.useState([] as WorkflowDefinition[]);
    const [selected,setSelected]=React.useState([] as string[]);
    const [search,setSearch]=React.useState('');
    const [port,setPort]=React.useState(null as {node:string;id:string}|null);
    const [issue,setIssue]=React.useState('');
    const [notice,setNotice]=React.useState('');
    const [busy,setBusy]=React.useState(false);
    const [library,setLibrary]=React.useState(true);
    const [properties,setProperties]=React.useState(true);
    const [logs,setLogs]=React.useState(true);
    const [run,setRun]=React.useState(null as WorkflowRun|null);
    const [runs,setRuns]=React.useState([] as any[]);
    const [capabilities,setCapabilities]=React.useState(null);
    const [taskId,setTaskId]=React.useState('');
    const [inspectorTab,setInspectorTab]=React.useState('配置');
    const [compareId,setCompareId]=React.useState('');
    const [snapshotOnly,setSnapshotOnly]=React.useState(false);
    const [dragPositions,setDragPositions]=React.useState(null as Record<string,WorkflowNode['position']>|null);
    const [box,setBox]=React.useState(null as {x:number;y:number;right:number;bottom:number}|null);
    const picker=React.useRef(null);
    const board=React.useRef(null);
    const gesture=React.useRef(null);
    const nodeHandlers=React.useRef({});
    const isBusy=React.useRef(false);
    const lastStart=React.useRef(null);
    const refresh=()=>request('list').then(setList).finally(()=>setLoaded(true));
    const history=(id:string)=>request('runs',{id}).then(setRuns);
    const command=async (operation:()=>Promise<any>)=>{
      if(isBusy.current)return;
      isBusy.current=true;setBusy(true);setIssue('');setNotice('');
      try {await operation();} catch(error){setIssue(error.message);}
      finally{isBusy.current=false;setBusy(false);}
    };
    React.useEffect(()=>{void refresh().catch(error=>setIssue(error.message));void request('capabilities').then(setCapabilities).catch(()=>{});},[]);
    const runId=run?.id;
    const inProgress=Boolean(run&&Object.values(run.states).some((row:any)=>['PENDING','RUNNING','WAITING_HOST','WAITING_CONFIRMATION'].includes(row.status)));
    React.useEffect(()=>{
      if(!runId||!inProgress)return;
      const abort=new AbortController();
      let timer;
      const poll=async()=>{
        try {const next=await request('readRun',{runId},abort.signal);if(!abort.signal.aborted)setRun(next);}
        catch {if(!abort.signal.aborted)setNotice('暂时无法读取运行状态。');}
        if(!abort.signal.aborted)timer=setTimeout(poll,1500);
      };
      timer=setTimeout(poll,500);
      return ()=>{abort.abort();clearTimeout(timer);};
    },[runId,inProgress]);
    const open=async (value:WorkflowDefinition)=>{
      setDoc(value);setSaved(value);setSelected([]);setPort(null);setPast([]);setFuture([]);setRun(null);setRuns([]);setTaskId('');setSnapshotOnly(false);lastStart.current=null;
      const rows=await request('runs',{id:value.id});setRuns(rows);
      if(rows.length)setRun(await request('readRun',{runId:rows[0].id}));
    };
    const save=async ()=>{
      if(doc===saved)return doc;
      const value=await request('save',{definition:doc});
      setSaved(value);setDoc(value);setNotice('已保存');
      await refresh();
      return value;
    };
    const change=(next:WorkflowDefinition)=>{
      if(!doc||busy)return;
      setPast((items:WorkflowDefinition[])=>[...items.slice(-49),doc]);setFuture([]);setDoc(next);setIssue('');setNotice('');
    };
    const replace=(id:string, update:Partial<WorkflowNode>)=>change({...doc,nodes:doc.nodes.map(node=>node.id===id?{...node,...update}:node)});
    const undo=(redo:boolean)=>{
      const stack=redo?future:past;
      if(!stack.length)return;
      const previous=stack.at(-1);
      (redo?setFuture:setPast)(stack.slice(0,-1));
      (redo?setPast:setFuture)((items:WorkflowDefinition[])=>[...items,doc]);
      setDoc({...previous,revision:doc.revision});setSelected([]);setPort(null);
    };
    const add=(type:string,position?:{x:number;y:number})=>{
      if(doc.nodes.length>=100){setIssue('最多可添加 100 个节点。');return;}
      const node=newNode(type,position||{x:40+(doc.nodes.length%4)*220,y:55+Math.floor(doc.nodes.length/4)*155});
      change({...doc,nodes:[...doc.nodes,node]});setSelected([node.id]);
    };
    const connect=(target:string, targetHandle:string)=>{
      if(!port){setIssue('请先选择一个输出端口。');return;}
      const edge:WorkflowEdge={id:uid(),source:port.node,sourceHandle:port.id,target,targetHandle};
      const next={...doc,edges:[...doc.edges,edge]};
      try {parseDefinition(next);change(next);setPort(null);} catch(error){setIssue(error.message);}
    };
    const remove=()=>{
      const ids=new Set(selected);
      change({...doc,nodes:doc.nodes.filter(node=>!ids.has(node.id)),edges:doc.edges.filter(edge=>!ids.has(edge.source)&&!ids.has(edge.target))});
      setSelected([]);setPort(null);
    };
    const copySelected=()=>{
      if(doc.nodes.length+selected.length>100){setIssue('最多可添加 100 个节点。');return;}
      const copies=new Map<string,WorkflowNode>(doc.nodes.filter(node=>selected.includes(node.id)).map(node=>[node.id,
        {...node,id:uid(),position:{x:node.position.x+35,y:node.position.y+35}}]));
      const edges=doc.edges.filter(edge=>copies.has(edge.source)&&copies.has(edge.target)).map(edge=>
        ({...edge,id:uid(),source:copies.get(edge.source).id,target:copies.get(edge.target).id}));
      if(doc.edges.length+edges.length>200){setIssue('最多可保存 200 条连接。');return;}
      change({...doc,nodes:[...doc.nodes,...copies.values()],edges:[...doc.edges,...edges]});setSelected([...copies.values()].map(node=>node.id));
    };
    const create=(name:string,id?:string)=>command(async()=>{const value=await request('save',{definition:newWorkflow(name,id)});await refresh();await open(value);});
    const importFile=event=>{
      const file=event.target.files?.[0];event.target.value='';
      if(file)void command(async()=>{
        if(file.size>512*1024)throw Error('JSON 文件过大。');
        const incoming=portableDefinition(parseDefinition(JSON.parse(await file.text())));
        const value=await request('save',{definition:{...clone(incoming),name:incoming.name}});await refresh();await open(value);
      });
    };
    const importControl=h('input',{hidden:true,type:'file',accept:'.json,application/json',ref:picker,onChange:importFile});
    const errors=issue?h('p',{className:'mov-flow-error',role:'alert'},issue):null;
    if(!doc)return h('section',{className:'mov-flow'},[
      h('style',null,style),importControl,h('h2',null,'流程画布'),
      h('div',{className:'mov-flow-actions'},[button('新建工作流',()=>create('未命名工作流'),{disabled:busy}),button('导入 JSON',()=>picker.current?.click(),{disabled:busy})]),
      h('h3',null,'从模板创建'),h('div',{className:'mov-flow-actions'},WORKFLOW_TEMPLATES.map(item=>button(item.name,()=>create(item.name,item.id),{key:item.id,disabled:busy}))),
      errors,
      h('div',{className:'mov-flow-list'},loaded&&list.length===0?h('p',null,'还没有工作流。'):list.map((item:WorkflowDefinition)=>
        h('article',{key:item.id},[h('strong',null,item.name),h('div',{className:'mov-flow-actions'},[
          button('打开',()=>command(()=>open(item)),{disabled:busy}),
          button('复制',()=>command(async()=>{await request('save',{definition:clone(item)});await refresh();}),{disabled:busy}),
          button('导出',()=>exportDefinition(item)),
          button('删除',()=>{if(window.confirm(`删除「${item.name}」？历史运行将保留。`))void command(async()=>{await request('delete',{id:item.id,revision:item.revision});await refresh();});},{disabled:busy}),
        ])])),
      ),
    ]);

    if(snapshotOnly&&run)return h('section',{className:'mov-flow'},[
      h('style',null,style),h('h2',null,`${run.workflow.name} · 历史运行快照`),
      h('p',null,`工作流修订 ${run.workflowRevision} · ${run.plan?.executionMode||'RUN_ALL'} · ${new Date(run.createdAt).toLocaleString()} · ${run.stopped?'已停止':'只读记录'}`),
      button('返回当前工作流',()=>setSnapshotOnly(false)),
      h('div',{className:'mov-flow-list'},run.workflow.nodes.map(node=>{
        const state=run.states[node.id];const definition=NODE_REGISTRY.get(node.type);const artifact=state.outputs?.artifact;
        return h('article',{key:node.id},[
          h('strong',null,`${definition?.name||node.type} · ${node.name} · ${statusNames[state.status]||state.status}`),
          h('p',null,`耗时：${state.elapsedTime??'未知'} ms · 模型：${state.model||'无调用记录'} · Token：${state.usage?JSON.stringify(state.usage):'未知'} · 费用：${state.actualCost===undefined||state.actualCost===null?'未知':`¥${state.actualCost}`}`),
          state.error?h('p',{className:'mov-flow-error'},state.error):null,
          state.outputs?.text||state.outputs?.creative||state.outputs?.script||state.outputs?.storyboard||state.outputs?.prompt?h('pre',null,state.outputs.text||state.outputs.creative||state.outputs.script||state.outputs.storyboard||state.outputs.prompt):null,
          artifact?.url||artifact?.path?h('video',{src:artifact.path?`/api/file?path=${encodeURIComponent(artifact.path)}`:artifact.url,controls:true,preload:'none',style:{width:'min(100%,560px)'}}):null,
          h('details',null,[h('summary',null,'输入与结构化输出'),h('pre',null,JSON.stringify({输入:state.inputReferences,输出:state.outputs},(key,value)=>key==='connection'?undefined:value,2))]),
        ]);
      })),
    ]);

    const view=doc.viewport;
    const point=(x:number,y:number)=>{const rect=board.current.getBoundingClientRect();return {x:(x-rect.left-view.x)/view.zoom,y:(y-rect.top-view.y)/view.zoom};};
    const fit=()=>{
      if(!doc.nodes.length)return;
      const xs=doc.nodes.map(node=>node.position.x),ys=doc.nodes.map(node=>node.position.y);
      const zoom=Math.min(1,Math.max(.2,(board.current.clientWidth-45)/(Math.max(...xs)-Math.min(...xs)+186)),
        Math.max(.2,(board.current.clientHeight-45)/(Math.max(...ys)-Math.min(...ys)+130)));
      change({...doc,viewport:{zoom,x:22-Math.min(...xs)*zoom,y:22-Math.min(...ys)*zoom}});
    };
    const zoom=(step:number)=>change({...doc,viewport:{...view,zoom:Math.min(3,Math.max(.2,view.zoom+step))}});
    const startPointer=(event,node?:WorkflowNode)=>{
      if(busy||event.button!==0)return;
      event.stopPropagation();
      if(node){
        const ids=event.shiftKey?selected.includes(node.id)?selected.filter(id=>id!==node.id):[...selected,node.id]:selected.includes(node.id)?selected:[node.id];
        setSelected(ids);setTaskId('');
        gesture.current={kind:'move',x:event.clientX,y:event.clientY,positions:Object.fromEntries(doc.nodes.filter(item=>ids.includes(item.id)).map(item=>[item.id,item.position]))};
      }else if(event.shiftKey){
        const start=point(event.clientX,event.clientY);
        gesture.current={kind:'box',start};
        setBox({...start,right:start.x,bottom:start.y});
      }else{
        setSelected([]);gesture.current={kind:'pan',x:event.clientX,y:event.clientY};
      }
      board.current.setPointerCapture(event.pointerId);
    };
    const movePointer=event=>{
      const drag=gesture.current;
      if(!drag)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(drag.kind==='move')setDragPositions(Object.fromEntries(Object.entries(drag.positions).map(([id,p]:[string,any])=>[id,{x:p.x+dx/view.zoom,y:p.y+dy/view.zoom}])));
      if(drag.kind==='pan')board.current.querySelector('.mov-flow-plane').style.transform=`translate(${view.x+dx}px,${view.y+dy}px) scale(${view.zoom})`;
      if(drag.kind==='box'){const end=point(event.clientX,event.clientY);setBox({...drag.start,right:end.x,bottom:end.y});}
    };
    const endPointer=event=>{
      const drag=gesture.current;gesture.current=null;
      if(!drag)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(event.type==='pointercancel'){
        board.current.querySelector('.mov-flow-plane').style.transform=`translate(${view.x}px,${view.y}px) scale(${view.zoom})`;
      }else if(drag.kind==='move'&&(dx||dy))change({...doc,nodes:doc.nodes.map(node=>Object.hasOwn(drag.positions,node.id)?
        {...node,position:{x:node.position.x+dx/view.zoom,y:node.position.y+dy/view.zoom}}:node)});
      else if(drag.kind==='pan'&&(dx||dy))change({...doc,viewport:{...view,x:view.x+dx,y:view.y+dy}});
      else if(drag.kind==='box'){
        const end=point(event.clientX,event.clientY);
        setSelected(doc.nodes.filter(node=>node.position.x+186>=Math.min(drag.start.x,end.x)&&node.position.x<=Math.max(drag.start.x,end.x)&&
          node.position.y+80>=Math.min(drag.start.y,end.y)&&node.position.y<=Math.max(drag.start.y,end.y)).map(node=>node.id));
      }
      setDragPositions(null);setBox(null);
    };
    nodeHandlers.current={startPointer,connect,setPort,select:setSelected};
    const layout=()=>{
      const columns=new Map();
      for(const id of inspectGraph(doc,false).order){
        const upstream=doc.edges.filter(edge=>edge.target===id).map(edge=>(columns.get(edge.source)||0)+1);
        columns.set(id,Math.max(0,...upstream));
      }
      const rows=new Map();
      change({...doc,nodes:doc.nodes.map(node=>{
        const col=columns.get(node.id)||0;const row=rows.get(col)||0;rows.set(col,row+1);
        return {...node,position:{x:40+col*235,y:50+row*155}};
      })});
    };
    const startMode=(executionMode='RUN_ALL',targetNodeId?:string,reuseExisting=true)=>command(async()=>{
      const next=await save();
      const validation=inspectGraph(next);
      if(validation.issues.length){if(validation.issues[0].nodeId)setSelected([validation.issues[0].nodeId]);throw Error(validation.issues[0].message);}
      const id=uid();
      setRun(await request('start',{id:doc.id,revision:next.revision,runId:id,previousRunId:run?.id,executionMode,targetNodeId,reuseExisting}));
      lastStart.current=null;await history(doc.id);
    });
    const start=()=>startMode('RUN_ALL');
    const updateRun=(action:string,data:Record<string,unknown>)=>command(async()=>{
      setRun(await request(action,{runId,...data}));
      await history(doc.id);
    });
    const current=doc.nodes.find(node=>node.id===selected[0]);
    const definition=current&&NODE_REGISTRY.get(current.type);
    const result=current&&run?.states[current.id];
    const affected=new Set<string>();
    if(run){
      const old=new Map<string,WorkflowNode>(run.workflow.nodes.map(node=>[node.id,node]));
      for(const item of doc.nodes){
        const previous=old.get(item.id);
        const inbound=(graph:WorkflowDefinition)=>graph.edges.filter(edge=>edge.target===item.id).map(edge=>[edge.source,edge.sourceHandle,edge.targetHandle]).sort();
        if(!previous||previous.type!==item.type||JSON.stringify(previous.config)!==JSON.stringify(item.config)||
           JSON.stringify(inbound(doc))!==JSON.stringify(inbound(run.workflow)))affected.add(item.id);
      }
      for(const child of inspectGraph(doc,false).order)if(doc.edges.some(edge=>edge.target===child&&affected.has(edge.source)))affected.add(child);
    }
    const statusFor=(id:string)=>{const state=run?.states[id]?.status||'IDLE';return affected.has(id)&&state!=='IDLE'?'STALE':state;};
    const changeField=(name:string,value:any)=>replace(current.id,{config:{...current.config,[name]:value,...(name==='url'&&value?{asset:''}:{})}});
    const position=(node:WorkflowNode)=>dragPositions?.[node.id]||node.position;
    const deletedEdge=(id:string)=>change({...doc,edges:doc.edges.filter(edge=>edge.id!==id)});
    const handoff=()=>command(async()=>{
      if(!startSession||!result)return;
      const {ticket}=await request('handoff',{runId,nodeId:current.id});
      startSession('这是一项已在流程画布审阅方案的制作。请先调用 video_workflow_claim，ticket=' + ticket +
        '。使用工具返回的原样参数继续现有项目脚本审核和费用确认。提交后使用原任务恢复，保留真实任务 ID。');
    });
    const artifact=result?.outputs?.artifact;
    const output=result?.outputs?.approval;
    const selectedHistory=current&&run?.results?.filter((item:any)=>item.nodeId===current.id)||[];
    const oldResult=selectedHistory.find((item:any)=>item.resultId===compareId);
    const currentText=current&&result?.outputs?.[current.type==='creative'?'creative':current.type==='script'?'script':current.type==='storyboard'?'storyboard':current.type==='prompt'?'prompt':'text'];
    return h('section',{className:'mov-flow'},[
      h('style',null,style),importControl,
      h('div',{className:'mov-flow-bar'},[
        button('返回',()=>{if(doc===saved||window.confirm('放弃未保存的修改？')){setDoc(null);setIssue('');}},{disabled:busy}),
        h('input',{className:'mov-ws-input',value:doc.name,maxLength:120,'aria-label':'工作流名称',onChange:event=>change({...doc,name:event.target.value})}),
        h('span',{role:'status'},notice||(doc===saved?'已保存':'未保存')),
        button('保存',()=>command(save),{disabled:busy||doc===saved}),
        button('撤销',()=>undo(false),{disabled:busy||!past.length}),
        button('重做',()=>undo(true),{disabled:busy||!future.length}),
        button('自动布局',layout,{disabled:busy}),
        button('导入',()=>picker.current?.click(),{disabled:busy}),
        button('导出',()=>{try{exportDefinition(parseDefinition(doc));}catch(error){setIssue(error.message);}}),
        button('运行流程',start,{disabled:busy||Boolean(run&&!run.stopped&&inProgress&&run.workflowRevision===saved?.revision&&doc===saved)}),
        run&&!run.stopped&&Object.values(run.states).some((state:any)=>state.status==='PENDING')&&
          Object.values(run.states).every((state:any)=>['SUCCEEDED','PENDING'].includes(state.status))?
          button('继续运行',()=>updateRun('continue',{}),{disabled:busy||doc!==saved}):null,
        button('停止后续执行',()=>command(async()=>{await request('stop',{runId});setRun(await request('readRun',{runId}));}),{disabled:busy||!inProgress||run?.stopped}),
      ]),
      h('div',{className:'mov-flow-actions'},[button('节点库',()=>setLibrary(!library),{'aria-pressed':library}),button('节点属性',()=>setProperties(!properties),{'aria-pressed':properties}),button('运行日志',()=>setLogs(!logs),{'aria-pressed':logs})]),
      errors,
      h('div',{className:'mov-flow-editor','data-library':library,'data-properties':properties},[
        library?h('aside',{className:'mov-flow-side'},[
          h('h3',null,'节点库'),
          h('input',{className:'mov-ws-input',type:'search',placeholder:'搜索节点','aria-label':'搜索节点',value:search,onChange:event=>setSearch(event.target.value)}),
          h('div',{className:'mov-flow-library'},[...NODE_REGISTRY.values()].filter(def=>`${def.name} ${def.category}`.includes(search.trim())).map(def=>
            button(def.name,()=>add(def.type),{key:def.type,draggable:true,title:def.description,onDragStart:event=>event.dataTransfer.setData('application/x-metaontic-node',def.type),disabled:busy}))),
        ]):null,
        h('div',{className:'mov-flow-board',ref:board,role:'region','aria-label':'节点画布',onPointerDown:event=>startPointer(event),onPointerMove:movePointer,onPointerUp:endPointer,onPointerCancel:endPointer,
          onDragOver:event=>event.preventDefault(),onDrop:event=>{event.preventDefault();const type=event.dataTransfer.getData('application/x-metaontic-node');if(NODE_REGISTRY.has(type))add(type,point(event.clientX,event.clientY));}},[
          h('div',{className:'mov-flow-plane',style:{transform:`translate(${view.x}px,${view.y}px) scale(${view.zoom})`}},[
            h('svg',{className:'mov-flow-wires',width:1,height:1},doc.edges.map(edge=>{
              const from=doc.nodes.find(node=>node.id===edge.source),to=doc.nodes.find(node=>node.id===edge.target);
              const a=position(from),b=position(to);const dx=Math.max(35,Math.abs(b.x-a.x-186)*.45);
              const y1=a.y+57+18*NODE_REGISTRY.get(from.type).outputPorts.findIndex(port=>port.id===edge.sourceHandle);
              const y2=b.y+57+18*NODE_REGISTRY.get(to.type).inputPorts.findIndex(port=>port.id===edge.targetHandle);
              return h('path',{key:edge.id,d:`M${a.x+186} ${y1} C${a.x+186+dx} ${y1},${b.x-dx} ${y2},${b.x} ${y2}`,tabIndex:0,
                role:'button','aria-label':`删除 ${from.name} → ${to.name}`,onPointerDown:event=>event.stopPropagation(),onDoubleClick:()=>deletedEdge(edge.id),
                onKeyDown:event=>{if(['Enter','Delete','Backspace'].includes(event.key)){event.preventDefault();deletedEdge(edge.id);}}});
            })),
            ...doc.nodes.map(node=>h(NodeCard,{key:node.id,node,definition:NODE_REGISTRY.get(node.type),selected:selected.includes(node.id),status:statusNames[statusFor(node.id)],
              elapsed:run?.states[node.id]?.elapsedTime,position:position(node),activePort:port?.node===node.id?port.id:null,handlers:nodeHandlers})),
            box?h('div',{style:{position:'absolute',pointerEvents:'none',border:'1px solid var(--home-brand)',background:'var(--home-brand-soft)',
              left:Math.min(box.x,box.right),top:Math.min(box.y,box.bottom),width:Math.abs(box.right-box.x),height:Math.abs(box.bottom-box.y),opacity:.5}}):null,
          ]),
          h('div',{className:'mov-flow-zoom',onPointerDown:event=>event.stopPropagation()},[button('−',()=>zoom(-.1),{'aria-label':'缩小'}),button('适应',fit),button('+',()=>zoom(.1),{'aria-label':'放大'})]),
          doc.nodes.length?h('svg',{className:'mov-flow-minimap',width:90,height:60,viewBox:(()=>{
            const minX=Math.min(...doc.nodes.map(node=>node.position.x))-20,minY=Math.min(...doc.nodes.map(node=>node.position.y))-20;
            return `${minX} ${minY} ${Math.max(...doc.nodes.map(node=>node.position.x))+206-minX} ${Math.max(...doc.nodes.map(node=>node.position.y))+126-minY}`;
          })(),'aria-label':'画布小地图',onPointerDown:event=>event.stopPropagation()},doc.nodes.map(node=>h('rect',{key:node.id,x:node.position.x,y:node.position.y,width:186,height:100,rx:8,fill:selected.includes(node.id)?'var(--home-brand)':'var(--home-border-strong)'}))):null,
        ]),
        properties?h('aside',{className:'mov-flow-side mov-flow-properties'},[
          h('h3',null,'节点属性'),
          current?h('label',null,['节点名称',h('input',{className:'mov-ws-input',maxLength:120,value:current.name,onChange:event=>replace(current.id,{name:event.target.value})})]):h('p',null,'选择节点以查看属性。'),
          current?h('div',{className:'mov-flow-actions'},[button('复制',copySelected,{disabled:busy}),button('删除',remove,{disabled:busy})]):null,
          current?h('div',{className:'mov-flow-actions','aria-label':'节点运行操作'},[
            button('运行当前节点',()=>startMode('RUN_NODE',current.id),{disabled:busy||inProgress||doc!==saved}),
            button('执行到此节点',()=>startMode('RUN_TO_NODE',current.id),{disabled:busy||inProgress||doc!==saved}),
            button('从此节点运行',()=>startMode('RUN_FROM_NODE',current.id),{disabled:busy||inProgress||doc!==saved}),
            button('重新运行当前节点',()=>{if(window.confirm(`将重新执行「${current.name}」，可能再次调用模型。媒体生成仍会单独要求付费确认。`))void startMode('RUN_NODE',current.id,false);},{disabled:busy||inProgress||doc!==saved}),
          ]):null,
          current&&['配置','输入','输出','日志','历史'].map(tab=>button(tab,()=>setInspectorTab(tab),{'aria-pressed':inspectorTab===tab,key:tab})),
          ...Object.entries(definition?.configSchema||{}).filter(([,field]:[string,any])=>field.kind!=='asset').map(([name,field]:[string,any])=>{
            if(inspectorTab!=='配置')return null;
            const value=current.config[name];
            const onChange=event=>changeField(name,field.kind==='number'?Number(event.target.value):field.kind==='boolean'?event.target.checked:event.target.value);
            return h('label',{key:name},[field.label,
              field.kind==='select'?h('select',{className:'mov-ws-select',value,onChange},field.options.map(option=>h('option',{key:option,value:option},option))):
              field.kind==='textarea'?h('textarea',{className:'mov-ws-textarea',maxLength:16000,value,onChange}):
              h('input',{className:field.kind==='boolean'?'':'mov-ws-input',type:field.kind==='boolean'?'checkbox':field.kind==='number'?'number':field.kind==='url'?'url':'text',
                min:field.min,max:name==='duration'?capabilities?.maxSeconds||field.max:field.max,value:field.kind==='boolean'?undefined:value,checked:field.kind==='boolean'?value:undefined,onChange})]);
          }),
          current&&inspectorTab==='配置'&&definition?.executionPolicy==='text'?h('p',null,`文本模型：${capabilities?.textModel||'未配置'}`):null,
          current&&inspectorTab==='配置'&&['generate','confirm'].includes(current.type)?h('p',null,`视频模型：${capabilities?.model||'未配置'}`):null,
          current&&inspectorTab==='配置'&&['image','video'].includes(current.type)?h(AssetChooser,{key:current.id,workspace,kind:current.type,hasAsset:Boolean(current.config.asset),onChange:(asset:string)=>replace(current.id,{config:{...current.config,asset,url:asset?'':current.config.url}})}):null,
          current&&inspectorTab==='配置'&&current.type==='image'&&current.config.url&&safeMediaUrl(String(current.config.url))?h('img',{src:current.config.url,alt:'参考图片',style:{maxWidth:'100%'}}):null,
          current&&inspectorTab==='配置'&&doc.edges.filter(edge=>edge.target===current.id||edge.source===current.id).map(edge=>button(`断开 ${edge.sourceHandle} → ${edge.targetHandle}`,()=>deletedEdge(edge.id),{key:edge.id,disabled:busy})),
          current&&inspectorTab==='输入'?h('div',null,doc.edges.filter(edge=>edge.target===current.id).map(edge=>{
            const source=doc.nodes.find(item=>item.id===edge.source);const value=run?nodeInputs(run,current.id)[edge.targetHandle]:undefined;
            return h('article',{key:edge.id},[h('strong',null,`${source?.name||'上游节点'} · ${edge.sourceHandle} → ${edge.targetHandle}`),h('pre',null,typeof value==='string'?value:JSON.stringify(value??'尚无有效输入',null,2))]);
          })):null,
          current&&inspectorTab==='输出'&&result?h('div',null,[
            currentText?h('pre',null,currentText):null,
            result.outputs?.image?h('img',{src:typeof result.outputs.image==='string'?result.outputs.image:`/api/file?path=${encodeURIComponent(result.outputs.image.path)}`,alt:'节点图片产物',style:{maxWidth:'100%'}}):null,
            artifact?.url||artifact?.path?h('video',{src:artifact.path?`/api/file?path=${encodeURIComponent(artifact.path)}`:artifact.url,controls:true,preload:'none',style:{width:'100%'}}):null,
            h('details',null,[h('summary',null,'结构化数据'),h('pre',null,JSON.stringify(result.outputs,(key,value)=>key==='connection'?undefined:value,2))]),
          ]):null,
          current&&inspectorTab==='日志'&&result?h('div',null,[h('p',null,`状态：${statusNames[result.status]} · 耗时：${result.elapsedTime??'未知'} ms · 模型：${result.model||'无调用记录'}`),
            h('p',null,`Token：${result.usage?JSON.stringify(result.usage):'未知'} · 费用：${result.actualCost===undefined||result.actualCost===null?'未知':`¥${result.actualCost}`}`),
            result.error?h('p',{className:'mov-flow-error'},result.error):null]):null,
          current&&inspectorTab==='历史'?h('div',null,[
            h('p',null,`此节点已记录 ${selectedHistory.length} 个结果版本。`),
            h('select',{className:'mov-ws-select',value:compareId,onChange:event=>setCompareId(event.target.value)},[
              h('option',{value:''},'选择历史结果进行对比'),...selectedHistory.filter((item:any)=>item.resultId!==result?.resultId).map((item:any)=>h('option',{key:item.resultId,value:item.resultId},`${new Date(item.createdAt).toLocaleString()} · ${statusNames[item.status]||item.status}`)),
            ]),
            oldResult?h('div',null,[
              typeof primaryText(current.type,oldResult.outputs)==='string'&&typeof primaryText(current.type,result?.outputs)==='string'?
                h('pre',null,textDiff(primaryText(current.type,oldResult.outputs),primaryText(current.type,result.outputs)).map((line:any)=>`${line.kind==='removed'?'- ':line.kind==='added'?'+ ':'  '}${line.text}`).join('\n')):
                [h('h4',null,'历史结果'),h('pre',null,JSON.stringify(oldResult.outputs,null,2)),h('h4',null,'当前结果'),h('pre',null,JSON.stringify(result?.outputs||'暂无当前产物',null,2))],
            ]):null,
          ]):null,
          result?.error?h('p',{className:'mov-flow-error'},result.error):null,
          result?.status==='WAITING_CONFIRMATION'&&output&&!result.outputs?.needsImageReview&&statusFor(current.id)!=='STALE'?h('div',{className:'mov-flow-status'},[
            h('p',null,`${output.kind==='image'?`${output.model} · ${output.settings.style} · 1 张 · 费用未知`:`${output.model} · ${output.settings.duration} 秒 · ${output.settings.ratio} · ${output.settings.resolution} · ${output.quantity} 条 · ${output.cost===null?'费用未知':`基础估价 ¥${output.cost.toFixed(2)}`}`}`),
            h('pre',null,output.prompt),
            output.image?h('a',{href:typeof output.image==='string'?output.image:`/api/file?path=${encodeURIComponent(output.image.path)}`,target:'_blank',rel:'noreferrer'},'查看参考图片'):null,
            output.reference?h('a',{href:typeof output.reference==='string'?output.reference:`/api/file?path=${encodeURIComponent(output.reference.path)}`,target:'_blank',rel:'noreferrer'},'查看参考视频'):null,
            button('确认方案',()=>updateRun('confirm',{nodeId:current.id,approved:true}),{disabled:busy}),
            button('拒绝',()=>updateRun('confirm',{nodeId:current.id,approved:false}),{disabled:busy}),
          ]):null,
          result?.status==='WAITING_CONFIRMATION'&&result.outputs?.needsImageReview&&!run.stopped?h('div',{className:'mov-flow-status'},[
            h('img',{src:result.outputs.image,alt:'待审核的角色参考图',style:{maxWidth:'100%'}}),
            button('确认参考图',()=>updateRun('reviewImage',{nodeId:current.id,approved:true}),{disabled:busy||statusFor(current.id)==='STALE'}),
            button('拒绝参考图',()=>updateRun('reviewImage',{nodeId:current.id,approved:false}),{disabled:busy}),
          ]):null,
          (result?.status==='WAITING_HOST'||result?.status==='RUNNING'&&result.outputs?.taskId)&&!run.stopped?h('div',{className:'mov-flow-status'},[
            button('进入 DSH 审核与生成',handoff,{disabled:busy||!startSession||result.outputs?.taskId||run.nativeClaims?.includes(current.id)||statusFor(current.id)==='STALE'}),
            current.type==='generate'?h('label',null,['已提交的视频任务 ID',h('input',{className:'mov-ws-input',value:result.outputs?.taskId||taskId,readOnly:Boolean(result.outputs?.taskId),onChange:event=>setTaskId(event.target.value)})]):null,
            current.type==='generate'?button('关联并查询',()=>updateRun('recordTask',{nodeId:current.id,taskId:result.outputs?.taskId||taskId.trim()}),{disabled:busy||!(result.outputs?.taskId||taskId.trim())}):null,
          ]):null,
          result&&['RUNNING','FAILED'].includes(result.status)&&definition?.executionPolicy==='text'&&!run.stopped?
            button('重试节点',()=>{if(window.confirm('重试会重新请求文本模型，请先核对前一次调用结果。'))void updateRun('retry',{nodeId:current.id,acceptUnknown:true});},{disabled:busy||statusFor(current.id)==='STALE'}):null,
          inspectorTab==='输出'&&(artifact?.url||artifact?.path)?h('div',null,(()=>{
            const url=artifact.path?`/api/file?path=${encodeURIComponent(artifact.path)}`:artifact.url;
            return [h('video',{src:url,controls:true,preload:'none',style:{width:'100%'}}),h('a',{href:url,target:'_blank',rel:'noreferrer'},'打开视频文件')];
          })()):null,
        ]):null,
      ]),
      logs?h('section',{className:'mov-flow-log','aria-label':'运行日志'},[
        h('div',{className:'mov-flow-actions'},[h('h3',null,'运行日志'),h('select',{className:'mov-ws-select',value:runId||'','aria-label':'历史运行',
          onChange:event=>command(async()=>{setRun(await request('readRun',{runId:event.target.value}));setSnapshotOnly(true);})},[
          h('option',{value:'',disabled:true},'选择运行'),...runs.map(item=>h('option',{key:item.id,value:item.id},`${new Date(item.createdAt).toLocaleString()} · ${item.executionMode||'RUN_ALL'} · 修订 ${item.workflowRevision} · 成功 ${item.succeededCount||0}/${item.plannedCount||0} · 复用 ${item.reusedCount||0} · 失败 ${item.failedCount||0}`)),
        ])]),
        run?h('div',null,[h('p',null,`${run.plan?.executionMode||'RUN_ALL'} · 本次计划 ${run.plan?.plannedNodeIds.length||0} 个节点 · 复用 ${run.plan?.reusedNodeIds.length||0} 个 · Token ${Object.values(run.states).reduce((sum:number,state:any)=>sum+Number(state.usage?.total_tokens||state.usage?.totalTokens||0),0)||'未知'} · 费用 ${run.plan?.estimatedCost===null||run.plan?.estimatedCost===undefined?'未知':`约 ¥${run.plan.estimatedCost}`}`),h('ul',null,run.workflow.nodes.filter(node=>!run.plan||run.plan.plannedNodeIds.includes(node.id)).map(node=>{
          const event=run.states[node.id];
          const elapsed=event.finishedAt&&event.startedAt?Date.parse(event.finishedAt)-Date.parse(event.startedAt):null;
          return h('li',{key:node.id},[node.name,statusNames[event.status],event.model,event.startedAt&&new Date(event.startedAt).toLocaleTimeString(),
            elapsed===null?null:`${elapsed} ms`,event.usage?`Token ${JSON.stringify(event.usage)}`:event.model?'Token 未知':null,event.outputs?.taskId,event.error].filter(Boolean).join(' · '));
        }))]):h('p',null,'运行后将在此显示节点状态。'),
      ]):null,
    ]);
  };
}
