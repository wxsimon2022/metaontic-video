import { WORKFLOW_PATH, NODE_REGISTRY, inspectGraph, parseDefinition, portableDefinition, safeMediaUrl, type WorkflowDefinition, type WorkflowNode, type WorkflowEdge } from './definition.js';
import { newNode, newWorkflow, WORKFLOW_TEMPLATES } from './templates.js';
import { nodeInputs, type WorkflowRun } from './executor.js';
import { buildCreativePlan, creativePlanOrigin, planCreativeRequest, type CreativePlan } from './creative-planner.js';

const style = `
.mov-flow{box-sizing:border-box;width:100%;max-width:100%;min-width:0;display:grid;gap:12px;padding:16px;color:var(--home-text);font-size:13px;overflow-x:clip}.mov-flow>*{box-sizing:border-box;min-width:0;max-width:100%}
.mov-flow :is(h2,h3,p){margin:0}.mov-flow input:not([type=checkbox]),.mov-flow textarea,.mov-flow select{max-width:100%;min-width:0}
.mov-flow textarea{width:100%;padding:8px;resize:vertical}.mov-flow-bar,.mov-flow-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mov-flow-bar{padding-bottom:8px;border-bottom:1px solid var(--home-border)}.mov-flow-bar .mov-ws-input{width:min(190px,100%)}.mov-flow-bar>.mov-wb-button{border-color:transparent;background:transparent;color:var(--home-secondary)}.mov-flow-bar>.mov-wb-button:hover:not(:disabled){background:var(--home-hover)}.mov-flow-bar>.mov-wb-button.mov-ws-primary{border-color:transparent;background:var(--home-brand);color:var(--home-on-brand)}
.mov-flow button[aria-pressed=true]{border-color:var(--home-brand);background:var(--home-brand-soft);color:var(--home-brand-text)}
.mov-flow-list{display:grid;gap:8px;min-width:0;width:100%}.mov-flow-list article{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;min-width:0;padding:12px;border:1px solid var(--home-border);border-radius:8px;background:var(--home-surface)}
.mov-flow-list article strong{min-width:0;flex:1 1 160px;overflow-wrap:anywhere}.mov-flow-list article .mov-flow-actions{min-width:0;max-width:100%}.mov-flow-active{height:100%;min-height:0;display:flex;flex-direction:column;gap:8px;padding:12px;overflow:hidden;container-type:inline-size;container-name:mov-panel-width}.mov-flow-editor{position:relative;display:grid;grid-template-columns:minmax(0,1fr);flex:1 1 auto;height:auto;min-height:0;border:0;border-radius:0;overflow:hidden}
.mov-flow-editor[data-library=false]{grid-template-columns:minmax(0,1fr) auto}.mov-flow-editor[data-properties=false]{grid-template-columns:auto minmax(0,1fr)}.mov-flow-editor[data-library=false][data-properties=false]{grid-template-columns:minmax(0,1fr)}
.mov-flow-side{box-sizing:border-box;width:clamp(130px,17cqi,206px);min-width:0;padding:10px;display:grid;align-content:start;gap:8px;border-inline-end:1px solid var(--home-border);background:var(--home-surface)}
.mov-flow-properties{border-inline:1px solid var(--home-border);border-inline-end:0}
.mov-flow-side label,.mov-flow-side details{display:grid;gap:4px}.mov-flow-side .mov-ws-input{width:100%}.mov-flow-side input[type=number]{width:100%}
.mov-flow-library{height:360px;overflow:auto;display:grid;align-content:start;gap:5px}.mov-flow-library button{justify-content:flex-start;text-align:left}
.mov-flow-board{position:relative;height:100%;min-height:0;overflow:hidden;touch-action:none;background-color:var(--home-canvas);background-image:radial-gradient(var(--home-border-strong) 1px,transparent 1px);background-size:18px 18px}
.mov-flow-plane{position:absolute;inset:0;transform-origin:0 0}.mov-flow-wires{position:absolute;overflow:visible;pointer-events:none}
.mov-flow-wires path{fill:none;stroke:var(--home-muted);stroke-width:1.5;pointer-events:stroke;cursor:pointer}
.mov-flow-wires path[data-type="TEXT"]{stroke:#4b8df8}.mov-flow-wires path[data-type="IMAGE_ASSET"]{stroke:#9b72e8}.mov-flow-wires path[data-type="VIDEO_ASSET"]{stroke:#39a879}
.mov-flow-wires path:focus-visible{stroke:var(--home-brand);stroke-width:3}
.mov-flow-node{box-sizing:border-box;position:absolute;width:232px;min-width:180px;min-height:110px;display:grid;gap:7px;padding:10px;background:var(--home-surface);border:1px solid var(--home-border-strong);border-radius:10px;box-shadow:var(--home-shadow);user-select:none}
.mov-flow-node-video{width:392px;min-height:320px;padding:14px;gap:10px;border-radius:var(--ws-radius-media,12px)}
.mov-flow-node-resize{position:absolute;right:2px;bottom:2px;width:16px;height:16px;padding:0;border:0;background:linear-gradient(135deg,transparent 45%,var(--home-border-strong) 46% 55%,transparent 56%),linear-gradient(135deg,transparent 65%,var(--home-border-strong) 66% 75%,transparent 76%);cursor:nwse-resize;touch-action:none}
.mov-flow-composite{position:absolute;width:292px;min-height:148px;display:grid;align-content:start;gap:8px;padding:12px;background:var(--home-surface);border:1px solid var(--home-brand);border-radius:12px;box-shadow:var(--home-shadow)}
.mov-flow-composite-frame{position:absolute;border:1px dashed var(--home-border-strong);border-radius:14px;pointer-events:none}
.mov-flow-node-content{box-sizing:border-box;width:100%;min-width:0;max-width:100%;user-select:text;color:var(--home-secondary);line-height:1.45}.mov-flow-node-content label{display:grid;width:100%;min-width:0;max-width:100%;gap:4px}.mov-flow-node-content textarea{box-sizing:border-box;width:100%;min-width:0;max-width:100%;min-height:62px;background:var(--home-surface);color:var(--home-text);border:1px solid var(--home-border);border-radius:6px}
.mov-flow-generation-config{box-sizing:border-box;display:grid;width:100%;gap:10px;min-width:0;max-width:100%}.mov-flow-generation-config .mov-flow-actions{min-width:0;max-width:100%}.mov-flow-generation-config .mov-flow-actions label{display:grid;gap:3px;min-width:0;max-width:100%;color:var(--home-muted);font-size:11px}.mov-flow-generation-config input,.mov-flow-generation-config select{max-width:100%}.mov-flow-generation-config .mov-flow-prompt textarea{min-height:92px;padding:10px 12px;border-radius:var(--ws-radius-control,8px);line-height:1.55;resize:vertical}.mov-flow-generation-config .mov-flow-prompt textarea::placeholder{color:var(--home-muted)}
.mov-flow-media-preview{display:grid;place-items:center;position:relative;min-height:154px;max-height:220px;overflow:hidden;border-radius:var(--ws-radius-media,12px);background:var(--home-canvas);color:var(--home-muted)}.mov-flow-media-preview video{display:block;width:100%;max-height:220px;object-fit:contain;background:#101116}.mov-flow-media-placeholder{display:grid;place-items:center;gap:8px;width:100%;min-height:154px;border:1px dashed var(--home-border-strong);border-radius:inherit;color:var(--home-muted);font-size:12px}.mov-flow-model-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}.mov-flow-model-row strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--home-text);font-size:13px;font-weight:600}.mov-flow-model-row small{flex:none;color:var(--home-muted);font-size:11px}.mov-flow-parameter-strip{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.mov-flow-parameter-strip label{display:flex!important;align-items:center;gap:5px;min-width:0!important;padding:4px 7px;border:1px solid var(--home-border);border-radius:8px;background:var(--home-surface);font-size:11px!important}.mov-flow-parameter-strip .mov-ws-select,.mov-flow-parameter-strip .mov-ws-input{box-sizing:border-box;min-height:28px;height:28px;padding:0 6px;border:0;background:transparent;font-size:12px}.mov-flow-parameter-strip .mov-ws-input{width:44px}.mov-flow-parameter-strip .mov-ws-select{max-width:74px}.mov-flow-parameter-strip .mov-flow-audio-toggle{display:flex;align-items:center;gap:6px;min-height:28px;margin-inline-start:auto;color:var(--home-secondary);font-size:11px}.mov-flow-parameter-strip .mov-flow-audio-toggle input{accent-color:var(--home-brand)}.mov-flow-asset-actions{display:flex;align-items:center;gap:8px;min-width:0}.mov-flow-asset-actions .mov-ws-select{flex:1;min-width:0}.mov-flow-asset-actions input[type=file][hidden]{display:none}.mov-flow-reference{display:grid;gap:6px;padding-top:8px;border-top:1px solid var(--home-border)}.mov-flow-generation-primary{width:100%;min-height:40px;justify-content:center}.mov-flow-generation-primary.mov-ws-primary{background:var(--home-brand);color:var(--home-on-brand)}.mov-flow-node[data-quick=true] .mov-flow-ports{display:none}
.mov-flow-node-content img,.mov-flow-node-content video{display:block;max-width:100%;max-height:180px;border-radius:6px}.mov-flow-node-video .mov-flow-node-content img,.mov-flow-node-video .mov-flow-node-content video{max-height:220px}
.mov-flow-assistant{border:1px solid var(--home-border);border-radius:10px;background:var(--home-surface);padding:10px}
.mov-flow-editor[data-assistant=true][data-properties=false]{grid-template-columns:minmax(300px,340px) minmax(0,1fr)}
.mov-flow-editor[data-assistant=true][data-properties=true]{grid-template-columns:minmax(300px,340px) minmax(0,1fr) minmax(240px,300px)}
.mov-flow-editor[data-assistant=true] .mov-flow-board{grid-column:2;grid-row:1}.mov-flow-editor[data-assistant=true] .mov-flow-properties{grid-column:3;grid-row:1}
.mov-flow-assistant-panel{box-sizing:border-box;grid-column:1;grid-row:1;min-width:0;min-height:0;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;gap:12px;padding:16px;border-inline-start:0;border-inline-end:1px solid var(--home-border);background:var(--home-surface);overflow:hidden}
.mov-flow-assistant-panel h3{font-size:14px}.mov-flow-assistant-panel textarea{min-height:112px;resize:vertical}.mov-flow-assistant-note{padding:9px;border-radius:8px;background:var(--home-canvas);color:var(--home-secondary);line-height:1.5}
.mov-flow-assistant-scroll{min-height:0;overflow:auto;overscroll-behavior:contain}.mov-flow-assistant-composer{display:grid;gap:8px;padding-top:10px;border-top:1px solid var(--home-border)}.mov-flow-assistant-composer textarea{min-height:86px!important;max-height:180px}.mov-flow-assistant-composer .mov-flow-actions{justify-content:flex-end}.mov-flow-assistant-panel .mov-flow-assistant-composer .mov-wb-button{justify-content:center}.mov-flow-asset-picker{display:grid;gap:6px;min-width:0}.mov-flow-asset-picker>img{width:100%;max-height:112px;object-fit:cover;border-radius:8px}.mov-flow-asset-actions{display:flex;align-items:center;gap:8px;min-width:0}.mov-flow-asset-actions .mov-ws-select{flex:1;min-width:0}.mov-flow-asset-actions input[type=file][hidden]{display:none}
.mov-flow-home{box-sizing:border-box;width:min(100%,1000px);min-height:100%;margin:0 auto;align-content:start;padding:clamp(20px,5vw,64px) clamp(16px,4vw,40px);overflow-y:auto}.mov-flow-home-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.mov-flow-home-head h2{font-size:24px}.mov-flow-home-head p{margin-top:6px;color:var(--home-secondary)}.mov-flow-home .mov-flow-composer{margin-top:20px}.mov-flow-idea-suggestions{display:flex;flex-wrap:wrap;gap:8px}.mov-flow-home-templates{margin-top:8px;color:var(--home-secondary)}.mov-flow-home-templates summary{cursor:pointer}.mov-flow-home-templates .mov-flow-actions{padding-top:10px}
.mov-flow-composer{display:grid;gap:8px;border:1px solid var(--home-border);border-radius:12px;background:var(--home-surface);padding:16px}
.mov-flow-start-grid{box-sizing:border-box;display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch;gap:10px;width:min(100%,960px);min-width:0;max-width:100%}
.mov-flow .mov-flow-start-grid>.mov-flow-start-card.mov-wb-button{box-sizing:border-box;display:grid!important;grid-auto-flow:row!important;grid-template-columns:minmax(0,1fr)!important;align-content:start;align-items:start;justify-content:start;justify-items:stretch;gap:5px;min-width:0;width:100%;max-width:100%;min-height:76px;padding:14px!important;text-align:start!important;white-space:normal!important;line-height:1.4;border:1px solid var(--home-border)!important;border-radius:10px!important;background:var(--home-surface)!important}
.mov-flow-start-card:hover{border-color:var(--home-brand)!important;background:var(--home-brand-soft)!important}
.mov-flow-start-card strong,.mov-flow-start-card small{display:block!important;width:100%;max-width:100%;min-width:0;text-align:start;white-space:normal!important;overflow-wrap:anywhere}.mov-flow-start-card small{color:var(--home-muted);font-weight:400;line-height:1.5}
.mov-flow-node[aria-selected=true]{border-color:var(--home-brand);outline:1px solid var(--home-brand)}
.mov-flow-node-title{display:flex;width:100%;gap:6px;align-items:center;cursor:grab;border:0;padding:0 28px 0 0;color:inherit;background:none;text-align:left;touch-action:none}
.mov-flow-node-more{position:absolute;top:-38px;right:0;z-index:2;opacity:0;pointer-events:none;border:1px solid var(--home-border);border-radius:var(--ws-radius-control,8px);padding:2px 8px;background:var(--home-surface);color:var(--home-secondary);cursor:pointer;transition:opacity var(--ws-motion,140ms) ease,transform var(--ws-motion,140ms) ease;transform:translateY(2px)}
.mov-flow-node:is(:hover,[aria-selected=true],:focus-within) .mov-flow-node-more{opacity:1;pointer-events:auto;transform:translateY(0)}
.mov-flow-node-title strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mov-flow-node small{color:var(--home-muted);font-size:11px}
.mov-flow-ports{display:flex;justify-content:space-between;gap:3px}.mov-flow-ports>div{display:grid;gap:4px}
.mov-flow-port{border:0;padding:1px 0;background:none;color:var(--home-secondary);font-size:10px;text-align:start;cursor:crosshair}
.mov-flow-port:before{content:'';display:inline-block;width:7px;height:7px;margin-inline-end:3px;border:1px solid var(--home-brand);border-radius:50%}
.mov-flow-port[data-type="TEXT"]:before{border-color:#4b8df8}.mov-flow-port[data-type="IMAGE_ASSET"]:before{border-color:#9b72e8}.mov-flow-port[data-type="VIDEO_ASSET"]:before{border-color:#39a879}
.mov-flow-port[aria-pressed=true]:before,.mov-flow-port[data-connected=true]:before{background:var(--home-brand)}
.mov-flow-status{display:flex;gap:8px;align-items:center;flex-wrap:wrap;color:var(--home-secondary)}
.mov-flow-log{padding:10px;border:1px solid var(--home-border);border-radius:8px;background:var(--home-surface);max-height:340px;overflow:auto}
.mov-flow-log ul{margin:4px 0;padding-inline-start:18px}.mov-flow pre{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;max-height:200px;overflow:auto}
.mov-flow-zoom{position:absolute;bottom:8px;right:8px;display:flex;gap:4px;z-index:3}.mov-flow-minimap{position:absolute;right:8px;bottom:52px;border:1px solid var(--home-border);border-radius:6px;background:var(--home-surface);z-index:3}
.mov-flow-tools{position:absolute;top:8px;left:8px;z-index:4;display:grid;gap:2px;padding:4px;border:1px solid var(--home-border);border-radius:var(--ws-radius-media,12px);background:var(--home-surface);box-shadow:var(--home-shadow)}
.mov-flow-tools .mov-wb-button{width:36px;min-width:36px;height:36px;min-height:36px;padding:0;border-color:transparent;border-radius:var(--ws-radius-control,8px);font-size:15px}
.mov-flow-tools .mov-wb-button[aria-pressed=true]{background:var(--home-selected);color:var(--home-brand-text)}
.mov-flow-picker{position:absolute;z-index:8;width:min(280px,calc(100% - 16px));max-height:min(380px,calc(100% - 16px));overflow:auto;padding:8px;border:1px solid var(--home-border-strong);border-radius:10px;background:var(--home-surface);box-shadow:var(--home-shadow)}
.mov-flow-picker-list{display:grid;gap:4px;margin-top:6px}.mov-flow-picker-list button{text-align:left;justify-content:flex-start}
.mov-flow-context{position:absolute;z-index:9;display:grid;gap:3px;min-width:150px;padding:6px;border:1px solid var(--home-border);border-radius:8px;background:var(--home-surface);box-shadow:var(--home-shadow)}
.mov-flow-more{position:relative}.mov-flow-more>summary{cursor:pointer;list-style:none;border:1px solid var(--home-border);border-radius:6px;padding:6px 9px;background:var(--home-surface)}.mov-flow-more[open]{z-index:10}.mov-flow-more[open]>button{display:inline-flex;margin:4px}
.mov-flow-node[data-compatible=true]{outline:2px solid var(--home-brand);outline-offset:2px}.mov-flow-port[data-compatible=true]{color:var(--home-brand-text);font-weight:700}
.mov-flow-composer[data-open=false]{padding:6px 10px}.mov-flow-composer[data-open=false] .mov-flow-composer-expanded{display:none}
.mov-flow-error{color:var(--wb-error);overflow-wrap:anywhere}
.mov-flow-quick{width:min(100%,900px);margin:0 auto;padding:clamp(12px,3vw,32px);display:grid;gap:16px;align-content:start;overflow:auto}
.mov-flow-quick-card{display:grid;gap:12px;padding:18px;border:1px solid var(--home-border);border-radius:12px;background:var(--home-surface)}
.mov-flow-quick-card h3{margin:0;font-size:16px}.mov-flow-quick-card p{margin:0;color:var(--home-secondary);line-height:1.5}
.mov-flow-quick-number{display:inline-grid;place-items:center;width:24px;height:24px;margin-inline-end:8px;border-radius:50%;background:var(--home-brand-soft);color:var(--home-brand-text);font-weight:600}
.mov-flow-quick-settings{display:flex;gap:12px;flex-wrap:wrap}.mov-flow-quick-settings label{display:grid;gap:5px;min-width:120px}
.mov-flow-quick-video{width:min(100%,560px);max-height:420px;border-radius:10px;background:#000}
.mov-flow-quick-primary{min-height:44px;padding-inline:20px!important;font-size:15px!important}
@container mov-panel-width (max-width:560px){.mov-flow-start-grid{grid-template-columns:minmax(0,1fr)}.mov-flow{padding:12px;gap:10px}}
@container mov-panel-width (max-width:900px){.mov-flow-editor[data-assistant=true]{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr)}.mov-flow-editor[data-assistant=true] .mov-flow-board{grid-column:1;grid-row:1}.mov-flow-assistant-panel{position:absolute;inset:0 auto 0 0;z-index:7;width:min(340px,calc(100% - 48px));max-height:none;border-inline:0;border-right:1px solid var(--home-border);box-shadow:var(--home-shadow)}}
@container mov-panel-width (max-width:720px){.mov-flow-side{width:128px}.mov-flow-editor:not([data-assistant=true]){grid-template-columns:auto minmax(0,1fr)}.mov-flow-editor[data-library=false]:not([data-assistant=true]){grid-template-columns:minmax(0,1fr)}.mov-flow-properties{grid-column:1/-1;width:auto;border-top:1px solid var(--home-border);border-inline:0}.mov-flow-node-video{width:min(360px,calc(100vw - 100px))}}
@container mov-panel-width (max-width:520px){.mov-flow-assistant-panel{width:min(320px,calc(100% - 36px));padding:12px}.mov-flow-parameter-strip{gap:4px}.mov-flow-node-video{width:min(328px,calc(100vw - 64px))}}
`;

