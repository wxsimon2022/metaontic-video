import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const canvas = await readFile(new URL('../src/businesses/video-workflow/client.ts', import.meta.url), 'utf8');
const client = await readFile(new URL('../src/businesses/video-generation/client.ts', import.meta.url), 'utf8');

test('flow canvas keeps React hooks in a fixed order when opening a workflow', () => {
  const componentStart = canvas.indexOf('return function WorkflowView');
  const firstConditionalReturn = canvas.indexOf('if(!doc){', componentStart);
  assert.notEqual(componentStart, -1);
  assert.notEqual(firstConditionalReturn, -1);
  assert.doesNotMatch(canvas.slice(firstConditionalReturn), /React\.use(?:Effect|LayoutEffect|Memo|Callback|State|Ref)\s*\(/);
  assert.match(canvas.slice(componentStart, firstConditionalReturn), /React\.useEffect\(\(\)=>\{if\(pickerOpen\)/);
  assert.match(canvas.slice(firstConditionalReturn), /keyboardHandlers\.current=\{keydown,keyup,blur,paste\}/);
});

test('first-time entry uses one natural-language creation path and keeps templates secondary', () => {
  const emptyState = canvas.slice(canvas.indexOf("if(!doc){"), canvas.indexOf('if(snapshotOnly&&run)'));
  assert.match(emptyState, /创作想法/);
  assert.match(emptyState, /新建创作/);
  assert.match(emptyState, /createFromIdea/);
  assert.match(canvas, /planCreativeRequest\(\{workflow:base,request:requestText/);
  assert.match(canvas, /尚未生成媒体/);
  assert.match(emptyState, /使用模板/);
  assert.doesNotMatch(emptyState, /一句话生成视频|让图片动起来|AI 导演帮我创作|自由创作/);
  assert.match(emptyState, /继续之前的创作/);
  assert.match(emptyState, /WORKFLOW_TEMPLATES\.filter\(item=>item\.visible\)/);
  assert.match(emptyState, /h\('input',\{ref:startFilePicker/);
  assert.match(canvas, /focusNode\.type==='image'\?root\?\.querySelector/);
});

test('canvas toolbar stays compact and node actions only appear in context', () => {
  assert.match(canvas, /\.mov-flow-active\{height:100%;min-height:0;display:flex;flex-direction:column/);
  assert.match(canvas, /\.mov-flow-editor\{position:relative;display:grid;grid-template-columns:minmax\(0,1fr\);flex:1 1 auto;height:auto;min-height:0/);
  assert.match(canvas, /mov-flow-tools \.mov-wb-button\{width:36px;min-width:36px;height:36px/);
  assert.match(canvas, /button\('↖'.*'aria-label':'选择和框选工具'/);
  assert.match(canvas, /button\('✥'.*'aria-label':'平移画布工具'/);
  assert.doesNotMatch(canvas, /button\('创作工具',\(\)=>\{const rect=board\.current\.getBoundingClientRect\(\)/);
  assert.match(canvas, /top:-38px;right:0;z-index:2;opacity:0;pointer-events:none/);
  assert.match(canvas, /mov-flow-node:is\(:hover,\[aria-selected=true\],:focus-within\) \.mov-flow-node-more/);
});

test('canvas node content stays within the geometry used by ports and wires', () => {
  assert.match(canvas, /\.mov-flow-node\{box-sizing:border-box;/);
  assert.match(canvas, /\.mov-flow-node-content\{box-sizing:border-box;width:100%;min-width:0;max-width:100%/);
  assert.match(canvas, /\.mov-flow-node-content label\{display:grid;width:100%;min-width:0;max-width:100%/);
  assert.match(canvas, /\.mov-flow-node-content textarea\{box-sizing:border-box;width:100%;min-width:0;max-width:100%/);
  assert.match(canvas, /fill:selected\.includes\(node\.id\)\?'var\(--home-brand-soft\)'/);
});

test('first-time creation cards wrap their text and stay within narrow host panels', () => {
  assert.match(canvas, /\.mov-flow-start-grid\{box-sizing:border-box;display:grid!important;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(canvas, /\.mov-flow \.mov-flow-start-grid>\.mov-flow-start-card\.mov-wb-button\{box-sizing:border-box;display:grid!important;grid-auto-flow:row!important/);
  assert.match(canvas, /white-space:normal!important/);
  assert.match(canvas, /\.mov-flow-start-card strong,\.mov-flow-start-card small\{display:block!important;width:100%;max-width:100%;min-width:0;text-align:start;white-space:normal!important/);
  assert.match(canvas, /@container mov-panel-width \(max-width:560px\)\{\.mov-flow-start-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(canvas, /\.mov-flow\{box-sizing:border-box;width:100%;max-width:100%;min-width:0;[^}]*overflow-x:clip\}/);
});

test('quick and advanced modes share the same canvas, with ports hidden in quick mode', () => {
  assert.match(canvas, /className:'mov-flow-board','data-quick':simpleMode/);
  assert.match(canvas, /mov-flow-node\[data-quick=true\] \.mov-flow-ports\{display:none\}/);
  assert.match(canvas, /const businessTools=\[/);
  assert.match(canvas, /pendingConnection\?registryCandidates:simpleMode\?businessTools:registryCandidates/);
  assert.match(canvas, /专业编排/);
  assert.match(canvas, /当前为快速创作，切换到自由编排/);
  assert.match(canvas, /创作设置/);
  assert.match(canvas, /内容已修改，需要更新/);
  assert.match(canvas, /label:'视频描述'/);
});

test('V3.0.2 创作入口先本地规划，再原子地更新同一张画布', () => {
  assert.match(canvas, /const \[assistantOpen,setAssistantOpen\]=React\.useState\(true\)/);
  assert.match(canvas, /data-assistant':simpleMode&&assistantOpen/);
  assert.match(canvas, /aria-label':'AI 创作与画布'/);
  assert.match(canvas, /planCreativeRequest\(/);
  assert.match(canvas, /buildCreativePlan\(doc,plan/);
  assert.match(canvas, /creativePlanOrigin\(/);
  assert.match(canvas, /准备创作步骤/);
  assert.match(canvas, /data-plan-status':creativePlan\.status/);
  assert.match(canvas, /在视频创作对话中继续/);
  assert.match(canvas, /当前工作流：\$\{doc\.name\}/);
  assert.match(canvas, /所有付费操作须由用户在工作流中确认/);
  assert.match(canvas, /mov-flow-editor\[data-assistant=true\]/);
});

test('V3.0.3.1 desktop assistant sits left of canvas; narrow host uses overlay instead of stacking below', () => {
  assert.match(canvas, /\.mov-flow-editor\[data-assistant=true\]\[data-properties=false\]\{grid-template-columns:minmax\(300px,340px\) minmax\(0,1fr\)\}/);
  assert.match(canvas, /\.mov-flow-editor\[data-assistant=true\] \.mov-flow-board\{grid-column:2;grid-row:1\}/);
  assert.match(canvas, /\.mov-flow-assistant-panel\{[^}]*grid-column:1;grid-row:1/);
  assert.match(canvas, /@container mov-panel-width \(max-width:900px\)\{\.mov-flow-editor\[data-assistant=true\][^}]*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(canvas, /\.mov-flow-assistant-panel\{position:absolute;inset:0 auto 0 0;z-index:7/);
  assert.doesNotMatch(canvas, /grid-template-rows:minmax\(320px,1fr\) auto;height:auto;min-height:680px/);
  assert.match(canvas, /告诉我你想制作什么视频，我会帮你准备创作内容。/);
  assert.match(canvas, /mov-flow-assistant-scroll/);
  assert.match(canvas, /mov-flow-assistant-composer/);
  assert.match(canvas, /container-type:inline-size;container-name:mov-panel-width/);
  assert.match(canvas, /@container mov-panel-width \(max-width:900px\)/);
  assert.match(canvas, /准备创作步骤/);
  assert.match(canvas, /添加参考素材/);
  assert.match(canvas, /打开视频创作对话时，当前画布内容会保留。/);
});

test('V3.0.3.1 video creation node is a content card with readable model and compact shared controls', () => {
  assert.match(canvas, /VIDEO_NODE_WIDTH=392/);
  assert.match(canvas, /mov-flow-node-video/);
  assert.match(canvas, /mov-flow-media-preview/);
  assert.match(canvas, /mov-flow-media-placeholder/);
  assert.match(canvas, /mov-flow-parameter-strip/);
  assert.match(canvas, /mov-ws-select','aria-label':'视频画幅'/);
  assert.match(canvas, /mov-ws-select','aria-label':'视频清晰度'/);
  assert.match(canvas, /videoModelLabel\(capabilities\?\.model\)/);
  assert.match(canvas, /mov-ws-primary mov-flow-generation-primary/);
  assert.match(canvas, /const \[minimapOpen,setMinimapOpen\]=React\.useState\(false\)/);
  assert.match(canvas, /visibleNodes\.length&&minimapOpen\?h\('svg',\{className:'mov-flow-minimap'/);
  assert.match(canvas, /隐藏小地图/);
  assert.match(canvas, /videoCapabilities|native_audio_supported===true/);
  assert.match(canvas, /等待费用确认/);
  assert.ok(canvas.includes('handlers.current.attachReferenceImage(node.id,asset)'));
  assert.doesNotMatch(canvas, /描述来源：\$\{/);
});

test('Spotlight opens from Space, slash, and the existing platform shortcut', () => {
  assert.match(canvas, /event\.key===' '\&\&spacePressed\.current/);
  assert.match(canvas, /event\.key==='\/'\&\&!modifier/);
  assert.match(canvas, /if\(modifier\&\&key==='k'\)/);
});

test('quick mode runs required upstream steps once and keeps regeneration local', () => {
  assert.match(canvas, /simpleMode\&\&!hasResult\?startMode\('RUN_TO_NODE',nodeId,true\):startMode\('RUN_NODE',nodeId,false\)/);
  assert.match(canvas, /button\('运行流程'/);
  assert.match(canvas, /生成视频/);
});

test('canvas wires and ports visually identify supported data types', () => {
  assert.match(canvas, /path\[data-type="TEXT"\]/);
  assert.match(canvas, /path\[data-type="IMAGE_ASSET"\]/);
  assert.match(canvas, /path\[data-type="VIDEO_ASSET"\]/);
  assert.match(canvas, /'data-type':output\.dataType/);
});

test('canvas exposes select, pan, text, and media import tools without opening persistent panels', () => {
  for (const label of ['选择和框选工具', '平移画布工具', '导入图片或视频素材', '添加文本节点']) assert.ok(canvas.includes(label));
  assert.match(canvas, /multiple:true,accept:'image\/\*,video\/mp4,video\/quicktime,video\/webm'/);
  assert.match(canvas, /nodes:\[\.\.\.base\.nodes,\.\.\.nodes\]/);
  assert.match(canvas, /edges:\[\.\.\.base\.edges,\.\.\.edges\]/);
});

test('canvas selection and pan tools use distinct pointer gestures', () => {
  assert.match(canvas, /const panMode=spacePressed\.current\|\|canvasTool==='pan'/);
  assert.match(canvas, /event\.shiftKey\|\|canvasTool==='select'/);
  assert.match(canvas, /button\('＋',\(\)=>\{const rect=board\.current\.getBoundingClientRect\(\);openPicker/);
});

test('node actions are available from an explicit more button and use the safe quick-run path', () => {
  assert.match(canvas, /className:'mov-flow-node-more','aria-label':`更多操作：\$\{node\.name\}`/);
  assert.match(canvas, /nodeHandlers\.current\.runNode\(contextMenu\.nodeId\)/);
});

test('node resizing persists dimensions and updates canvas geometry without changing business inputs', () => {
  assert.match(canvas, /className:'mov-flow-node-resize'/);
  assert.match(canvas, /kind:'resize'/);
  assert.match(canvas, /width:Math\.max\(180,Math\.min\(900,/);
  assert.match(canvas, /height:Math\.max\(110,Math\.min\(1200,/);
  assert.match(canvas, /position:\{\.\.\.node\.position,\s*width:/);
  assert.match(canvas, /当前缩放比例/);
});

test('connected ports are visually marked and node editing is reachable in quick mode', () => {
  assert.match(canvas, /data-connected':connectedInputs\.includes\(input\.id\)/);
  assert.match(canvas, /data-connected':connectedOutputs\.includes\(output\.id\)/);
  assert.match(canvas, /setSimpleMode\(false\);setProperties\(true\)/);
});

test('video generation exposes its description, compatible inputs, settings, model, and history in the node', () => {
  assert.match(canvas, /node\.type==='generate'\?h\('div',\{className:'mov-flow-generation-config'\}/);
  assert.match(canvas, /label:'视频描述'/);
  assert.match(canvas, /videoModelLabel\(capabilities\?\.model\)/);
  assert.match(canvas, /attachReferenceImage\(node\.id,asset\)/);
  assert.match(canvas, /history\?\.length>1/);
  assert.doesNotMatch(canvas, /描述来源：\$\{/);
  assert.match(canvas, /native_audio_supported===true/);
  assert.match(canvas, /inputSources:\{\.\.\.node\.inputSources,text:source,prompt:source\}/);
  assert.match(canvas, /change\(parseDefinition\(next\)\);setSelected\(\[target\.id\]\);setNotice\('参考图片已关联/);
  assert.ok(canvas.includes("inlineManagedImage?h('small',null,'此素材由视频制作节点管理"));
  assert.match(canvas, /createVideoBranch\(node\.id,currentResultId\)/);
  assert.match(canvas, /重新确认费用/);
});

test('角色图转视频模板 uses registered nodes, focuses its first input, and does not auto-run', () => {
  assert.match(canvas, /id==='image-video'\?'generate-image'/);
  assert.match(canvas, /await open\(value\);[\s\S]*setSelected\(\[focusNode\.id\]\)/);
  assert.match(canvas, /已准备好后续视频步骤|尚未运行，生成前仍需重新确认费用/);
  assert.match(canvas, /WORKFLOW_TEMPLATES\.filter\(item=>item\.visible/);
});

test('flow canvas render exceptions produce a recoverable panel instead of a blank workbench', () => {
  assert.match(client, /class WorkflowRenderBoundary extends ReactComponent/);
  assert.match(client, /流程画布暂时无法显示。/);
  assert.match(client, /WorkflowRenderBoundary,\{component,componentProps:props\}/);
});