const statusNames = {IDLE:'还没开始',PENDING:'准备中',RUNNING:'正在创作',WAITING_CONFIRMATION:'等你确认',WAITING_HOST:'等待继续生成',SUCCEEDED:'已完成',REUSED:'沿用已有结果',FAILED:'遇到问题',SKIPPED:'本次未执行',CANCELLED:'已停止',STALE:'内容已修改，需要更新'};
const portTypeNames:Record<string,string>={TEXT:'文字',IMAGE_ASSET:'图片',VIDEO_ASSET:'视频',CREATIVE_PLAN:'创作方案',SCRIPT:'剧本',STORYBOARD:'分镜',VIDEO_PROMPT:'视频描述',GENERATION_CONFIG:'生成设置',CONFIRMATION:'确认信息',VIDEO_TASK:'生成任务',VIDEO_ARTIFACT:'视频作品'};
const NODE_WIDTH=232;
const VIDEO_NODE_WIDTH=392;
const nodeWidth=(node:WorkflowNode)=>node.position.width||(node.type==='generate'?VIDEO_NODE_WIDTH:NODE_WIDTH);
const nodeHeight=(node:WorkflowNode)=>node.position.height||140;
const videoModelLabel=(value:unknown)=>{
  const model=String(value||'').trim();
  const known=model.match(/(?:^|\/)(?:doubao-)?seedance-2[-.]([05])(?:-(mini|flash))?/i);
  if(known)return `Seedance ${known[1]==='5'?'2.5':'2.0'}${known[2]?` ${known[2][0].toUpperCase()}${known[2].slice(1)}`:''}`;
  return model||'尚未配置';
};
const editableTarget=(target:any)=>Boolean(target?.closest?.('input,textarea,select,[contenteditable="true"]'));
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
function quickCompatible(workflow:WorkflowDefinition){
  const grouped=new Set((workflow.composites||[]).flatMap(group=>group.memberNodeIds));
  const supported=new Set(['text','image','video','generate-image','generate','output','confirm','creative','script','storyboard','prompt']);
  return workflow.nodes.length>0&&workflow.nodes.every(node=>supported.has(node.type)&&(!['creative','script','storyboard','prompt'].includes(node.type)||grouped.has(node.id)));
}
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
    const filePicker=React.useRef(null);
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
    return h('div',{className:'mov-flow-asset-picker'},[
      h('div',{className:'mov-flow-asset-actions'},[
      h('select',{className:'mov-ws-select','aria-label':'从工作区选择已有素材',value:selected?.id||'',disabled:busy,onChange:event=>{
        const item=assets.find(row=>row.id===event.target.value);
        if(item)void action(()=>choose(item));else {setSelected(null);onChange('');}
      }},[h('option',{value:''},hasAsset&&!selected?'已保存素材（可另选）':'选择已有素材'),...assets.map(item=>h('option',{key:item.id,value:item.id},item.name))]),
      h('button',{type:'button',className:'mov-wb-button mov-ws-secondary',disabled:busy,onPointerDown:(event:any)=>event.stopPropagation(),onClick:()=>filePicker.current?.click()},busy?'正在添加…':kind==='image'?'添加图片':'添加视频'),
      h('input',{ref:filePicker,hidden:true,type:'file',disabled:busy,accept:kind==='image'?'.png,.jpg,.jpeg,.gif,.webp':'.mp4,.mov,.webm',onChange:event=>{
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
      }}),
      cursor?button('加载更多',()=>action(()=>list(cursor,source.current?.signal)),{disabled:busy}):null,
      ]),
      kind==='image'&&selected?.localPath?h('img',{src:`/api/file?path=${encodeURIComponent(selected.localPath)}`,alt:'工作区参考图片',style:{maxWidth:'100%'}}):null,
      error?h('p',{role:'alert',className:'mov-flow-error'},error):null,
    ]);
  }
  const InlineText=React.memo(({value,label,onCommit}:any)=>{
    const [draft,setDraft]=React.useState(value||'');
    React.useEffect(()=>setDraft(value||''),[value]);
    return h('label',null,[label,h('textarea',{value:draft,onChange:(event:any)=>setDraft(event.target.value),onPointerDown:(event:any)=>event.stopPropagation(),onKeyDown:(event:any)=>event.stopPropagation(),onBlur:()=>{if(draft!==value)onCommit(draft);}})]);
  });
  const LazyVideo=React.memo(({src,label}:any)=>{
    const [open,setOpen]=React.useState(false);
    return open?h('video',{src,controls:true,preload:'none',title:label,onPointerDown:(event:any)=>event.stopPropagation(),onKeyDown:(event:any)=>event.stopPropagation()}):h('button',{type:'button',className:'mov-wb-button',onClick:()=>setOpen(true)},`预览${label}`);
  });
  const NodeCard=React.memo(({node,definition,selected,status,elapsed,position,activePort,activeDataType,connectedInputs,connectedOutputs,imageReferenceLabel,promptSourceLabel,history,currentResultId,inlineManagedImage,handlers,runState,simpleMode,workspace,capabilities,approvalState,approvalNodeId}:any)=>h('article',{
    className:`mov-flow-node${node.type==='generate'?' mov-flow-node-video':''}`, 'data-node-id':node.id,'data-type':node.type,'data-quick':simpleMode,'data-compatible':Boolean(activeDataType&&definition.inputPorts.some((input:any)=>input.dataType===activeDataType)),role:'group','aria-label':node.name,'aria-selected':selected,style:{left:position.x,top:position.y,width:position.width||nodeWidth(node),height:position.height||undefined},
    onPointerDown:event=>event.stopPropagation(),
    onContextMenu:event=>{event.preventDefault();event.stopPropagation();handlers.current.contextNode(event,node.id);},
    onDragOver:event=>{if(Array.from(event.dataTransfer.types).some((type:string)=>type==='Files'||type==='application/x-metaontic-port'))event.preventDefault();},
    onDrop:event=>{event.preventDefault();event.stopPropagation();handlers.current.dropOnNode(event,node.id,position);},
  },[
    h('button',{type:'button',className:'mov-flow-node-title',onPointerDown:event=>handlers.current.startPointer(event,node),onClick:event=>{if(!event.detail)handlers.current.select(node.id);}},
      [icon(definition.icon),h('strong',null,simpleMode?(({text:'创作想法',image:'参考素材',video:'参考素材','generate-image':'图片制作',confirm:'视频制作',generate:'视频制作',output:'作品交付'} as Record<string,string>)[node.type]||node.name):node.name)]),
    h('button',{type:'button',className:'mov-flow-node-more','aria-label':`更多操作：${node.name}`,title:'更多操作',onPointerDown:(event:any)=>event.stopPropagation(),onClick:(event:any)=>handlers.current.contextNode(event,node.id)},'⋯'),
    h('small',null,`${status}${elapsed!==undefined?` · ${elapsed} ms`:''}`),
    h('div',{className:'mov-flow-node-content'},[
      node.type==='text'?h(InlineText,{value:node.config.value,label:'创作想法',onCommit:(value:string)=>handlers.current.commitInline(node.id,'value',value)}):null,
      node.type==='generate'?h('div',{className:'mov-flow-generation-config'},[
        (runState?.outputs?.artifact?.url||runState?.outputs?.artifact?.path)?h('div',{className:'mov-flow-media-preview'},h('video',{src:runState.outputs.artifact.path?`/api/file?path=${encodeURIComponent(runState.outputs.artifact.path)}`:runState.outputs.artifact.url,controls:true,preload:'none',title:'生成视频预览',onPointerDown:(event:any)=>event.stopPropagation(),onKeyDown:(event:any)=>event.stopPropagation()})):
          h('div',{className:'mov-flow-media-placeholder','aria-label':'生成完成后，视频会显示在这里'},[icon('video'),h('span',null,runState?.status==='RUNNING'?'视频正在制作，完成后会显示在这里':runState?.status==='FAILED'?'视频制作失败，请查看运行详情':'视频完成后会显示在这里')]),
        h('div',{className:'mov-flow-prompt'},h(InlineText,{value:node.config.prompt||'',label:'视频描述',onCommit:(value:string)=>handlers.current.changeVideoPrompt(node.id,value)})),
        h('div',{className:'mov-flow-reference'},[
          h('div',{className:'mov-flow-model-row','aria-label':'当前视频模型'},[h('strong',{title:String(capabilities?.model||'未配置')},videoModelLabel(capabilities?.model)),capabilities?.maxSeconds?h('small',null,`最长 ${capabilities.maxSeconds} 秒`):null]),
          capabilities?.video?.reference_image_supported===true?h('div',{className:'mov-flow-reference-inner'},[
            imageReferenceLabel?h('small',{title:promptSourceLabel||imageReferenceLabel},`参考图片 · ${imageReferenceLabel}`):h('small',null,'可选参考图片'),
            h(AssetChooser,{key:`${node.id}-reference-image`,workspace,kind:'image',hasAsset:Boolean(imageReferenceLabel),onChange:(asset:string)=>handlers.current.attachReferenceImage(node.id,asset)}),
          ]):h('small',null,'当前模型未声明支持图片参考。'),
        ]),
        h('div',{className:'mov-flow-parameter-strip','aria-label':'常用视频参数'},[
          h('label',null,['时长',h('input',{className:'mov-ws-input',type:'number',min:4,max:capabilities?.maxSeconds||30,value:node.config.duration,'aria-label':'视频时长（秒）',onPointerDown:(event:any)=>event.stopPropagation(),onChange:(event:any)=>handlers.current.changeConfig(node.id,'duration',Number(event.target.value))}),h('span',null,'秒')]),
          h('label',null,['画幅',h('select',{className:'mov-ws-select','aria-label':'视频画幅',value:node.config.ratio,onPointerDown:(event:any)=>event.stopPropagation(),onChange:(event:any)=>handlers.current.changeConfig(node.id,'ratio',event.target.value)},['9:16','16:9'].map(value=>h('option',{key:value},value)))]),
          h('label',null,['清晰度',h('select',{className:'mov-ws-select','aria-label':'视频清晰度',value:node.config.resolution,onPointerDown:(event:any)=>event.stopPropagation(),onChange:(event:any)=>handlers.current.changeConfig(node.id,'resolution',event.target.value)},['480p','720p'].map(value=>h('option',{key:value},value)))]),
          capabilities?.video?.native_audio_supported===true?h('label',{className:'mov-flow-audio-toggle'},[h('input',{type:'checkbox',checked:Boolean(node.config.audio),'aria-label':'生成原生音频',onPointerDown:(event:any)=>event.stopPropagation(),onChange:(event:any)=>handlers.current.changeConfig(node.id,'audio',event.target.checked)}),'原生音频']):null,
        ]),
        h('button',{type:'button',className:'mov-wb-button mov-ws-primary mov-flow-generation-primary',disabled:['RUNNING','PENDING','WAITING_CONFIRMATION','WAITING_HOST'].includes(runState?.status),onPointerDown:(event:any)=>event.stopPropagation(),onClick:()=>handlers.current.runNode(node.id)},runState?.status==='RUNNING'||runState?.status==='PENDING'?'正在制作…':runState?.status==='WAITING_CONFIRMATION'?'等待费用确认':runState?.status==='WAITING_HOST'?'等待继续生成':runState?.status==='FAILED'?'重新尝试':runState?.status==='SUCCEEDED'||runState?.status==='REUSED'?'重新生成视频':'生成视频'),
      ]):null,
      node.type==='generate-image'?h('div',{className:'mov-flow-generation-config'},[
        h(InlineText,{value:node.config.manualInput||'',label:'角色图片描述',onCommit:(value:string)=>handlers.current.changeConfig(node.id,'manualInput',value)}),
        h('label',null,['画面风格',h('input',{className:'mov-ws-input',value:node.config.style||'',onPointerDown:(event:any)=>event.stopPropagation(),onChange:(event:any)=>handlers.current.changeConfig(node.id,'style',event.target.value)})]),
        h('label',null,['角色外观',h('select',{className:'mov-ws-select',value:node.config.characterType||'stylized',onPointerDown:(event:any)=>event.stopPropagation(),onChange:(event:any)=>handlers.current.changeConfig(node.id,'characterType',event.target.value)},[
          h('option',{value:'stylized'},'风格化'),h('option',{value:'realistic'},'写实'),
        ])]),
      ]):null,
      ['image','video'].includes(node.type)&&simpleMode&&!inlineManagedImage?h(AssetChooser,{workspace,kind:node.type,hasAsset:Boolean(node.config.asset),onChange:(asset:string)=>handlers.current.changeConfig(node.id,'asset',asset)}):null,
      inlineManagedImage?h('small',null,'此素材由视频制作节点管理，可在那里替换或移除。'):null,
      ['creative','script','storyboard','prompt'].includes(node.type)?h('details',null,[h('summary',null,node.draftText!==undefined?'编辑中的创作稿':runState?.outputs?.[node.type]?'查看并编辑创作产物':'节点创作设置'),
        h(InlineText,{value:node.config.manualInput||'',label:'独立运行输入（上游连接时默认优先使用上游）',onCommit:(value:string)=>handlers.current.changeConfig(node.id,'manualInput',value)}),
        h(InlineText,{value:node.draftText??runState?.outputs?.[node.type]??'',label:node.draftText!==undefined?'手动修改稿':'手动编辑产物',onCommit:(value:string)=>handlers.current.commitInline(node.id,'draftText',value)}),
        node.draftText!==undefined?h('button',{type:'button',className:'mov-wb-button',onClick:()=>handlers.current.clearDraft(node.id)},'清除手动稿，恢复 AI 生成'):null]):null,
      node.type==='image'&&runState?.outputs?.image?h('img',{src:typeof runState.outputs.image==='string'?runState.outputs.image:`/api/file?path=${encodeURIComponent(runState.outputs.image.path)}`,alt:'参考图片预览',loading:'lazy',draggable:true,onDragStart:event=>handlers.current.dragOutput(event,node.id,'image')}):null,
      node.type==='video'&&node.config.url?h(LazyVideo,{src:node.config.url,label:'参考视频'}):null,
      node.type==='generate-image'&&runState?.outputs?.image?h('img',{src:typeof runState.outputs.image==='string'?runState.outputs.image:`/api/file?path=${encodeURIComponent(runState.outputs.image.path)}`,alt:'图片生成结果',loading:'lazy',draggable:true,onDragStart:event=>handlers.current.dragOutput(event,node.id,'image')}):null,
      node.type==='output'&&(runState?.outputs?.artifact?.url||runState?.outputs?.artifact?.path)?h(LazyVideo,{src:runState.outputs.artifact.path?`/api/file?path=${encodeURIComponent(runState.outputs.artifact.path)}`:runState.outputs.artifact.url,label:'生成视频'}):null,
      node.type==='generate'&&history?.length>1?h('label',null,['历史视频',h('select',{className:'mov-ws-select',value:currentResultId||'',onPointerDown:(event:any)=>event.stopPropagation(),onChange:(event:any)=>handlers.current.selectResult(node.id,event.target.value)},history.map((item:any)=>h('option',{key:item.resultId,value:item.resultId},`${new Date(item.createdAt).toLocaleString()} · ${item.model||'模型未知'}`))) ]):null,
      node.type==='generate'&&history?.length?h('button',{type:'button',className:'mov-wb-button',onClick:()=>handlers.current.createVideoBranch(node.id,currentResultId)},'以当前版本配置创建分支'):null,
      ['text','image','generate-image'].includes(node.type)&&runState?.status==='SUCCEEDED'?h('button',{type:'button',className:'mov-wb-button',onClick:()=>handlers.current.createVideoFrom(node.id)},node.type==='text'?'用这段文字创建视频':'用此图片创建视频'):null,
      node.type==='generate'&&(runState?.outputs?.artifact?.url||runState?.outputs?.artifact?.path)?h('div',{className:'mov-flow-actions'},[
        h('a',{href:runState.outputs.artifact.path?`/api/file?path=${encodeURIComponent(runState.outputs.artifact.path)}`:runState.outputs.artifact.url,target:'_blank',rel:'noreferrer',download:true},'下载视频'),
        h('button',{type:'button',className:'mov-wb-button',disabled:!safeMediaUrl(String(runState.outputs.artifact.url||'')),onClick:()=>handlers.current.createVideoFrom(node.id)},'以此视频为参考继续创作'),
      ]):null,
      node.type==='generate'&&approvalState?.status==='WAITING_CONFIRMATION'?h('div',{className:'mov-flow-actions'},[
        h('p',null,`生成方案待确认 · ${approvalState.outputs?.approval?.model||'模型未知'} · ${approvalState.outputs?.approval?.settings?.duration||node.config.duration} 秒 · ${approvalState.outputs?.approval?.settings?.ratio||node.config.ratio} · ${approvalState.outputs?.approval?.cost===null||approvalState.outputs?.approval?.cost===undefined?'费用未知':`约 ¥${approvalState.outputs.approval.cost}`}`),
        h('button',{type:'button',className:'mov-wb-button',onClick:()=>handlers.current.confirmMedia(approvalNodeId)},'确认生成方案'),
      ]):null,
      node.type==='generate'&&runState?.status==='WAITING_HOST'?h('button',{type:'button',className:'mov-wb-button',onClick:()=>handlers.current.handoff(node.id)},'继续到 DSH 确认与生成'):null,
      ['creative','script','storyboard','prompt','generate-image'].includes(node.type)&&!['WAITING_CONFIRMATION','WAITING_HOST','RUNNING'].includes(runState?.status)?h('button',{type:'button',className:'mov-wb-button',onClick:()=>handlers.current.runNode(node.id)},
        runState?.status==='SUCCEEDED'||runState?.status==='REUSED'?'重新生成此节点':({creative:'完善创意',script:'生成剧本',storyboard:'设计分镜',prompt:'优化提示词','generate-image':'生成图片',generate:'开始生成视频'} as Record<string,string>)[node.type]):null,
      node.type==='text'&&simpleMode?h('div',{className:'mov-flow-actions'},[h('button',{type:'button',className:'mov-wb-button',onClick:()=>handlers.current.addDirectorAfter(node.id)},'添加 AI 导演')]):null,
    ]),
    h('div',{className:'mov-flow-ports'},[
      h('div',null,definition.inputPorts.map((input:any)=>h('button',{key:input.id,type:'button',className:'mov-flow-port','data-type':input.dataType,'data-connected':connectedInputs.includes(input.id),title:`${connectedInputs.includes(input.id)?'已连接。':''}可接收：${portTypeNames[input.dataType]||input.name}`,'data-compatible':activeDataType===input.dataType,
        onClick:()=>handlers.current.connect(node.id,input.id),onDragOver:event=>{if(activeDataType===input.dataType)event.preventDefault();},onDrop:event=>handlers.current.dropOnPort(event,node.id,input.id)},input.name))),
      h('div',null,definition.outputPorts.map((output:any)=>h('button',{key:output.id,type:'button',className:'mov-flow-port','data-type':output.dataType,'data-connected':connectedOutputs.includes(output.id),title:`${connectedOutputs.includes(output.id)?'已连接。':''}拖出后可传递：${portTypeNames[output.dataType]||output.name}`,
        draggable:true,'aria-pressed':activePort===output.id,onDragStart:event=>handlers.current.dragOutput(event,node.id,output.id),onClick:()=>handlers.current.setPort({node:node.id,id:output.id})},output.name))),
    ]),
    h('button',{type:'button',className:'mov-flow-node-resize','aria-label':`调整节点大小：${node.name}`,title:'拖动调整大小',onPointerDown:(event:any)=>handlers.current.startResize(event,node)},null),
  ]));
  const CompositeCard=React.memo(({composite,inputs,outputs,status,summary,handlers}:any)=>h('article',{className:'mov-flow-composite',style:{left:composite.position.x,top:composite.position.y},'aria-label':'AI 导演组合节点'},[
    h('div',{className:'mov-flow-node-title'},[icon('spark'),h('strong',null,'AI 导演')]),h('small',null,status),
    h('p',null,summary||'创意策划 · 剧本 · 分镜 · 提示词，复用现有创作节点和执行结果。'),
    h('div',{className:'mov-flow-actions'},[h('button',{type:'button',className:'mov-wb-button',onClick:()=>handlers.current.toggleComposite(composite.id)},composite.collapsed?'展开内部流程':'折叠内部流程'),
      h('button',{type:'button',className:'mov-wb-button',onClick:()=>handlers.current.runComposite(composite.memberNodeIds.at(-1))},'执行到提示词')]),
    h('div',{className:'mov-flow-ports'},[
      h('div',null,inputs.map((port:any)=>h('button',{key:port.key,type:'button',className:'mov-flow-port',title:`可接收：${portTypeNames[port.dataType]||port.name}`,onClick:()=>handlers.current.connect(port.node,port.id)},port.name))),
      h('div',null,outputs.map((port:any)=>h('button',{key:port.key,type:'button',className:'mov-flow-port',title:`可传递：${portTypeNames[port.dataType]||port.name}`,'aria-pressed':handlers.current.getActivePort(port.node,port.id),onClick:()=>handlers.current.setPort({node:port.node,id:port.id})},port.name))),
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
    const [port,setPort]=React.useState(null as {node:string;id:string}|null);
    const [issue,setIssue]=React.useState('');
    const [notice,setNotice]=React.useState('');
    const [busy,setBusy]=React.useState(false);
    const [properties,setProperties]=React.useState(false);
    const [canvasTool,setCanvasTool]=React.useState('select' as 'select'|'pan');
    const [logs,setLogs]=React.useState(false);
    const [run,setRun]=React.useState(null as WorkflowRun|null);
    const [runs,setRuns]=React.useState([] as any[]);
    const [capabilities,setCapabilities]=React.useState(null);
    const [taskId,setTaskId]=React.useState('');
    const [inspectorTab,setInspectorTab]=React.useState('配置');
    const [compareId,setCompareId]=React.useState('');
    const [snapshotOnly,setSnapshotOnly]=React.useState(false);
    const [simpleMode,setSimpleMode]=React.useState(true);
    const [globalOpen,setGlobalOpen]=React.useState(false);
    const [assistantOpen,setAssistantOpen]=React.useState(true);
    const [minimapOpen,setMinimapOpen]=React.useState(false);
    const [composerType,setComposerType]=React.useState('video');
    const [composerText,setComposerText]=React.useState('');
    const [composerFile,setComposerFile]=React.useState(null as File|null);
    const composerFilePicker=React.useRef(null);
    const [startFile,setStartFile]=React.useState(null as File|null);
    const startFilePicker=React.useRef(null);
    const [creativePlan,setCreativePlan]=React.useState(null as CreativePlan|null);
    const [pickerOpen,setPickerOpen]=React.useState(false);
    const [pickerQuery,setPickerQuery]=React.useState('');
    const [pickerIndex,setPickerIndex]=React.useState(0);
    const [pickerAt,setPickerAt]=React.useState(null as {world:{x:number;y:number};screen:{x:number;y:number}}|null);
    const [pendingConnection,setPendingConnection]=React.useState(null as {node:string;id:string}|null);
    const [recentTypes,setRecentTypes]=React.useState([] as string[]);
    const [contextMenu,setContextMenu]=React.useState(null as {nodeId:string;x:number;y:number}|null);
    const [edgeInsert,setEdgeInsert]=React.useState(null as string|null);
    const [dragPositions,setDragPositions]=React.useState(null as Record<string,WorkflowNode['position']>|null);
    const [box,setBox]=React.useState(null as {x:number;y:number;right:number;bottom:number}|null);
    const picker=React.useRef(null);
    const mediaPicker=React.useRef(null);
    const nodeSearch=React.useRef(null);
    const board=React.useRef(null);
    const gesture=React.useRef(null);
    const spacePressed=React.useRef(false);
    const nodeClipboard=React.useRef(null as {nodes:WorkflowNode[];edges:WorkflowEdge[]}|null);
    const nodeHandlers=React.useRef({});
    const keyboardHandlers=React.useRef(null as Record<string,((event:any)=>void)>|null);
    const latestDoc=React.useRef(doc);
    latestDoc.current=doc;
    const savedRef=React.useRef(saved);
    savedRef.current=saved;
    const autosaveTimer=React.useRef(null);
    const autosaving=React.useRef(false);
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
      latestDoc.current=value;savedRef.current=value;
      setDoc(value);setSaved(value);setSelected([]);setPort(null);setPast([]);setFuture([]);setRun(null);setRuns([]);setTaskId('');setSnapshotOnly(false);lastStart.current=null;
      setSimpleMode(quickCompatible(value));setProperties(false);
      const rows=await request('runs',{id:value.id});setRuns(rows);
      if(rows.length)setRun(await request('readRun',{runId:rows[0].id}));
    };
    const persistDefinition=async(source:WorkflowDefinition)=>{
      const value=await request('save',{definition:source});savedRef.current=value;setSaved(value);
      if(latestDoc.current===source){latestDoc.current=value;setDoc(value);setNotice('已自动保存');}
      else if(latestDoc.current?.id===source.id&&latestDoc.current.revision===source.revision){
        const advanced={...latestDoc.current,revision:value.revision,updatedAt:value.updatedAt};latestDoc.current=advanced;setDoc(advanced);
      }
      await refresh();return value;
    };
    const save=async ()=>{
      const source=latestDoc.current;if(!source||source===savedRef.current)return source;
      const value=await persistDefinition(source);setNotice('已保存');return value;
    };
    const scheduleAutosave=()=>{
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current=setTimeout(async()=>{
        const source=latestDoc.current;
        if(!source||source===savedRef.current)return;
        if(autosaving.current||isBusy.current){scheduleAutosave();return;}
        autosaving.current=true;setNotice('自动保存中…');
        try{await persistDefinition(source);}catch{setNotice('自动保存失败，请检查连接后手动保存。');}
        finally{autosaving.current=false;}
      },650);
    };
    React.useEffect(()=>()=>clearTimeout(autosaveTimer.current),[]);
    React.useEffect(()=>{if(pickerOpen)nodeSearch.current?.focus();},[pickerOpen]);
    React.useEffect(()=>{
      const dispatch=(name:string)=>(event:any)=>keyboardHandlers.current?.[name]?.(event);
      const keydown=dispatch('keydown'),keyup=dispatch('keyup'),blur=dispatch('blur'),paste=dispatch('paste');
      window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);window.addEventListener('blur',blur);window.addEventListener('paste',paste);
      return()=>{window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',blur);window.removeEventListener('paste',paste);};
    },[]);
    const recordChange=(previous:WorkflowDefinition,next:WorkflowDefinition)=>{
      setPast((items:WorkflowDefinition[])=>[...items.slice(-49),previous]);setFuture([]);latestDoc.current=next;setDoc(next);setIssue('');setNotice('自动保存待处理…');scheduleAutosave();
    };
    const change=(next:WorkflowDefinition)=>{if(!doc||busy)return;recordChange(doc,next);};
    const changeViewport=(viewport:WorkflowDefinition['viewport'])=>{
      const previous=latestDoc.current;if(!previous)return;
      const next={...previous,viewport};latestDoc.current=next;setDoc(next);setNotice('自动保存待处理…');scheduleAutosave();
    };
    const replace=(id:string, update:Partial<WorkflowNode>)=>change({...doc,nodes:doc.nodes.map(node=>node.id===id?{...node,...update}:node)});
    const undo=(redo:boolean)=>{
      const stack=redo?future:past;
      if(!stack.length)return;
      const previous=stack.at(-1);
      (redo?setFuture:setPast)(stack.slice(0,-1));
      (redo?setPast:setFuture)((items:WorkflowDefinition[])=>[...items,doc]);
      const restored={...previous,revision:doc.revision};latestDoc.current=restored;setDoc(restored);setSelected([]);setPort(null);scheduleAutosave();
    };
    const add=(type:string,position?:{x:number;y:number},initialConfig?:Record<string,unknown>)=>{
      if(doc.nodes.length>=100){setIssue('最多可添加 100 个节点。');return;}
      const node=newNode(type,position||pickerAt?.world||{x:40+(doc.nodes.length%4)*250,y:55+Math.floor(doc.nodes.length/4)*170});
      if(initialConfig)node.config={...node.config,...initialConfig as WorkflowNode['config']};
      if(['confirm','generate'].includes(type))for(const field of ['duration','ratio','resolution','audio'])node.config[field]=doc.globalSettings?.[field]??node.config[field];
      if(Object.hasOwn(node.config,'style')){node.config.style=doc.globalSettings?.style||'';node.overrides=[];}
      const edges:WorkflowEdge[]=[];
      if(pendingConnection){
        const source=doc.nodes.find(item=>item.id===pendingConnection.node),out=source&&NODE_REGISTRY.get(source.type).outputPorts.find(item=>item.id===pendingConnection.id);
        const input=NODE_REGISTRY.get(type).inputPorts.find(item=>item.dataType===out?.dataType);
        if(!source||!out||!input){setIssue(`「${NODE_REGISTRY.get(type).name}」没有与所选端口兼容的输入。`);return;}
        edges.push({id:uid(),source:source.id,sourceHandle:out.id,target:node.id,targetHandle:input.id});
      }
      try{const next={...doc,nodes:[...doc.nodes,node],edges:[...doc.edges,...edges]};parseDefinition(next);change(next);setSelected([node.id]);setRecentTypes(types=>[type,...types.filter(item=>item!==type)].slice(0,6));}
      catch(error){setIssue(error.message);return;}
      setPickerOpen(false);setContextMenu(null);setPendingConnection(null);setPickerAt(null);
    };
    const addDirector=(position?:{x:number;y:number},sourceId?:string)=>{
      if(doc.nodes.length+4>100){setIssue('节点数量达到上限。');return;}
      const origin=position||{x:120+(doc.nodes.length%3)*260,y:100+Math.floor(doc.nodes.length/3)*180};
      const types=['creative','script','storyboard','prompt'];
      const members=types.map((type,index)=>{
        const node=newNode(type,{x:origin.x+20+index*270,y:origin.y+34});node.config.style=doc.globalSettings?.style||'';node.overrides=[];return node;
      });
      const edges:WorkflowEdge[]=[];
      for(let index=0;index<members.length-1;index++){
        const output=NODE_REGISTRY.get(members[index].type).outputPorts[0];
        const input=NODE_REGISTRY.get(members[index+1].type).inputPorts.find(item=>item.dataType===output.dataType)!;
        edges.push({id:uid(),source:members[index].id,sourceHandle:output.id,target:members[index+1].id,targetHandle:input.id});
      }
      const group={id:uid(),type:'ai-director' as const,name:'AI 导演',memberNodeIds:members.map(node=>node.id),position:origin,collapsed:true};
      if(sourceId){const source=doc.nodes.find(node=>node.id===sourceId);const out=source&&NODE_REGISTRY.get(source.type).outputPorts.find(item=>item.dataType==='TEXT');
        const input=NODE_REGISTRY.get('creative').inputPorts.find(item=>item.dataType==='TEXT');if(source&&out&&input)edges.push({id:uid(),source:source.id,sourceHandle:out.id,target:members[0].id,targetHandle:input.id});}
      const next={...doc,nodes:[...doc.nodes,...members],edges:[...doc.edges,...edges],composites:[...(doc.composites||[]),group]};
      try{parseDefinition(next);change(next);setSelected([members.at(-1).id]);setProperties(true);}catch(error){setIssue(error.message);}
    };
    const addBusinessVideo=(position?:{x:number;y:number})=>{
      if(doc.nodes.length+1>100){setIssue('节点数量达到上限。');return;}
      const origin=position||{x:120+(doc.nodes.length%3)*260,y:100+Math.floor(doc.nodes.length/3)*180};
      const generateNode=newNode('generate',origin);for(const field of ['duration','ratio','resolution','audio'])generateNode.config[field]=doc.globalSettings?.[field]??generateNode.config[field];
      const edges:WorkflowEdge[]=[];
      if(port){const source=doc.nodes.find(node=>node.id===port.node);const out=source&&NODE_REGISTRY.get(source.type).outputPorts.find(item=>item.id===port.id);
        const input=NODE_REGISTRY.get('generate').inputPorts.find(item=>item.dataType===out?.dataType&&['text','prompt','image','reference'].includes(item.id));if(source&&out&&input)edges.push({id:uid(),source:source.id,sourceHandle:out.id,target:generateNode.id,targetHandle:input.id});}
      change({...doc,nodes:[...doc.nodes,generateNode],edges:[...doc.edges,...edges]});setSelected([generateNode.id]);setProperties(true);
    };
    const addDroppedFiles=(files:File[],position:{x:number;y:number},targetId?:string)=>command(async()=>{
      const base=latestDoc.current;if(!base)throw Error('当前没有打开的创作流程。');
      if(!files.length)return;
      if(targetId&&files.length>1)throw Error('一次只能将一个素材放入节点；多张素材请拖到画布空白处。');
      if(base.nodes.length+files.length>100)throw Error('素材数量超过画布节点上限。');
      if(!workspace)throw Error('当前工作区未提供素材存储，无法导入本地文件。');
      const unsupported=files.find(file=>!(file.type.startsWith('image/')||file.type.startsWith('video/')||/\.(png|jpe?g|gif|webp|mp4|mov|webm)$/i.test(file.name)));
      if(unsupported)throw Error(`「${unsupported.name}」格式不支持。可导入 PNG、JPG、GIF、WebP、MP4、MOV 或 WebM。`);
      const oversized=files.find(file=>file.size>250*1024*1024);if(oversized)throw Error(`「${oversized.name}」超过 250 MB，请先压缩后再导入。`);
      if(targetId){
        const file=files[0],kind=file.type.startsWith('image/')||/\.(png|jpe?g|gif|webp)$/i.test(file.name)?'image':'video';
        const target=base.nodes.find(item=>item.id===targetId),output=NODE_REGISTRY.get(kind).outputPorts[0];
        if(!target||!NODE_REGISTRY.get(target.type).inputPorts.some(item=>item.dataType===output.dataType))
          throw Error(`「${target?.name||'目标节点'}」没有兼容的${kind==='image'?'图片':'视频'}输入端口。`);
      }
      const nodes:WorkflowNode[]=[],edges:WorkflowEdge[]=[],failures:string[]=[];
      for(let index=0;index<files.length;index++){
        const file=files[index];
        try{
          const response=await fetch(`/metaontic-video/assets?project=${encodeURIComponent(workspace)}&name=${encodeURIComponent(file.name)}`,{method:'POST',headers:{'content-type':'application/octet-stream'},body:file});
          const uploaded=await response.json().catch(()=>null);if(!response.ok||!uploaded?.asset?.id)throw Error(uploaded?.error||'素材上传失败。');
          const reference=await request('asset',{workspace,assetId:uploaded.asset.id});
          const kind=reference.kind==='image'?'image':'video',nodePosition={x:position.x+(index%3)*250,y:position.y+Math.floor(index/3)*180};
          const node=newNode(kind,nodePosition);node.config.asset=reference.id;nodes.push(node);
          if(targetId){
            const target=base.nodes.find(item=>item.id===targetId),output=NODE_REGISTRY.get(kind).outputPorts[0];
            const input=target&&NODE_REGISTRY.get(target.type).inputPorts.find(item=>item.dataType===output.dataType);
            edges.push({id:uid(),source:node.id,sourceHandle:output.id,target:target.id,targetHandle:input.id});
          }
        }catch(error){failures.push(`${file.name}：${error.message||'导入失败'}`);}
      }
      if(!nodes.length)throw Error(failures[0]||'素材导入失败。');
      const next=parseDefinition({...base,nodes:[...base.nodes,...nodes],edges:[...base.edges,...edges]});
      recordChange(base,next);setSelected([targetId||nodes[0].id]);setProperties(Boolean(targetId));setNotice(`已导入 ${nodes.length} 个素材节点。还没有开始生成。`);
      if(failures.length)setIssue(`部分素材没有导入：${failures.join('；')}`);
    });
    const createVideoFrom=(sourceId:string)=>{
      const source=doc.nodes.find(node=>node.id===sourceId);if(!source)return;
      if(doc.nodes.length>=99){setIssue('节点数量达到上限。');return;}
      const target=newNode('generate',{x:source.position.x+nodeWidth(source)+45,y:source.position.y});
      for(const field of ['duration','ratio','resolution','audio'])target.config[field]=doc.globalSettings?.[field]??target.config[field];
      let from=source,handle=NODE_REGISTRY.get(source.type).outputPorts[0];
      if(source.type==='generate'){
        const selected=run?.results?.find((item:any)=>item.nodeId===source.id&&item.resultId===run.currentResults?.[source.id]);
        const url=selected?.outputs?.artifact?.url||run?.states[source.id]?.outputs?.artifact?.url;
        if(!safeMediaUrl(String(url||''))){setIssue('当前视频结果没有可作为参考素材的安全 URL。');return;}
        from=newNode('video',{x:source.position.x+nodeWidth(source)+25,y:source.position.y});from.config.url=url;from.config.purpose='动作';
        handle=NODE_REGISTRY.get('video').outputPorts.find(port=>port.dataType==='VIDEO_ASSET');
        target.config.prompt=source.config.prompt||selected?.outputs?.approval?.prompt||run?.states[source.id]?.outputs?.approval?.prompt||'';
      }
      const input=NODE_REGISTRY.get('generate').inputPorts.find(port=>port.dataType===handle?.dataType&&['text','prompt','image','reference'].includes(port.id));
      const nodes=from===source?[target]:[from,target];
      const edge=handle&&input?{id:uid(),source:from.id,sourceHandle:handle.id,target:target.id,targetHandle:input.id}:null;
      const next={...doc,nodes:[...doc.nodes,...nodes],edges:edge?[...doc.edges,edge]:doc.edges};
      try{parseDefinition(next);change(next);setSelected([target.id]);setProperties(true);setNotice('已准备好后续视频步骤。检查描述和素材后，点击“开始创作”继续。');}catch(error){setIssue(error.message);}
    };
    const createVideoBranch=(sourceId:string,resultId?:string)=>{
      const source=doc.nodes.find(node=>node.id===sourceId);if(!source||source.type!=='generate')return;
      if(doc.nodes.length>=100){setIssue('画布节点数量已达上限。');return;}
      const result=run?.results?.find((item:any)=>item.nodeId===sourceId&&item.resultId===resultId);
      const approval=result?.outputs?.approval;
      const branch:WorkflowNode=newNode('generate',{x:source.position.x+nodeWidth(source)+42,y:source.position.y+72});
      branch.name=`${source.name}（新方向）`.slice(0,120);
      branch.config={...source.config,...(approval?.settings||{}),prompt:approval?.prompt||source.config.prompt||''};
      branch.overrides=[...(source.overrides||[])];
      branch.inputSources={...(source.inputSources||{}),text:'manual',prompt:'manual'};
      branch.fixedInputs={...(source.fixedInputs||{})};
      const edges=doc.edges.filter(edge=>edge.target===sourceId&&edge.targetHandle!=='approval').map(edge=>({...edge,id:uid(),target:branch.id}));
      const next={...doc,nodes:[...doc.nodes,branch],edges:[...doc.edges,...edges]};
      try{change(parseDefinition(next));setSelected([branch.id]);setNotice('已按所选版本的描述和参数创建独立分支。新分支尚未运行，生成前仍需重新确认费用。');}
      catch(error){setIssue(error.message);}
    };
    const attachReferenceImage=(targetId:string,assetId:string)=>{
      const target=doc.nodes.find(node=>node.id===targetId);if(!target||target.type!=='generate')return;
      const imageInput=NODE_REGISTRY.get(target.type).inputPorts.find(port=>port.id==='image'&&port.dataType==='IMAGE_ASSET');
      if(!imageInput){setIssue('当前视频节点不支持参考图片。');return;}
      const baseEdges=doc.edges.filter(edge=>edge.target!==targetId||edge.targetHandle!==imageInput.id);
      const baseNodes=doc.nodes;
      if(!assetId){
        try{change(parseDefinition({...doc,nodes:baseNodes.map(node=>node.id===targetId?{...node,fixedInputs:Object.fromEntries(Object.entries(node.fixedInputs||{}).filter(([handle])=>handle!==imageInput.id))}:node),edges:baseEdges}));setNotice('已移除参考图片；原始素材仍保留在素材库。');}
        catch(error){setIssue(error.message);}return;
      }
      if(doc.nodes.length>=100){setIssue('画布节点数量已达上限，无法添加参考素材。');return;}
      const source=newNode('image',{x:target.position.x-nodeWidth(target)-36,y:target.position.y});source.config.asset=assetId;source.config.purpose='动作';
      const output=NODE_REGISTRY.get(source.type).outputPorts.find(port=>port.dataType===imageInput.dataType);
      if(!output){setIssue('找不到可连接的图片输出。');return;}
      const edge={id:uid(),source:source.id,sourceHandle:output.id,target:target.id,targetHandle:imageInput.id};
      const next={...doc,nodes:[...baseNodes,source],edges:[...baseEdges,edge]};
      try{change(parseDefinition(next));setSelected([target.id]);setNotice('参考图片已关联。点击“开始生成视频”后会先准备素材，再展示费用确认。');}
      catch(error){setIssue(error.message);}
    };
    const addBusiness=(kind:string,position?:{x:number;y:number})=>{
      if(kind==='ai-director'){addDirector(position);return;}
      if(kind==='video-maker'){addBusinessVideo(position);return;}
      const type=kind==='idea'?'text':kind==='reference-image'?'image':kind==='reference-video'?'video':kind==='image-maker'?'generate-image':'output';
      add(type,position);
    };
    const submitComposer=()=>command(async()=>{
      const selectedNode=doc.nodes.find(node=>node.id===selected[0]);
      const selectedSource=selectedNode&&['image','video','generate-image'].includes(selectedNode.type)?selectedNode:undefined;
      const text=composerText.trim()||(!composerText.trim()&&selectedNode?.type==='text'?String(selectedNode.config.value||'').trim():'');
      const attachmentKind=composerFile?(composerFile.type.startsWith('image/')?'image':composerFile.type.startsWith('video/')?'video':undefined):undefined;
      if(composerFile&&!attachmentKind)throw Error('暂不支持此文件类型，请选择图片或视频。');
      const plan=planCreativeRequest({workflow:doc,request:text,preferredType:composerType as any,attachmentKind,
        sourceNodeType:selectedSource?.type||(selectedNode?.type==='text'&&!text?'text':undefined),videoCapability:capabilities?.video||null,
        modelAvailable:capabilities?Boolean(capabilities.model):undefined});
      setCreativePlan(plan);
      if(plan.status!=='READY')return;
      let assetId:string|undefined;
      if(composerFile){
        if(!workspace)throw Error('当前没有可用的工作区素材存储，未改动画布。');
        const response=await fetch(`/metaontic-video/assets?project=${encodeURIComponent(workspace)}&name=${encodeURIComponent(composerFile.name)}`,{method:'POST',headers:{'content-type':'application/octet-stream'},body:composerFile});
        const uploaded=await response.json();if(!response.ok)throw Error(uploaded?.error||'素材上传失败，画布未修改。');
        const reference=await request('asset',{workspace,assetId:uploaded.asset.id});
        if(reference.kind!==attachmentKind)throw Error('素材类型与规划不一致；文件已保存在素材库，但没有修改画布。');
        assetId=reference.id;
      }
      const rect=board.current?.getBoundingClientRect();
      const origin=creativePlanOrigin(doc,doc.viewport,{width:rect?.width||720,height:rect?.height||520},selectedSource?.id,plan.nodeSpecs.length);
      const built=buildCreativePlan(doc,plan,{origin,selectedSourceId:selectedSource?.id,assetId});
      change(built.workflow);
      setSelected([built.focusNodeId]);setProperties(false);setComposerText('');setComposerFile(null);
      const focus=built.workflow.nodes.find(node=>node.id===built.focusNodeId);
      if(rect&&focus){
        const zoom=doc.viewport.zoom||1;
        changeViewport({...doc.viewport,x:rect.width/2-(focus.position.x+116)*zoom,y:rect.height/2-(focus.position.y+100)*zoom});
      }
      setNotice('创作流程已准备并保存到当前画布。尚未运行任何 Agent 或媒体生成；开始生成时仍需确认费用。');
    });
    const sendToCreativeConversation=()=>{
      const message=composerText.trim();
      if(!message&&!composerFile){setIssue('先写一句创作想法，或添加参考素材。');return;}
      if(!startSession){setIssue('当前宿主没有提供视频创作对话入口。你仍可在此画布准备创作步骤。');return;}
      const selectedNode=doc.nodes.find(node=>node.id===selected[0]);
      const context=[
        '请协助用户完成视频创作。不要自动提交图片或视频生成任务；所有付费操作须由用户在工作流中确认。',
        `当前工作流：${doc.name}（${doc.id}，修订 ${doc.revision}）。`,
        selectedNode?`当前选中内容：${selectedNode.name}（${selectedNode.type}），配置摘要：${JSON.stringify(selectedNode.config).slice(0,1800)}。`:'当前未选中节点。',
        composerFile?`用户选择了参考素材文件：${composerFile.name}。该文件尚未上传；请提醒用户在画布中添加素材。`: '',
        `用户需求：${message||'请结合参考素材提出视频创作方案。'}`,
        '注意：此阶段从画布打开的是独立的 DSH 视频创作对话，不会自动修改当前画布。需要改画布时请明确说明并返回画布操作。',
      ].filter(Boolean).join('\n');
      try{startSession(context);setNotice('已打开 DSH 视频创作对话。当前画布会保留；对话内容不会自动改写画布。');}
      catch{setIssue('无法打开 DSH 视频创作对话，请稍后重试。');}
    };
    const connectFrom=(sourceId:string,sourceHandle:string,target:string,targetHandle:string)=>{
      const edge:WorkflowEdge={id:uid(),source:sourceId,sourceHandle,target,targetHandle};
      const next={...doc,nodes:doc.nodes.map(node=>node.id===target?{...node,fixedInputs:Object.fromEntries(Object.entries(node.fixedInputs||{}).filter(([id])=>id!==targetHandle))}:node),
        edges:[...doc.edges.filter(item=>item.target!==target||item.targetHandle!==targetHandle),edge]};
      try {parseDefinition(next);change(next);setPort(null);setNotice('创作步骤已连接。');} catch(error){setIssue(error.message);}
    };
    const connect=(target:string,targetHandle:string)=>{if(!port){setIssue('先从节点右侧选择一个输出端口，或直接拖动端口连线。');return;}connectFrom(port.node,port.id,target,targetHandle);};
    const dragOutput=(event:DragEvent,nodeId:string,handle:string)=>{
      setPort({node:nodeId,id:handle});event.dataTransfer?.setData('application/x-metaontic-port',JSON.stringify({node:nodeId,handle}));
      if(event.dataTransfer)event.dataTransfer.effectAllowed='link';
    };
    const dropOnPort=(event:DragEvent,targetId:string,targetHandle:string)=>{
      event.preventDefault();event.stopPropagation();
      const files=Array.from(event.dataTransfer?.files||[]);if(files.length){const target=doc.nodes.find(node=>node.id===targetId);void addDroppedFiles(files,{x:target?target.position.x-nodeWidth(target)-36:0,y:target?.position.y||0},targetId);return;}
      try{const value=JSON.parse(event.dataTransfer?.getData('application/x-metaontic-port')||'');if(value.node&&value.handle)connectFrom(value.node,value.handle,targetId,targetHandle);}
      catch{setIssue('无法识别拖入的节点产物。');}
    };
    const dropOnNode=(event:DragEvent,targetId:string,position:{x:number;y:number;width?:number})=>{
      const files=Array.from(event.dataTransfer?.files||[]);if(files.length){void addDroppedFiles(files,{x:position.x-(position.width||NODE_WIDTH)-36,y:position.y},targetId);return;}
      try{
        const value=JSON.parse(event.dataTransfer?.getData('application/x-metaontic-port')||'');
        const source=doc.nodes.find(node=>node.id===value.node),out=source&&NODE_REGISTRY.get(source.type).outputPorts.find(item=>item.id===value.handle);
        const target=doc.nodes.find(node=>node.id===targetId),input=target&&NODE_REGISTRY.get(target.type).inputPorts.find(item=>item.dataType===out?.dataType);
        if(!out||!input)throw Error(`该产物与「${target?.name||'目标节点'}」的输入类型不兼容。`);
        connectFrom(source.id,out.id,targetId,input.id);
      }catch(error){setIssue(error.message||'拖入的产物无法连接。');}
    };
    const addDirectorAfter=(sourceId:string)=>addDirector(undefined,sourceId);
    const toggleComposite=(id:string)=>{
      const group=doc.composites?.find(item=>item.id===id);if(group&&simpleMode&&group.collapsed){setSimpleMode(false);change({...doc,composites:(doc.composites||[]).map(item=>item.id===id?{...item,collapsed:false}:item)});return;}
      change({...doc,composites:(doc.composites||[]).map(item=>item.id===id?{...item,collapsed:!item.collapsed}:item)});
    };
    const runComposite=(nodeId:string)=>startMode('RUN_TO_NODE',nodeId);
    const activePort=(nodeId:string,portId:string)=>port?.node===nodeId&&port.id===portId;
    const commitInline=(nodeId:string,field:string,value:string)=>{
      const node=doc.nodes.find(item=>item.id===nodeId);if(!node)return;
      if(field==='value')replace(nodeId,{config:{...node.config,value}});else replace(nodeId,{draftText:value});
    };
    const clearDraft=(nodeId:string)=>{const node=doc.nodes.find(item=>item.id===nodeId);if(node){const {draftText,...rest}=node;replace(nodeId,rest);}};
    const insertOnEdge=(edgeId:string,type:string)=>{
      const edge=doc.edges.find(item=>item.id===edgeId),source=edge&&doc.nodes.find(item=>item.id===edge.source),target=edge&&doc.nodes.find(item=>item.id===edge.target);
      if(!edge||!source||!target)return;
      const sourcePort=NODE_REGISTRY.get(source.type)?.outputPorts.find(item=>item.id===edge.sourceHandle);
      const targetPort=NODE_REGISTRY.get(target.type)?.inputPorts.find(item=>item.id===edge.targetHandle);
      const definition=NODE_REGISTRY.get(type);if(!sourcePort||!targetPort||!definition)return;
      const out=definition.outputPorts.find(item=>item.dataType===targetPort.dataType),input=definition.inputPorts.find(item=>item.dataType===sourcePort.dataType);
      if(!out||!input){setIssue('该节点没有同时兼容上下游端口。');return;}
      const pos={x:(source.position.x+target.position.x)/2,y:(source.position.y+target.position.y)/2};
      const node=newNode(type,pos);if(Object.hasOwn(node.config,'style')){node.config.style=doc.globalSettings?.style||'';node.overrides=[];}
      const next={...doc,nodes:[...doc.nodes,node],edges:[...doc.edges.filter(item=>item.id!==edgeId),
        {id:uid(),source:edge.source,sourceHandle:edge.sourceHandle,target:node.id,targetHandle:input.id},
        {id:uid(),source:node.id,sourceHandle:out.id,target:edge.target,targetHandle:edge.targetHandle}]};
      try{parseDefinition(next);change(next);setEdgeInsert(null);setSelected([node.id]);setProperties(true);}catch(error){setIssue(error.message);}
    };
    const removeIds=(ids:Set<string>)=>{
      const removedEdges=doc.edges.filter(edge=>ids.has(edge.source)||ids.has(edge.target));
      change({...doc,nodes:doc.nodes.filter(node=>!ids.has(node.id)).map(node=>{
        const removedHandles=new Set(removedEdges.filter(edge=>edge.target===node.id).map(edge=>edge.targetHandle));
        return removedHandles.size?{...node,fixedInputs:Object.fromEntries(Object.entries(node.fixedInputs||{}).filter(([handle])=>!removedHandles.has(handle)))}:node;
      }),edges:doc.edges.filter(edge=>!ids.has(edge.source)&&!ids.has(edge.target))});
      setSelected([]);setPort(null);
    };
    const remove=()=>removeIds(new Set(selected));
    const copySelected=()=>{
      if(doc.nodes.length+selected.length>100){setIssue('最多可添加 100 个节点。');return;}
      nodeClipboard.current={nodes:structuredClone(doc.nodes.filter(node=>selected.includes(node.id))),edges:structuredClone(doc.edges.filter(edge=>selected.includes(edge.source)&&selected.includes(edge.target)))};
      pasteNodes();
    };
    const pasteNodes=()=>{
      const clip=nodeClipboard.current;if(!clip?.nodes.length)return;
      if(doc.nodes.length+clip.nodes.length>100){setIssue('节点数量达到上限。');return;}
      const copies=new Map<string,WorkflowNode>(clip.nodes.map(node=>[node.id,{...structuredClone(node),id:uid(),position:{x:node.position.x+35,y:node.position.y+35},fixedInputs:undefined}]));
      const edges=clip.edges.map(edge=>({...edge,id:uid(),source:copies.get(edge.source)?.id||edge.source,target:copies.get(edge.target)?.id||edge.target}));
      if(doc.edges.length+edges.length>200){setIssue('连接数量达到上限。');return;}
      const nodes=[...copies.values()];change({...doc,nodes:[...doc.nodes,...nodes],edges:[...doc.edges,...edges]});setSelected(nodes.map(node=>node.id));
    };
    const create=(name:string,id?:string)=>command(async()=>{
      const value=await request('save',{definition:newWorkflow(name,id)});await refresh();await open(value);
      const preferred=id==='quick'?'generate':id==='image'?'image':id==='professional'?'text':id==='image-video'?'generate-image':undefined;
      const focusNode=value.nodes.find(node=>node.type===preferred)||value.nodes.find(node=>['generate','generate-image','text','image'].includes(node.type));
      if(focusNode){setSelected([focusNode.id]);setProperties(false);setTimeout(()=>{
        const root=board.current?.querySelector(`[data-node-id="${focusNode.id}"]`);
        const field=focusNode.type==='image'?root?.querySelector('input[type="file"]'):root?.querySelector('textarea');
        field?.focus?.();
      },0);}
    });
    const createFromIdea=()=>command(async()=>{
      const requestText=composerText.trim();
      const kind=startFile?(startFile.type.startsWith('image/')?'image':startFile.type.startsWith('video/')?'video':undefined):undefined;
      if(startFile&&!kind)throw Error('请选择图片或视频素材。');
      if(startFile&&startFile.size>250*1024*1024)throw Error('素材超过 250 MB，请先压缩后再导入。');
      if((startFile||kind)&&!workspace)throw Error('当前工作区没有可用的本地素材存储，无法新建创作。');
      const base=newWorkflow(requestText.slice(0,48)||'新建创作');
      const plan=planCreativeRequest({workflow:base,request:requestText,preferredType:'video',attachmentKind:kind,
        videoCapability:capabilities?.video||null,modelAvailable:capabilities?Boolean(capabilities.model):undefined});
      let assetId:string|undefined;
      if(startFile&&kind){
        const response=await fetch(`/metaontic-video/assets?project=${encodeURIComponent(workspace)}&name=${encodeURIComponent(startFile.name)}`,{method:'POST',headers:{'content-type':'application/octet-stream'},body:startFile});
        const uploaded=await response.json().catch(()=>null);if(!response.ok||!uploaded?.asset?.id)throw Error(uploaded?.error||'素材上传失败，创作内容尚未保存。');
        const reference=await request('asset',{workspace,assetId:uploaded.asset.id});if(reference.kind!==kind)throw Error('素材类型校验失败，创作内容尚未保存。');assetId=reference.id;
      }
      let workflow:WorkflowDefinition=base;
      if(plan.status==='READY')workflow=buildCreativePlan(base,plan,{origin:{x:64,y:100},assetId}).workflow;
      else{
        const nodes:WorkflowNode[]=[];
        if(requestText){const idea=newNode('text',{x:64,y:100});idea.config.value=requestText;nodes.push(idea);}
        if(assetId&&kind){const media=newNode(kind,{x:64,y:requestText?330:100});media.config.asset=assetId;nodes.push(media);}
        workflow={...base,description:requestText,nodes};
      }
      const value=await request('save',{definition:parseDefinition(workflow)});await refresh();await open(value);
      const focus=value.nodes.find(node=>node.type==='generate')||value.nodes[0];if(focus)setSelected([focus.id]);
      setSelected(focus?[focus.id]:[]);setProperties(false);setCreativePlan(plan.status==='READY'?null:plan);
      setComposerText('');setStartFile(null);if(startFilePicker.current)startFilePicker.current.value='';
      setNotice(plan.status==='READY'?'已按你的想法准备创作步骤；尚未生成媒体。':plan.summary);
    });
    const importFile=event=>{
      const file=event.target.files?.[0];event.target.value='';
      if(file)void command(async()=>{
        if(file.size>512*1024)throw Error('JSON 文件过大。');
        const incoming=portableDefinition(parseDefinition(JSON.parse(await file.text())));
        const value=await request('save',{definition:{...clone(incoming),name:incoming.name}});await refresh();await open(value);
      });
    };
    const importControl=h('input',{hidden:true,type:'file',accept:'.json,application/json',ref:picker,onChange:importFile});
    const mediaControl=h('input',{hidden:true,type:'file',multiple:true,accept:'image/*,video/mp4,video/quicktime,video/webm',ref:mediaPicker,onChange:(event:any)=>{
      const files=Array.from(event.target.files||[]) as File[];event.target.value='';if(!files.length)return;
      const rect=board.current.getBoundingClientRect();void addDroppedFiles(files,point(rect.left+rect.width/2,rect.top+rect.height/2));
    }});
    const errors=issue?h('p',{className:'mov-flow-error',role:'alert'},issue):null;
    if(!doc){keyboardHandlers.current=null;return h('section',{className:'mov-flow mov-flow-home'},[
      h('style',null,style),importControl,
      h('header',{className:'mov-flow-home-head'},[h('div',null,[h('h2',null,'创作首页'),h('p',null,'写下想法，或添加素材；系统会为你准备合适的创作步骤。')])]),
      h('div',{className:'mov-flow-composer'},[
        h('label',{htmlFor:'mov-flow-home-idea'},'创作想法'),
        h('textarea',{id:'mov-flow-home-idea',className:'mov-ws-textarea',value:composerText,onChange:event=>setComposerText(event.target.value),placeholder:'告诉我你想制作什么视频，例如：黄昏时分，女孩在海边放风筝，镜头缓慢推进。','aria-label':'创作想法',rows:4}),
        h('input',{ref:startFilePicker,type:'file',accept:'image/*,video/mp4,video/quicktime,video/webm',hidden:true,onChange:event=>setStartFile(event.target.files?.[0]||null)}),
        h('div',{className:'mov-flow-actions'},[
          button(startFile?`已添加：${startFile.name}`:'添加参考素材',()=>startFilePicker.current?.click(),{'aria-label':'添加参考素材'}),
          startFile?button('移除',()=>{setStartFile(null);if(startFilePicker.current)startFilePicker.current.value='';}):null,
          button('新建创作',createFromIdea,{className:'mov-wb-button mov-ws-primary',disabled:busy}),
        ]),
        h('div',{className:'mov-flow-idea-suggestions','aria-label':'创作灵感'},[
          ...[
            ['剧情短片','想创作一部剧情短片，帮我设计故事和人物。'],
            ['让照片动起来','让这张照片中的主体自然地动起来。'],
            ['商品宣传','根据我提供的真实商品信息制作宣传视频。'],
          ].map(([label,value]:string[])=>button(label,()=>setComposerText(value),{key:label})),
        ]),
      ]),
      h('details',{className:'mov-flow-home-templates'},[h('summary',null,'使用模板'),h('div',{className:'mov-flow-actions'},[
        ...WORKFLOW_TEMPLATES.filter(item=>item.visible).map(item=>button(item.name,()=>create(item.name,item.id),{key:item.id,disabled:busy,title:item.description})),
        button('导入已有创作',()=>picker.current?.click(),{disabled:busy}),
      ])]),
      errors,
      h('h3',null,'继续之前的创作'),
      h('div',{className:'mov-flow-list'},loaded&&list.length===0?h('p',null,'还没有保存的创作。'):list.map((item:WorkflowDefinition)=>
        h('article',{key:item.id},[h('strong',null,item.name),h('div',{className:'mov-flow-actions'},[
          button('继续创作',()=>command(()=>open(item)),{disabled:busy}),
          button('复制',()=>command(async()=>{await request('save',{definition:clone(item)});await refresh();}),{disabled:busy}),
          button('导出',()=>exportDefinition(item)),
          button('删除',()=>{if(window.confirm(`删除「${item.name}」？历史运行将保留。`))void command(async()=>{await request('delete',{id:item.id,revision:item.revision});await refresh();});},{disabled:busy}),
        ])])),
      ),
    ]);}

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
    const canvasCenter=()=>{const rect=board.current.getBoundingClientRect();return point(rect.left+rect.width/2,rect.top+rect.height/2);};
    const openPicker=(clientX:number,clientY:number,connection?:{node:string;id:string})=>{
      const rect=board.current.getBoundingClientRect();setPickerAt({world:point(clientX,clientY),screen:{x:Math.max(8,Math.min(rect.width-288,clientX-rect.left)),y:Math.max(8,Math.min(rect.height-80,clientY-rect.top))}});
      setPendingConnection(connection||null);setPickerQuery('');setPickerIndex(0);setPickerOpen(true);setContextMenu(null);
    };
    const fit=()=>{
      if(!doc.nodes.length)return;
      const left=Math.min(...doc.nodes.map(node=>node.position.x)),top=Math.min(...doc.nodes.map(node=>node.position.y));
      const right=Math.max(...doc.nodes.map(node=>node.position.x+nodeWidth(node))),bottom=Math.max(...doc.nodes.map(node=>node.position.y+nodeHeight(node)));
      const zoom=Math.min(1,Math.max(.2,(board.current.clientWidth-45)/(right-left+45)),Math.max(.2,(board.current.clientHeight-45)/(bottom-top+45)));
      change({...doc,viewport:{zoom,x:22-left*zoom,y:22-top*zoom}});
    };
    const zoom=(step:number)=>change({...doc,viewport:{...view,zoom:Math.min(3,Math.max(.2,view.zoom+step))}});
    const startPointer=(event,node?:WorkflowNode)=>{
      if(busy||event.button!==0)return;
      event.stopPropagation();
      const panMode=spacePressed.current||canvasTool==='pan';
      if(node&&!panMode){
        const ids=event.shiftKey?selected.includes(node.id)?selected.filter(id=>id!==node.id):[...selected,node.id]:selected.includes(node.id)?selected:[node.id];
        setSelected(ids);setTaskId('');
        gesture.current={kind:'move',x:event.clientX,y:event.clientY,positions:Object.fromEntries(doc.nodes.filter(item=>ids.includes(item.id)).map(item=>[item.id,item.position]))};
      }else if(panMode){
        gesture.current={kind:'pan',x:event.clientX,y:event.clientY};
      }else if(event.shiftKey||canvasTool==='select'){
        const start=point(event.clientX,event.clientY);
        gesture.current={kind:'box',start};
        setBox({...start,right:start.x,bottom:start.y});
      }else{
        setSelected([]);gesture.current={kind:'pan',x:event.clientX,y:event.clientY};
      }
      board.current.setPointerCapture(event.pointerId);
    };
    const startResize=(event:PointerEvent,node:WorkflowNode)=>{
      if(busy||event.button!==0)return;
      event.preventDefault();event.stopPropagation();
      const rect=(event.currentTarget as HTMLElement).closest('.mov-flow-node')?.getBoundingClientRect();
      if(!rect)return;
      setSelected([node.id]);
      gesture.current={kind:'resize',nodeId:node.id,x:event.clientX,y:event.clientY,width:node.position.width||rect.width/view.zoom,height:node.position.height||rect.height/view.zoom};
      board.current.setPointerCapture(event.pointerId);
    };
    const movePointer=event=>{
      const drag=gesture.current;
      if(!drag)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(drag.kind==='move')setDragPositions(Object.fromEntries(Object.entries(drag.positions).map(([id,p]:[string,any])=>[id,{x:p.x+dx/view.zoom,y:p.y+dy/view.zoom}])));
      if(drag.kind==='resize'){
        const node=doc.nodes.find(item=>item.id===drag.nodeId);if(!node)return;
        setDragPositions({[drag.nodeId]:{...node.position,width:Math.max(180,Math.min(900,drag.width+dx/view.zoom)),height:Math.max(110,Math.min(1200,drag.height+dy/view.zoom))}});
      }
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
      else if(drag.kind==='resize'&&(dx||dy))change({...doc,nodes:doc.nodes.map(node=>node.id===drag.nodeId?{...node,position:{...node.position,
        width:Math.max(180,Math.min(900,drag.width+dx/view.zoom)),height:Math.max(110,Math.min(1200,drag.height+dy/view.zoom))}}:node)});
      else if(drag.kind==='pan'&&(dx||dy))change({...doc,viewport:{...view,x:view.x+dx,y:view.y+dy}});
      else if(drag.kind==='box'){
        const end=point(event.clientX,event.clientY);
        setSelected(doc.nodes.filter(node=>node.position.x+nodeWidth(node)>=Math.min(drag.start.x,end.x)&&node.position.x<=Math.max(drag.start.x,end.x)&&
          node.position.y+nodeHeight(node)>=Math.min(drag.start.y,end.y)&&node.position.y<=Math.max(drag.start.y,end.y)).map(node=>node.id));
      }
      setDragPositions(null);setBox(null);
    };
    const wheelBoard=event=>{
      if(editableTarget(event.target)||event.target?.closest?.('video,a,button,[role="button"]'))return;
      event.preventDefault();
      const currentView=latestDoc.current?.viewport||view;
      const rect=board.current.getBoundingClientRect(),cx=event.clientX-rect.left,cy=event.clientY-rect.top;
      if(event.ctrlKey||event.metaKey){
        const factor=Math.exp(-event.deltaY*.0015),nextZoom=Math.min(3,Math.max(.2,currentView.zoom*factor));
        const ratio=nextZoom/currentView.zoom;changeViewport({zoom:nextZoom,x:cx-(cx-currentView.x)*ratio,y:cy-(cy-currentView.y)*ratio});
      }else changeViewport({...currentView,x:currentView.x-(event.shiftKey?event.deltaY:event.deltaX),y:currentView.y-(event.shiftKey?0:event.deltaY)});
    };
    const keydown=(event:KeyboardEvent)=>{
        if(!document.activeElement?.closest?.('.mov-flow')||editableTarget(event.target)||event.isComposing)return;
        const modifier=event.metaKey||event.ctrlKey,key=event.key.toLowerCase();
        if(event.key===' '&&!modifier&&!(event.target as HTMLElement)?.closest?.('button,a,[role="button"]')){spacePressed.current=true;event.preventDefault();return;}
        if(event.key==='/'&&!modifier){event.preventDefault();const rect=board.current?.getBoundingClientRect();if(rect)openPicker(rect.left+rect.width/2,rect.top+rect.height/2);return;}
        if(event.key==='Escape'){if(pickerOpen){setPickerOpen(false);setPendingConnection(null);}else if(contextMenu)setContextMenu(null);else{setSelected([]);setPort(null);}return;}
        if(modifier&&key==='k'){event.preventDefault();const rect=board.current?.getBoundingClientRect();if(rect)openPicker(rect.left+rect.width/2,rect.top+rect.height/2);return;}
        if(modifier&&key==='z'){event.preventDefault();undo(event.shiftKey);return;}
        if(modifier&&key==='d'){event.preventDefault();copySelected();return;}
        if(modifier&&key==='c'&&selected.length){nodeClipboard.current={nodes:structuredClone(doc.nodes.filter(node=>selected.includes(node.id))),edges:structuredClone(doc.edges.filter(edge=>selected.includes(edge.source)&&selected.includes(edge.target)))};event.preventDefault();return;}
        if(modifier&&key==='v'&&nodeClipboard.current){event.preventDefault();pasteNodes();return;}
        if(modifier&&key==='a'){event.preventDefault();setSelected(doc.nodes.map(node=>node.id));return;}
        if(event.key==='Delete'||event.key==='Backspace'){if(selected.length){event.preventDefault();remove();}}
    };
    const keyup=(event:KeyboardEvent)=>{
      if(event.key===' '&&spacePressed.current){spacePressed.current=false;const rect=board.current?.getBoundingClientRect();if(rect&&!gesture.current)openPicker(rect.left+rect.width/2,rect.top+rect.height/2);}
    };
    const blur=()=>{spacePressed.current=false;};
    const paste=(event:ClipboardEvent)=>{
        if(!document.activeElement?.closest?.('.mov-flow')||editableTarget(event.target))return;
        const file=(Array.from(event.clipboardData?.items||[]) as DataTransferItem[]).map(item=>item.getAsFile()).find((item):item is File=>Boolean(item));
        if(file){event.preventDefault();void addDroppedFiles([file],{x:40+(doc.nodes.length%4)*250,y:55+Math.floor(doc.nodes.length/4)*170});return;}
        const text=event.clipboardData?.getData('text/plain')?.trim();if(!text)return;
        event.preventDefault();const node=newNode('text',{x:40+(doc.nodes.length%4)*250,y:55+Math.floor(doc.nodes.length/4)*170});node.config.value=text;
        change({...doc,nodes:[...doc.nodes,node]});setSelected([node.id]);
    };
    keyboardHandlers.current={keydown,keyup,blur,paste};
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
      const validation=inspectGraph(next,false);
      if(validation.issues.length){if(validation.issues[0].nodeId){setSelected([validation.issues[0].nodeId]);setProperties(true);setInspectorTab('配置');}throw Error(validation.issues[0].message);}
      const id=uid();
      setRun(await request('start',{id:doc.id,revision:next.revision,runId:id,previousRunId:run?.id,executionMode,targetNodeId,reuseExisting}));
      lastStart.current=null;await history(doc.id);
    });
    const start=()=>startMode('RUN_ALL');
    const updateRun=(action:string,data:Record<string,unknown>)=>command(async()=>{
      setRun(await request(action,{runId,...data}));
      await history(doc.id);
    });
    const changeConfig=(nodeId:string,name:string,value:any)=>{
      const node=doc.nodes.find(item=>item.id===nodeId);if(!node)return;
      replace(nodeId,{config:{...node.config,[name]:value,...(name==='url'&&value?{asset:''}:{})},
        overrides:[...new Set([...(node.overrides||Object.keys(node.config)),name])]});
    };
    const changeVideoPrompt=(nodeId:string,value:string)=>{
      const node=doc.nodes.find(item=>item.id===nodeId);if(!node||node.type!=='generate')return;
      const source=value.trim()?'manual':'auto';
      replace(nodeId,{config:{...node.config,prompt:value},inputSources:{...node.inputSources,text:source,prompt:source}});
    };
    const current=doc.nodes.find(node=>node.id===selected[0]);
    const definition=current&&NODE_REGISTRY.get(current.type);
    const nodeState=current&&run?.states[current.id];
    const selectedResult=current&&run?.results?.find((item:any)=>item.nodeId===current.id&&item.resultId===run.currentResults?.[current.id]);
    const result=current&&nodeState?(nodeState.status==='STALE'?{...nodeState,outputs:undefined}:selectedResult?{...nodeState,outputs:selectedResult.outputs,resultId:selectedResult.resultId}:nodeState):null;
    const affected=new Set<string>();
    if(run){
      const old=new Map<string,WorkflowNode>(run.workflow.nodes.map(node=>[node.id,node]));
      for(const item of doc.nodes){
        const previous=old.get(item.id);
        const inbound=(graph:WorkflowDefinition)=>graph.edges.filter(edge=>edge.target===item.id).map(edge=>[edge.source,edge.sourceHandle,edge.targetHandle]).sort();
        if(!previous||previous.type!==item.type||JSON.stringify(previous.config)!==JSON.stringify(item.config)||previous.draftText!==item.draftText||JSON.stringify(previous.inputSources)!==JSON.stringify(item.inputSources)||JSON.stringify(previous.fixedInputs)!==JSON.stringify(item.fixedInputs)||
           JSON.stringify(inbound(doc))!==JSON.stringify(inbound(run.workflow)))affected.add(item.id);
      }
      for(const child of inspectGraph(doc,false).order)if(doc.edges.some(edge=>edge.target===child&&affected.has(edge.source)&&
        doc.nodes.find(node=>node.id===child)?.inputSources?.[edge.targetHandle]!=='manual'&&!doc.nodes.find(node=>node.id===child)?.fixedInputs?.[edge.targetHandle]))affected.add(child);
    }
    const statusFor=(id:string)=>{const state=run?.states[id]?.status||'IDLE';return affected.has(id)&&state!=='IDLE'?'STALE':state;};
    const changeField=(name:string,value:any)=>changeConfig(current.id,name,value);
    const updateGlobal=(name:string,value:any)=>{
      const nextSettings={...doc.globalSettings,[name]:value};
      const fields=name==='style'?['style']:['duration','ratio','resolution','audio'];
      change({...doc,globalSettings:nextSettings,nodes:doc.nodes.map(node=>{
        const inherited=fields.filter(field=>Object.hasOwn(node.config,field)&&!(node.overrides||Object.keys(node.config)).includes(field));
        if(!inherited.length)return node;
        return {...node,config:{...node.config,...Object.fromEntries(inherited.map(field=>[field,nextSettings[field]]))}};
      })});
    };
    const position=(node:WorkflowNode)=>dragPositions?.[node.id]||node.position;
    const deletedEdge=(id:string)=>{
      const removed=doc.edges.find(edge=>edge.id===id);if(!removed)return;
      change({...doc,nodes:doc.nodes.map(node=>node.id===removed.target?{...node,fixedInputs:Object.fromEntries(Object.entries(node.fixedInputs||{}).filter(([handle])=>handle!==removed.targetHandle))}:node),edges:doc.edges.filter(edge=>edge.id!==id)});
    };
    const handoff=(nodeId=current?.id)=>command(async()=>{
      if(!startSession||!run?.states[nodeId])return;
      const {ticket}=await request('handoff',{runId,nodeId});
      startSession('这是一项已在流程画布审阅方案的制作。请先调用 video_workflow_claim，ticket=' + ticket +
        '。使用工具返回的原样参数继续现有项目脚本审核和费用确认。提交后使用原任务恢复，保留真实任务 ID。');
    });
    nodeHandlers.current={startPointer,startResize,connect,setPort,select:setSelected,commitInline,clearDraft,addDirectorAfter,toggleComposite,runComposite,getActivePort:activePort,attachReferenceImage,
      changeConfig,changeVideoPrompt,selectResult:(nodeId:string,resultId:string)=>command(async()=>setRun(await request('selectResult',{runId,nodeId,resultId}))),createVideoFrom,createVideoBranch,dragOutput,dropOnNode,dropOnPort,contextNode:(event:MouseEvent,nodeId:string)=>{const rect=board.current.getBoundingClientRect();setSelected([nodeId]);setContextMenu({nodeId,x:event.clientX-rect.left,y:event.clientY-rect.top});setPickerOpen(false);},
      confirmMedia:(nodeId:string)=>updateRun('confirm',{nodeId,approved:true}),handoff,runNode:(nodeId:string)=>{
        const workflow=latestDoc.current,node=workflow?.nodes.find(item=>item.id===nodeId);
        if(node?.draftText!==undefined){const nodes=workflow.nodes.map(item=>{if(item.id!==nodeId)return item;const {draftText,...rest}=item;return rest;});change({...workflow,nodes});}
        const state=run?.states[nodeId];
        const hasResult=Boolean(state&&['SUCCEEDED','REUSED'].includes(state.status));
        return simpleMode&&!hasResult?startMode('RUN_TO_NODE',nodeId,true):startMode('RUN_NODE',nodeId,false);
      }};
    const artifact=result?.outputs?.artifact;
    const output=result?.outputs?.approval;
    const selectedHistory=current&&run?.results?.filter((item:any)=>item.nodeId===current.id)||[];
    const oldResult=selectedHistory.find((item:any)=>item.resultId===compareId);
    const currentText=current&&result?.outputs?.[current.type==='creative'?'creative':current.type==='script'?'script':current.type==='storyboard'?'storyboard':current.type==='prompt'?'prompt':'text'];
    const groups=doc.composites||[];
    const collapsedOwners=new Map<string,any>();for(const group of groups)if(group.collapsed||simpleMode)for(const id of group.memberNodeIds)collapsedOwners.set(id,group);
    const visibleNodes=doc.nodes.filter(node=>!collapsedOwners.has(node.id));
    const visibleEdges=doc.edges.filter(edge=>!collapsedOwners.has(edge.source)||collapsedOwners.get(edge.source)!==collapsedOwners.get(edge.target));
    const groupPorts=(group:any,direction:'input'|'output')=>{
      const internal=new Set(group.memberNodeIds);const candidates=direction==='input'?doc.edges.filter(edge=>internal.has(edge.target)&&!internal.has(edge.source)):
        doc.edges.filter(edge=>internal.has(edge.source)&&!internal.has(edge.target));
      return candidates.map(edge=>{
        const id=direction==='input'?edge.target:edge.source,handle=direction==='input'?edge.targetHandle:edge.sourceHandle;
        const node=doc.nodes.find(item=>item.id===id);const def=node&&NODE_REGISTRY.get(node.type);
        const endpoint=(direction==='input'?def?.inputPorts:def?.outputPorts)?.find(item=>item.id===handle);
        return node&&endpoint?{key:`${id}:${handle}`,node:id,id:handle,name:endpoint.name,dataType:endpoint.dataType,edgeId:edge.id}:null;
      }).filter(Boolean);
    };
    const suggestedTypes=(edge:WorkflowEdge)=>{
      const source=doc.nodes.find(item=>item.id===edge.source),target=doc.nodes.find(item=>item.id===edge.target);
      const output=source&&NODE_REGISTRY.get(source.type)?.outputPorts.find(item=>item.id===edge.sourceHandle);
      const input=target&&NODE_REGISTRY.get(target.type)?.inputPorts.find(item=>item.id===edge.targetHandle);
      return [...NODE_REGISTRY.values()].filter(def=>def.inputPorts.some(port=>port.dataType===output?.dataType)&&def.outputPorts.some(port=>port.dataType===input?.dataType));
    };
    const nodeAliases:Record<string,string>={text:'创意 想法 文本 idea prompt text',image:'图片 素材 参考图 image asset',video:'视频 素材 参考视频 video asset',creative:'导演 创意策划 creative director',script:'剧本 故事 script screenplay',storyboard:'分镜 镜头 storyboard shot',prompt:'提示词 prompt 优化', 'generate-image':'角色定妆图 图片制作 image generation','generate':'视频制作 生成视频 video generation','confirm':'确认 审核 approval','output':'交付 作品 保存 output'};
    const businessTools=[
      {type:'business:idea',kind:'idea',name:'创作想法',category:'基础创作',description:'添加可直接编辑的创作文字。',aliases:'文本 描述 想法 idea text'},
      {type:'business:reference-image',kind:'reference-image',name:'图片素材',category:'基础创作',description:'导入或选择一张参考图片。',aliases:'图片 上传 图片素材 image'},
      {type:'business:reference-video',kind:'reference-video',name:'视频素材',category:'基础创作',description:'导入或选择一个参考视频。',aliases:'视频 上传 视频素材 video'},
      {type:'business:ai-director',kind:'ai-director',name:'AI 导演',category:'AI 创作',description:'设计创意、剧本、分镜和视频描述。',aliases:'导演 剧情 故事 分镜 assistant'},
      {type:'business:image-maker',kind:'image-maker',name:'图片制作',category:'生成工具',description:'使用现有图片生成能力创作图片。',aliases:'生成图片 image generation'},
      {type:'business:video-maker',kind:'video-maker',name:'视频制作',category:'生成工具',description:'配置并生成视频。',aliases:'生成视频 video generation'},
      {type:'business:delivery',kind:'delivery',name:'作品交付',category:'辅助工具',description:'查看或整理创作结果。',aliases:'结果 作品 output'},
    ];
    const pickerSource=pendingConnection&&doc.nodes.find(node=>node.id===pendingConnection.node);
    const pickerOutput=pickerSource&&NODE_REGISTRY.get(pickerSource.type).outputPorts.find(item=>item.id===pendingConnection.id);
    const registryCandidates=[...NODE_REGISTRY.values()].filter(def=>!pendingConnection||def.inputPorts.some(input=>input.dataType===pickerOutput?.dataType));
    const pickerCandidates=(pendingConnection?registryCandidates:simpleMode?businessTools:registryCandidates)
      .filter(def=>!pickerQuery.trim()||`${def.name} ${def.category} ${def.description} ${nodeAliases[def.type]||(def as any).aliases||''}`.toLowerCase().includes(pickerQuery.trim().toLowerCase()))
      .sort((a,b)=>{
        if(pickerQuery.trim())return 0;
        const ai=recentTypes.indexOf(a.type),bi=recentTypes.indexOf(b.type);
        const defaults:Record<string,number>={'business:video-maker':1,'business:idea':2,'business:reference-image':3,'business:ai-director':4,'business:image-maker':5,'business:reference-video':6,'business:delivery':7,generate:10,text:11,image:12,prompt:13,creative:14,script:15,storyboard:16,'generate-image':17,video:18,output:19};
        const ap=ai>=0?ai+1:defaults[a.type]||30;
        const bp=bi>=0?bi+1:defaults[b.type]||30;
        return ap-bp;
      });
    const choosePickerCandidate=(candidate:any)=>{
      if(candidate.kind){addBusiness(candidate.kind,pickerAt!.world);setRecentTypes(types=>[candidate.type,...types.filter(item=>item!==candidate.type)].slice(0,6));}
      else add(candidate.type,pickerAt!.world);
    };
    return h('section',{className:'mov-flow mov-flow-active'},[
      h('style',null,style),importControl,mediaControl,
      h('div',{className:'mov-flow-bar'},[
        button('返回',()=>{if(doc===saved||window.confirm('放弃未保存的修改？')){setDoc(null);setIssue('');}},{disabled:busy}),
        h('input',{className:'mov-ws-input',value:doc.name,maxLength:120,'aria-label':'工作流名称',onChange:event=>change({...doc,name:event.target.value})}),
        h('span',{role:'status'},notice||(doc===saved?'已保存':'未保存')),
        button('保存',()=>command(save),{disabled:busy||doc===saved}),
        button('撤销',()=>undo(false),{disabled:busy||!past.length}),
        button('重做',()=>undo(true),{disabled:busy||!future.length}),
        button(simpleMode?'专业编排':'返回快速创作',()=>{
          if(simpleMode)setSimpleMode(false);
          else if(quickCompatible(doc))setSimpleMode(true);
          else setIssue('当前流程包含快速创作视图无法安全表示的自定义节点，请继续使用自由编排。');
        },{'aria-pressed':simpleMode,'aria-label':simpleMode?'当前为快速创作，切换到自由编排':'当前为自由编排，切换到快速创作'}),
        button(simpleMode?'创作设置':'全局参数',()=>setGlobalOpen(!globalOpen),{'aria-pressed':globalOpen}),
        simpleMode?button(assistantOpen?'收起创作助手':'打开创作助手',()=>setAssistantOpen(!assistantOpen),{'aria-pressed':assistantOpen,'aria-label':assistantOpen?'收起创作助手':'打开创作助手'}):null,
        simpleMode?null:button('运行流程',start,{className:'mov-wb-button mov-ws-primary',disabled:busy||Boolean(run&&!run.stopped&&inProgress&&run.workflowRevision===saved?.revision&&doc===saved)}),
        !simpleMode?h('details',{className:'mov-flow-more'},[h('summary',null,'更多'),
          button('节点库',()=>{setProperties(false);const rect=board.current.getBoundingClientRect();openPicker(rect.left+rect.width/2,rect.top+rect.height/2);}),button('节点属性',()=>setProperties(!properties),{'aria-pressed':properties}),
          button('运行日志',()=>setLogs(!logs),{'aria-pressed':logs}),button('AI 流程助手',()=>setAssistantOpen(!assistantOpen),{'aria-pressed':assistantOpen}),
          button('自动布局',layout,{disabled:busy}),button('导入',()=>picker.current?.click(),{disabled:busy}),
          button('导出',()=>{try{exportDefinition(parseDefinition(doc));}catch(error){setIssue(error.message);}}),
          run&&!run.stopped&&Object.values(run.states).some((state:any)=>state.status==='PENDING')&&Object.values(run.states).every((state:any)=>['SUCCEEDED','PENDING'].includes(state.status))?
            button('继续运行',()=>updateRun('continue',{}),{disabled:busy||doc!==saved}):null,
          button('停止后续执行',()=>command(async()=>{await request('stop',{runId});setRun(await request('readRun',{runId}));}),{disabled:busy||!inProgress||run?.stopped}),
        ]):null,
      ]),
      globalOpen?h('section',{className:'mov-flow-assistant','aria-label':simpleMode?'默认创作设置':'全局创作参数'},[
        h('strong',null,simpleMode?'默认创作设置（新步骤自动使用）':'全局创作参数（新节点默认继承）'),h('div',{className:'mov-flow-actions'},[
          h('label',null,['时长',h('input',{className:'mov-ws-input',type:'number',min:4,max:30,value:doc.globalSettings?.duration||15,onChange:event=>updateGlobal('duration',Number(event.target.value))})]),
          h('label',null,['画幅',h('select',{className:'mov-ws-select',value:doc.globalSettings?.ratio||'9:16',onChange:event=>updateGlobal('ratio',event.target.value)},['9:16','16:9'].map(item=>h('option',{key:item},item)))]),
          h('label',null,['清晰度',h('select',{className:'mov-ws-select',value:doc.globalSettings?.resolution||'720p',onChange:event=>updateGlobal('resolution',event.target.value)},['480p','720p'].map(item=>h('option',{key:item},item)))]),
          h('label',null,[h('input',{type:'checkbox',checked:doc.globalSettings?.audio??true,onChange:event=>updateGlobal('audio',event.target.checked)}),'原生音频']),
          h('label',null,['创作风格',h('input',{className:'mov-ws-input',value:doc.globalSettings?.style||'',onChange:event=>updateGlobal('style',event.target.value)})]),
        ])
      ]):null,
      errors,
      h('div',{className:'mov-flow-editor','data-library':false,'data-properties':!simpleMode&&properties,'data-assistant':simpleMode&&assistantOpen},[
        h('div',{className:'mov-flow-board','data-quick':simpleMode,ref:board,tabIndex:0,role:'region','aria-label':'创作画布',onPointerDown:event=>{if(event.target===event.currentTarget)event.currentTarget.focus();startPointer(event);},onPointerMove:movePointer,onPointerUp:endPointer,onPointerCancel:endPointer,onWheel:wheelBoard,
          onDoubleClick:event=>{if(!event.target.closest?.('.mov-flow-node,.mov-flow-composite,.mov-flow-picker,.mov-flow-tools'))openPicker(event.clientX,event.clientY);},
          onContextMenu:event=>{if(!event.target.closest?.('.mov-flow-node,.mov-flow-composite,.mov-flow-picker,.mov-flow-tools')){event.preventDefault();openPicker(event.clientX,event.clientY);}},
          onDragOver:event=>{if(Array.from(event.dataTransfer.types).some((type:string)=>['Files','application/x-metaontic-node','application/x-metaontic-port'].includes(type)))event.preventDefault();},
          onDrop:event=>{event.preventDefault();const world=point(event.clientX,event.clientY),files=Array.from(event.dataTransfer.files||[]) as File[];
            if(files.length){void addDroppedFiles(files,world);return;}
            const raw=event.dataTransfer.getData('application/x-metaontic-port');if(raw){try{const source=JSON.parse(raw);setPort({node:source.node,id:source.handle});openPicker(event.clientX,event.clientY,{node:source.node,id:source.handle});}catch{setIssue('无法识别连接端口。');}return;}
            const type=event.dataTransfer.getData('application/x-metaontic-node');if(NODE_REGISTRY.has(type))add(type,world);}},[
          h('div',{className:'mov-flow-tools','aria-label':'画布工具'},[
            button('＋',()=>{const rect=board.current.getBoundingClientRect();openPicker(rect.left+rect.width/2,rect.top+rect.height/2);},{'aria-label':'添加创作工具',title:'添加创作工具（双击空白处、Space 或 /）'}),
            button('↖',()=>setCanvasTool('select'),{'aria-pressed':canvasTool==='select','aria-label':'选择和框选工具',title:'选择和框选'}),
            button('✥',()=>setCanvasTool('pan'),{'aria-pressed':canvasTool==='pan','aria-label':'平移画布工具',title:'平移画布'}),
            button('⇧',()=>mediaPicker.current?.click(),{'aria-label':'导入图片或视频素材',title:'导入图片或视频素材',disabled:busy}),
            button('T',()=>add('text',canvasCenter()),{'aria-label':'添加文本节点',title:'添加文本',disabled:busy}),
            !simpleMode?button('⚙',()=>setProperties(!properties),{'aria-pressed':properties,'aria-label':'节点属性','title':'打开选中节点属性'}):null,
          ]),
          h('div',{className:'mov-flow-plane',style:{transform:`translate(${view.x}px,${view.y}px) scale(${view.zoom})`}},[
            h('svg',{className:'mov-flow-wires',width:1,height:1},visibleEdges.map(edge=>{
              const from=doc.nodes.find(node=>node.id===edge.source),to=doc.nodes.find(node=>node.id===edge.target);
              const sourceGroup=collapsedOwners.get(edge.source),targetGroup=collapsedOwners.get(edge.target);
              const a=sourceGroup?sourceGroup.position:position(from),b=targetGroup?targetGroup.position:position(to);
              const sourceEndpoint=sourceGroup?NODE_WIDTH+60:(position(from).width||NODE_WIDTH),targetEndpoint=0;
              const y1=sourceGroup?a.y+86:a.y+57+18*NODE_REGISTRY.get(from.type).outputPorts.findIndex(port=>port.id===edge.sourceHandle);
              const y2=targetGroup?b.y+86:b.y+57+18*NODE_REGISTRY.get(to.type).inputPorts.findIndex(port=>port.id===edge.targetHandle);
              const dx=Math.max(35,Math.abs(b.x-a.x-sourceEndpoint)*.45);
              const dataType=NODE_REGISTRY.get(from.type).outputPorts.find(port=>port.id===edge.sourceHandle)?.dataType;
              return h(React.Fragment,{key:edge.id},[h('path',{'data-type':dataType,d:`M${a.x+sourceEndpoint} ${y1} C${a.x+sourceEndpoint+dx} ${y1},${b.x-dx+targetEndpoint} ${y2},${b.x+targetEndpoint} ${y2}`,tabIndex:0,
                role:'button','aria-label':`删除 ${from.name} → ${to.name}`,onPointerDown:event=>event.stopPropagation(),onDoubleClick:()=>deletedEdge(edge.id),
                onKeyDown:event=>{if(['Enter','Delete','Backspace'].includes(event.key)){event.preventDefault();deletedEdge(edge.id);}}}),
                h('foreignObject',{x:(a.x+sourceEndpoint+b.x+targetEndpoint)/2-12,y:(y1+y2)/2-12,width:24,height:24,style:{overflow:'visible',pointerEvents:'all'}},
                  h('button',{type:'button',className:'mov-wb-button','aria-label':'在连线上插入兼容节点',title:'插入兼容节点',onPointerDown:event=>event.stopPropagation(),onClick:()=>setEdgeInsert(edgeInsert===edge.id?null:edge.id)},'+')),
                edgeInsert===edge.id?h('foreignObject',{x:(a.x+sourceEndpoint+b.x+targetEndpoint)/2,y:(y1+y2)/2+12,width:170,height:155,style:{overflow:'visible',pointerEvents:'all'}},
                  h('div',{style:{display:'grid',gap:3}},suggestedTypes(edge).slice(0,5).map(def=>h('button',{key:def.type,type:'button',className:'mov-wb-button',onPointerDown:event=>event.stopPropagation(),onClick:()=>insertOnEdge(edge.id,def.type)},`插入 ${def.name}`)))):null]);
            })),
            ...groups.filter(group=>group.collapsed||simpleMode).map(group=>h(CompositeCard,{key:group.id,composite:{...group,collapsed:simpleMode||group.collapsed},inputs:groupPorts(group,'input'),outputs:groupPorts(group,'output'),
              status:group.memberNodeIds.some(id=>statusFor(id)==='FAILED')?'内部节点失败':group.memberNodeIds.some(id=>statusFor(id)==='WAITING_CONFIRMATION')?'等待确认':group.memberNodeIds.some(id=>statusFor(id)==='WAITING_HOST')?'等待 DSH 任务':group.memberNodeIds.some(id=>statusFor(id)==='STALE')?'结果需要更新':group.memberNodeIds.some(id=>statusFor(id)==='RUNNING')?'执行中':group.memberNodeIds.every(id=>['SUCCEEDED','REUSED'].includes(statusFor(id)))?'已完成':group.memberNodeIds.some(id=>['SUCCEEDED','REUSED'].includes(statusFor(id)))?'部分完成':'未运行',
              summary:group.memberNodeIds.map(id=>run?.states[id]?.outputs?.[doc.nodes.find(node=>node.id===id)?.type]).filter(Boolean).map(value=>String(value).slice(0,90)).join(' · '),handlers:nodeHandlers})),
            ...groups.filter(group=>!group.collapsed&&!simpleMode).map(group=>{
              const members=group.memberNodeIds.map(id=>doc.nodes.find(node=>node.id===id)).filter(Boolean);
              const left=Math.min(...members.map(node=>position(node).x))-12,top=Math.min(...members.map(node=>position(node).y))-40;
              const right=Math.max(...members.map(node=>position(node).x+nodeWidth(node)))+12,bottom=Math.max(...members.map(node=>position(node).y+nodeHeight(node)))+12;
              return h(React.Fragment,{key:group.id},[
                h('div',{className:'mov-flow-composite-frame',style:{left,top,width:right-left,height:bottom-top}}),
                h('div',{className:'mov-flow-assistant',style:{position:'absolute',left,top:top-38,padding:'4px 8px'}},[
                  h('strong',null,'AI 导演 · 内部创作流程'),button('折叠',()=>toggleComposite(group.id)),button('执行到提示词',()=>runComposite(group.memberNodeIds.at(-1))),
                ]),
              ]);
            }),
            ...visibleNodes.map(node=>{
              const approvalEdge=node.type==='generate'&&doc.edges.find(edge=>edge.target===node.id&&edge.targetHandle==='approval');
              const imageEdge=node.type==='generate'&&doc.edges.find(edge=>edge.target===node.id&&edge.targetHandle==='image');
              const imageSource=imageEdge&&doc.nodes.find(item=>item.id===imageEdge.source);
              const inlineManagedImage=simpleMode&&node.type==='image'&&doc.edges.some(edge=>edge.source===node.id&&edge.targetHandle==='image'&&doc.nodes.find(item=>item.id===edge.target)?.type==='generate');
              const promptEdge=node.type==='generate'&&doc.edges.find(edge=>edge.target===node.id&&edge.targetHandle==='prompt');
              const promptSource=promptEdge&&doc.nodes.find(item=>item.id===promptEdge.source);
              const approvalNodeId=approvalEdge?.source||node.id;
              const activeSource=port&&doc.nodes.find(item=>item.id===port.node),activeDataType=activeSource&&NODE_REGISTRY.get(activeSource.type)?.outputPorts.find(item=>item.id===port.id)?.dataType;
              return h(NodeCard,{key:node.id,node,definition:NODE_REGISTRY.get(node.type),selected:selected.includes(node.id),status:statusNames[statusFor(node.id)],
                elapsed:run?.states[node.id]?.elapsedTime,position:position(node),activePort:port?.node===node.id?port.id:null,activeDataType,handlers:nodeHandlers,workspace,simpleMode,capabilities,
                connectedInputs:doc.edges.filter(edge=>edge.target===node.id).map(edge=>edge.targetHandle),connectedOutputs:doc.edges.filter(edge=>edge.source===node.id).map(edge=>edge.sourceHandle),
                imageReferenceLabel:imageSource?`${imageSource.name}${imageSource.config.asset?'（素材库）':''}`:null,
                promptSourceLabel:promptSource?.name?`上游：${promptSource.name}`:null,
                history:run?.results?.filter((item:any)=>item.nodeId===node.id&&['SUCCEEDED','REUSED'].includes(item.status))||[],currentResultId:run?.currentResults?.[node.id],
                inlineManagedImage,
                approvalNodeId,approvalState:run?.states[approvalNodeId],runState:run?.states[node.id]?.status==='STALE'?{...run.states[node.id],outputs:undefined}:
                  run?.currentResults?.[node.id]?{...run.states[node.id],outputs:run.results?.find((item:any)=>item.nodeId===node.id&&item.resultId===run.currentResults[node.id])?.outputs||run.states[node.id]?.outputs}:run?.states[node.id]});
            }),
            box?h('div',{style:{position:'absolute',pointerEvents:'none',border:'1px solid var(--home-brand)',background:'var(--home-brand-soft)',
              left:Math.min(box.x,box.right),top:Math.min(box.y,box.bottom),width:Math.abs(box.right-box.x),height:Math.abs(box.bottom-box.y),opacity:.5}}):null,
          ]),
          pickerOpen&&pickerAt?h('div',{className:'mov-flow-picker',style:{left:pickerAt.screen.x,top:pickerAt.screen.y},onPointerDown:event=>event.stopPropagation(),onDoubleClick:event=>event.stopPropagation(),onContextMenu:event=>event.stopPropagation()},[
            h('input',{className:'mov-ws-input',type:'search',ref:nodeSearch,value:pickerQuery,placeholder:pendingConnection?`搜索可接收「${portTypeNames[pickerOutput?.dataType]||'此内容'}」的工具`:'搜索创作工具（中文、英文或功能）',onChange:event=>{setPickerQuery(event.target.value);setPickerIndex(0);},
              onKeyDown:event=>{if(event.key==='ArrowDown'){event.preventDefault();setPickerIndex(index=>Math.min(index+1,pickerCandidates.length-1));}else if(event.key==='ArrowUp'){event.preventDefault();setPickerIndex(index=>Math.max(0,index-1));}else if(event.key==='Enter'){event.preventDefault();const def=pickerCandidates[pickerIndex];if(def)choosePickerCandidate(def);}else if(event.key==='Escape'){event.preventDefault();setPickerOpen(false);setPendingConnection(null);}}}),
            h('div',{className:'mov-flow-picker-list','aria-label':'节点搜索结果'},pickerCandidates.length?pickerCandidates.map((def:any,index:number)=>button(
              `${index===pickerIndex?'› ':''}${def.name}${recentTypes.includes(def.type)?' · 最近使用':''}`,()=>choosePickerCandidate(def),{key:def.type,title:def.description,'aria-current':index===pickerIndex,disabled:busy})):
              h('small',null,'没有匹配的可用节点。')),
          ]):null,
          contextMenu?h('div',{className:'mov-flow-context',style:{left:contextMenu.x,top:contextMenu.y},onPointerDown:event=>event.stopPropagation(),onContextMenu:event=>event.preventDefault()},[
        button('编辑节点',()=>{setSelected([contextMenu.nodeId]);setSimpleMode(false);setProperties(true);setContextMenu(null);}),
            button('运行节点',()=>{setContextMenu(null);void nodeHandlers.current.runNode(contextMenu.nodeId);},{disabled:busy||inProgress||doc!==saved}),
            button('复制节点',()=>{nodeClipboard.current={nodes:structuredClone(doc.nodes.filter(node=>node.id===contextMenu.nodeId)),edges:[]};setContextMenu(null);pasteNodes();},{disabled:busy}),
            button('删除节点',()=>{setContextMenu(null);removeIds(new Set([contextMenu.nodeId]));},{disabled:busy}),
          ]):null,
          h('div',{className:'mov-flow-zoom',onPointerDown:event=>event.stopPropagation()},[button('−',()=>zoom(-.1),{'aria-label':'缩小'}),h('span',{'aria-live':'polite','aria-label':'当前缩放比例'},`${Math.round(view.zoom*100)}%`),button('适应',fit),visibleNodes.length?button('小地图',()=>setMinimapOpen(!minimapOpen),{'aria-pressed':minimapOpen,'aria-label':minimapOpen?'隐藏小地图':'显示小地图'}):null,button('+',()=>zoom(.1),{'aria-label':'放大'})]),
          visibleNodes.length&&minimapOpen?h('svg',{className:'mov-flow-minimap',width:90,height:60,viewBox:(()=>{
            const minX=Math.min(...visibleNodes.map(node=>node.position.x))-20,minY=Math.min(...visibleNodes.map(node=>node.position.y))-20;
            return `${minX} ${minY} ${Math.max(...visibleNodes.map(node=>node.position.x+nodeWidth(node)))-minX} ${Math.max(...visibleNodes.map(node=>node.position.y+nodeHeight(node)))-minY}`;
          })(),'aria-label':'画布小地图',onPointerDown:event=>event.stopPropagation()},visibleNodes.map(node=>h('rect',{key:node.id,x:node.position.x,y:node.position.y,width:nodeWidth(node),height:nodeHeight(node),rx:8,fill:selected.includes(node.id)?'var(--home-brand-soft)':'var(--home-border-strong)',stroke:selected.includes(node.id)?'var(--home-brand)':'none',strokeWidth:1}))):null,
        ]),
        !simpleMode&&properties?h('aside',{className:'mov-flow-side mov-flow-properties'},[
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
          current&&inspectorTab==='输入'?h('div',null,(definition?.inputPorts||[]).map((input:any)=>{
            const edge=doc.edges.find(item=>item.target===current.id&&item.targetHandle===input.id),source=edge&&doc.nodes.find(item=>item.id===edge.source);
            const mode=current.inputSources?.[input.id]||'auto';const value=run?nodeInputs(run,current.id)[input.id]:mode==='manual'?current.config.manualInput??current.config.prompt:edge?undefined:current.config.manualInput??current.config.prompt;
            const sourceResults=edge&&run?.results?.filter((item:any)=>item.nodeId===edge.source&&['SUCCEEDED','REUSED'].includes(item.status))||[];
            return h('article',{key:input.id},[
              h('strong',null,`${input.name} · ${input.dataType} · ${mode==='manual'?'手动输入':'自动来源'}`),
              ['TEXT','VIDEO_PROMPT'].includes(input.dataType)?h('label',null,['输入来源',h('select',{className:'mov-ws-select',value:mode,onChange:event=>replace(current.id,{inputSources:{...current.inputSources,[input.id]:event.target.value}})},[
                h('option',{value:'auto'},edge?`上游：${source?.name||'节点产物'}`:'手动输入（未连接时自动使用）'),h('option',{value:'manual'},'手动输入'),
              ])]):null,
              edge?h('p',null,`上游：${source?.name||'节点'} · ${edge.sourceHandle}`):null,
              edge&&sourceResults.length?h('label',null,['上游版本',h('select',{className:'mov-ws-select',value:current.fixedInputs?.[input.id]||'',onChange:event=>{
                const fixedInputs={...(current.fixedInputs||{})};if(event.target.value)fixedInputs[input.id]=event.target.value;else delete fixedInputs[input.id];
                replace(current.id,{fixedInputs});
              }},[h('option',{value:''},`跟随当前产物（${run.currentResults?.[edge.source]||'最新'}）`),...sourceResults.map((item:any)=>h('option',{key:item.resultId,value:item.resultId},`${new Date(item.createdAt).toLocaleString()} · ${item.resultId.slice(0,8)}`))])]):null,
              h('pre',null,typeof value==='string'?value:JSON.stringify(value??'尚无有效输入',null,2)),
            ]);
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
            h('p',null,`此节点已记录 ${selectedHistory.length} 个结果版本。当前版本会供跟随当前产物的下游使用。`),
            ...selectedHistory.filter((item:any)=>['SUCCEEDED','REUSED'].includes(item.status)).map((item:any)=>button(
              `${run?.currentResults?.[current.id]===item.resultId?'当前产物':'设为当前产物'} · ${new Date(item.createdAt).toLocaleString()}`,
              ()=>command(async()=>setRun(await request('selectResult',{runId:run.id,nodeId:current.id,resultId:item.resultId}))),
              {key:`select-${item.resultId}`,disabled:busy||run?.currentResults?.[current.id]===item.resultId})),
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
        simpleMode&&assistantOpen?h('aside',{className:'mov-flow-assistant-panel','aria-label':'AI 创作与画布'},[
          h('div',{className:'mov-flow-actions'},[icon('spark'),h('h3',null,'AI 创作助手')]),
          h('p',{className:'mov-flow-assistant-note'},'告诉我你想制作什么视频，我会帮你准备创作内容。'),
          h('div',{className:'mov-flow-assistant-scroll'},[
            h('div',{className:'mov-flow-actions'},['video','image','director','script','prompt'].map((type:string)=>button(
              ({video:'视频',image:'图片',director:'AI 导演',script:'剧本',prompt:'优化描述'} as Record<string,string>)[type],()=>setComposerType(type),{'aria-pressed':composerType===type,key:type}))),
            current?h('small',null,`当前选中：${current.name}`):null,
            creativePlan?h('div',{className:'mov-flow-assistant-note','data-plan-status':creativePlan.status},[
              h('strong',null,creativePlan.summary),
              creativePlan.missingInformation.length?h('small',null,`还需要：${creativePlan.missingInformation.join('、')}`):null,
              creativePlan.nodeSpecs.length?h('small',null,`将添加：${creativePlan.nodeSpecs.map(item=>NODE_REGISTRY.get(item.type)?.name||item.type).join('、')}；不会自动运行。`):null,
              ...creativePlan.riskNotes.map((note:string)=>h('small',{key:note},note)),
            ]):null,
          ]),
          h('div',{className:'mov-flow-assistant-composer'},[
            h('textarea',{className:'mov-ws-textarea',value:composerText,onChange:event=>{setComposerText(event.target.value);setCreativePlan(null);},placeholder:'例如：一只橘猫在窗边追逐阳光，电影感，竖屏短视频。','aria-label':'创作想法',rows:4}),
            h('input',{ref:composerFilePicker,type:'file',accept:'image/*,video/mp4,video/quicktime,video/webm',hidden:true,onChange:event=>{setComposerFile(event.target.files?.[0]||null);setCreativePlan(null);}}),
            h('div',{className:'mov-flow-actions'},[
              button(composerFile?`已添加：${composerFile.name}`:'添加参考素材',()=>composerFilePicker.current?.click(),{'aria-label':'添加参考素材'}),
              composerFile?button('移除',()=>{setComposerFile(null);if(composerFilePicker.current)composerFilePicker.current.value='';}):null,
            ]),
            h('div',{className:'mov-flow-actions'},[
              button('准备创作步骤',submitComposer,{className:'mov-wb-button mov-ws-primary',disabled:busy}),
              button('在视频创作对话中继续',sendToCreativeConversation,{disabled:busy||!startSession}),
            ]),
            h('small',null,'打开视频创作对话时，当前画布内容会保留。'),
          ]),
        ]):null,
      assistantOpen&&!simpleMode?h('section',{className:'mov-flow-assistant','aria-label':'AI 流程助手'},[
        h('div',{className:'mov-flow-actions'},[h('strong',null,'创作下一步'),button('收起',()=>setAssistantOpen(false))]),
        h('p',null,simpleMode?'根据当前创作内容推荐下一步，不会调用模型。':'根据所选节点的真实输出类型推荐兼容操作；不会调用模型。'),
        h('div',{className:'mov-flow-actions'},[
          ...(()=>{
            const source=current||doc.nodes.find(node=>node.id===port?.node);if(!source)return [button('添加创作想法',()=>addBusiness('idea'))];
            const outputs=NODE_REGISTRY.get(source.type)?.outputPorts||[];
            const choices=[...NODE_REGISTRY.values()].filter(def=>outputs.some(out=>def.inputPorts.some(input=>input.dataType===out.dataType)))
              .filter(def=>!simpleMode||['creative','script','storyboard','prompt','generate-image','confirm','generate','output'].includes(def.type))
              .slice(0,5);
            return choices.map(def=>button(`接入 ${def.name}`,()=>{
              const out=outputs.find(item=>def.inputPorts.some(input=>input.dataType===item.dataType));const input=def.inputPorts.find(item=>item.dataType===out?.dataType);
              if(!out||!input)return;setPort({node:source.id,id:out.id});
              const target=newNode(def.type,{x:source.position.x+NODE_WIDTH+45,y:source.position.y});
              if(Object.hasOwn(target.config,'style')){target.config.style=doc.globalSettings?.style||'';target.overrides=[];}
              if(target.type==='confirm')for(const field of ['duration','ratio','resolution','audio'])target.config[field]=doc.globalSettings?.[field]??target.config[field];
              const next={...doc,nodes:[...doc.nodes,target],edges:[...doc.edges,{id:uid(),source:source.id,sourceHandle:out.id,target:target.id,targetHandle:input.id}]};
              try{parseDefinition(next);change(next);setSelected([target.id]);}catch(error){setIssue(error.message);}
            },{key:def.type,disabled:busy}));
          })(),
          button('添加 AI 导演',()=>addDirector(current?.type==='text'?undefined:undefined,current?.type==='text'?current.id:undefined),{disabled:busy}),
        ]),
      ]):null,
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
