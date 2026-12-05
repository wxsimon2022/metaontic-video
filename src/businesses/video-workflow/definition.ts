export const WORKFLOW_PATH = '/metaontic-video/workflows-v1';
export const TYPES = ['TEXT', 'IMAGE_ASSET', 'VIDEO_ASSET', 'CREATIVE_PLAN', 'SCRIPT', 'STORYBOARD', 'VIDEO_PROMPT', 'GENERATION_CONFIG', 'CONFIRMATION', 'VIDEO_TASK', 'VIDEO_ARTIFACT'] as const;
type DataType = typeof TYPES[number];
type ConfigValue = string | number | boolean;
export type WorkflowNode = { id: string; type: string; name: string; position: { x: number; y: number; width?:number; height?:number }; config: Record<string, ConfigValue>; draftText?:string; overrides?:string[];inputSources?:Record<string,'auto'|'manual'>;fixedInputs?:Record<string,string> };
export type WorkflowEdge = { id: string; source: string; sourceHandle: string; target: string; targetHandle: string };
export type WorkflowComposite = {id:string;type:'ai-director';name:string;memberNodeIds:string[];position:{x:number;y:number};collapsed:boolean};
export type WorkflowGlobalSettings = {duration:number;ratio:'16:9'|'9:16';resolution:'480p'|'720p';audio:boolean;style:string};
export type WorkflowDefinition = { id: string; name: string; description: string; schemaVersion: 1; revision: number; nodes: WorkflowNode[]; edges: WorkflowEdge[]; viewport: { x: number; y: number; zoom: number }; createdAt: string; updatedAt: string; composites?:WorkflowComposite[];globalSettings?:WorkflowGlobalSettings };
type Port = { id: string; name: string; dataType: DataType; required: boolean; multiple: boolean };
type Field = { kind: 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'url' | 'asset'; label: string; required?: boolean; options?: string[]; min?: number; max?: number };
export type NodeDefinition = {
  type: string; version: 1; name: string; description: string; category: string; icon: string;
  inputPorts: Port[]; outputPorts: Port[]; configSchema: Record<string, Field>;
  defaultConfig: Record<string, ConfigValue>; executionPolicy: 'local' | 'text' | 'confirmation' | 'host-media' | 'host-image';
};
const port = (id: string, name: string, dataType: DataType, required = true): Port => ({ id, name, dataType, required, multiple: false });
const text = port('text', '文本', 'TEXT');
const image = port('image', '参考图片', 'IMAGE_ASSET', false);
const video = port('reference', '参考视频', 'VIDEO_ASSET', false);
const creative = port('creative', '创意方案', 'CREATIVE_PLAN',false);
const script = port('script', '剧本', 'SCRIPT',false);
const storyboard = port('storyboard', '分镜', 'STORYBOARD',false);
const prompt = port('prompt', '视频提示词', 'VIDEO_PROMPT');
const confirmation = port('approval', '制作确认', 'CONFIRMATION');
const artifact = port('artifact', '视频作品', 'VIDEO_ARTIFACT');
const field = (kind: Field['kind'], label: string, extra: Partial<Field> = {}): Field => ({ kind, label, ...extra });
const node = (type: string, name: string, category: string, description: string, inputPorts: Port[], outputPorts: Port[],
  configSchema: NodeDefinition['configSchema'], defaultConfig: NodeDefinition['defaultConfig'], executionPolicy: NodeDefinition['executionPolicy'], icon: string): NodeDefinition =>
  ({ type, version: 1, name, category, description, inputPorts, outputPorts, configSchema, defaultConfig, executionPolicy, icon });
const agentFields = { instruction: field('textarea', '任务说明'), style: field('text', '创作风格') };
const agentDefaults = { instruction: '', style: '' };
const generationFields = {
  prompt: field('textarea','视频提示词'),
  duration: field('number', '视频时长（秒）', { required: true, min: 4, max: 30 }),
  ratio: field('select', '画幅', { options: ['16:9', '9:16'], required: true }),
  resolution: field('select', '清晰度', { options: ['480p', '720p'], required: true }),
  audio: field('boolean', '原生音频'),
};
export const NODE_REGISTRY = new Map([
  node('text', '文本输入', '输入', '填写创作想法或完整提示词', [], [text], { value: field('textarea', '创作想法或完整提示词', { required: true }) }, { value: '' }, 'local', 'file'),
  node('image', '图片输入', '输入', '引用可访问的 HTTPS 图片', [], [image], { url: field('url', '图片地址'), asset: field('asset', '工作区图片'),purpose:field('select','参考用途',{options:['人物','场景','商品','动作','视觉风格']}) }, { url: '', asset: '',purpose:'视觉风格' }, 'local', 'image'),
  node('video', '视频输入', '输入', '引用可访问的 HTTPS 参考视频', [], [video], { url: field('url', '视频地址'), asset: field('asset', '工作区视频'),purpose:field('select','参考用途',{options:['人物','场景','商品','动作','视觉风格']}) }, { url: '', asset: '',purpose:'动作' }, 'local', 'video'),
  node('creative', '创意增强', 'AI 创作', '使用专业创意规则完善原始想法', [{...text,required:false}], [creative], {...agentFields,manualInput:field('textarea','独立创作输入')}, {...agentDefaults,manualInput:''}, 'text', 'spark'),
  node('script', '剧本生成', 'AI 创作', '根据创意方案撰写剧本', [{...creative,required:false}], [script], {...agentFields,manualInput:field('textarea','独立剧本需求')}, {...agentDefaults,manualInput:''}, 'text', 'text'),
  node('storyboard', '分镜设计', 'AI 创作', '将剧本组织为镜头和动作', [{...script,required:false}], [storyboard], {...agentFields,manualInput:field('textarea','独立分镜输入')}, {...agentDefaults,manualInput:''}, 'text', 'image'),
  node('prompt', '提示词生成', 'AI 创作', '根据文本或分镜编写视频提示词', [{ ...text, required: false }, { ...storyboard, required: false }, {...image,required:false}], [prompt], {...agentFields,manualInput:field('textarea','独立提示词需求')}, {...agentDefaults,manualInput:''}, 'text', 'spark'),
  node('confirm', '人工确认', '流程控制', '审阅一次制作的实际输入与参数', [{ ...text, required: false }, { ...prompt, required: false }, image, video], [confirmation], generationFields,
    { duration: 15, ratio: '9:16', resolution: '720p', audio: true }, 'confirmation', 'check'),
  node('generate-image', '图片生成', '媒体生成', '使用现有 Seedream 角色定妆参考图能力', [{...text,required:false}], [image],
    { manualInput:field('textarea','图片生成内容'),style:field('text','画面风格',{required:true}), characterType:field('select','角色类型',{options:['stylized','realistic'],required:true}) },
    {manualInput:'',style:'',characterType:'stylized'}, 'host-image', 'image'),
  node('generate', '视频生成', '媒体生成', '复用现有视频任务执行器；确认后提交至 DSH 会话', [{...confirmation,required:false},{...text,required:false},{...prompt,required:false},image,video], [artifact],
    generationFields, {duration:15,ratio:'9:16',resolution:'720p',audio:true,prompt:''}, 'host-media', 'video'),
  node('output', '作品输出', '流程控制', '引用已有成片', [artifact], [artifact], {}, {}, 'local', 'folder'),
].map(def => [def.type, def] as const));

export const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value) && !Object.hasOwn(Object.prototype, value);
const object = (value: unknown): value is Record<string, any> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const keys = (value: Record<string, any>, valid: string[]) => Object.keys(value).every(key => valid.includes(key));
const bound = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 100000;
const date = (value: unknown) => typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
const str = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
export function safeMediaUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
}
export function parseDefinition(value: unknown): WorkflowDefinition {
  if (!object(value) || !keys(value, ['id','name','description','schemaVersion','revision','nodes','edges','viewport','createdAt','updatedAt','composites','globalSettings']) ||
      !isId(value.id) || !str(value.name, 120) || !value.name.trim() || !str(value.description, 2000) || value.schemaVersion !== 1 ||
      !Number.isSafeInteger(value.revision) || value.revision < 0 || !date(value.createdAt) || !date(value.updatedAt) ||
      !Array.isArray(value.nodes) || value.nodes.length > 100 || !Array.isArray(value.edges) || value.edges.length > 200 ||
      !object(value.viewport) || !keys(value.viewport, ['x','y','zoom']) || !bound(value.viewport.x) || !bound(value.viewport.y) ||
      !bound(value.viewport.zoom) || value.viewport.zoom < .2 || value.viewport.zoom > 3) throw Error('工作流结构或版本无效。');
  const nodeIds = new Set();
  for (const row of value.nodes) {
    if (!object(row) || !keys(row, ['id','type','name','position','config','draftText','overrides','inputSources','fixedInputs']) || !isId(row.id) || nodeIds.has(row.id) || !str(row.name,120) ||
        !object(row.position) || !keys(row.position,['x','y','width','height']) || !bound(row.position.x) || !bound(row.position.y) ||
        row.position.width!==undefined&&(!Number.isFinite(row.position.width)||row.position.width<180||row.position.width>900)||
        row.position.height!==undefined&&(!Number.isFinite(row.position.height)||row.position.height<110||row.position.height>1200)||!object(row.config)) throw Error('存在无效或重复的节点。');
    nodeIds.add(row.id);
    const type = NODE_REGISTRY.get(row.type);
    if (!type || !keys(row.config, Object.keys(type.configSchema))) throw Error(`节点「${row.name}」的类型或配置字段无效。`);
    if(row.draftText!==undefined&&(!['creative','script','storyboard','prompt'].includes(row.type)||!str(row.draftText,16000)))throw Error(`节点「${row.name}」的手动稿无效。`);
    if(row.overrides!==undefined&&(!Array.isArray(row.overrides)||row.overrides.some((field:any)=>typeof field!=='string'||!Object.hasOwn(type.configSchema,field))))throw Error(`节点「${row.name}」的全局参数覆盖无效。`);
    if(row.inputSources!==undefined&&(!object(row.inputSources)||Object.entries(row.inputSources).some(([id,mode])=>!type.inputPorts.some(input=>input.id===id)||!['auto','manual'].includes(String(mode))||mode==='manual'&&!['TEXT','VIDEO_PROMPT'].includes(type.inputPorts.find(input=>input.id===id)?.dataType||''))))throw Error(`节点「${row.name}」的输入来源无效。`);
    if(row.fixedInputs!==undefined&&(!object(row.fixedInputs)||Object.entries(row.fixedInputs).some(([id,resultId])=>!type.inputPorts.some(input=>input.id===id)||!isId(resultId))))throw Error(`节点「${row.name}」的固定产物版本无效。`);
    for (const [id, entry] of Object.entries(row.config)) {
      const spec = type.configSchema[id];
      const valid = spec.kind === 'boolean' ? typeof entry === 'boolean' :
        spec.kind === 'number' ? Number.isInteger(entry) && Number(entry) >= spec.min && Number(entry) <= spec.max :
        str(entry, spec.kind === 'textarea' ? 16000 : 2000) &&
          (!spec.options || spec.options.includes(entry)) && (spec.kind !== 'url' || !entry || safeMediaUrl(entry)) && (spec.kind !== 'asset' || !entry || isId(entry));
      if (!valid) throw Error(`节点「${row.name}」的「${spec.label}」无效。`);
    }
  }
  const composites=value.composites??[];
  if(!Array.isArray(composites)||composites.length>20)throw Error('组合节点结构无效。');
  const compositeIds=new Set<string>(),members=new Set<string>();
  for(const group of composites){
    if(!object(group)||!keys(group,['id','type','name','memberNodeIds','position','collapsed'])||!isId(group.id)||nodeIds.has(group.id)||compositeIds.has(group.id)||
      group.type!=='ai-director'||!str(group.name,120)||!Array.isArray(group.memberNodeIds)||group.memberNodeIds.length<2||group.memberNodeIds.length>12||
      !object(group.position)||!keys(group.position,['x','y'])||!bound(group.position.x)||!bound(group.position.y)||typeof group.collapsed!=='boolean')throw Error('组合节点结构无效。');
    compositeIds.add(group.id);
    for(const id of group.memberNodeIds){if(!isId(id)||!nodeIds.has(id)||members.has(id))throw Error('组合节点引用了无效或重复的内部节点。');members.add(id);}
    const types=group.memberNodeIds.map((id:string)=>value.nodes.find((item:any)=>item.id===id)?.type);
    if(!['creative','script','storyboard','prompt'].every(type=>types.includes(type)))throw Error('AI 导演组合需要创意、剧本、分镜和提示词真实节点。');
  }
  const globalSettings=value.globalSettings??{duration:15,ratio:'9:16',resolution:'720p',audio:true,style:''};
  if(!object(globalSettings)||!keys(globalSettings,['duration','ratio','resolution','audio','style'])||!Number.isInteger(globalSettings.duration)||globalSettings.duration<4||globalSettings.duration>30||
    !['16:9','9:16'].includes(globalSettings.ratio)||!['480p','720p'].includes(globalSettings.resolution)||typeof globalSettings.audio!=='boolean'||!str(globalSettings.style,2000))throw Error('全局创作参数无效。');
  const edgeIds = new Set();
  for (const edge of value.edges) {
    if (!object(edge) || !keys(edge,['id','source','sourceHandle','target','targetHandle']) ||
        ![edge.id,edge.source,edge.sourceHandle,edge.target,edge.targetHandle].every(isId) || edgeIds.has(edge.id)) throw Error('存在无效或重复的连接。');
    edgeIds.add(edge.id);
  }
  const workflow = {...value,composites,globalSettings} as WorkflowDefinition;
  const graph = inspectGraph(workflow, false);
  if (graph.issues.length) throw Error(graph.issues[0].message);
  return workflow;
}

export function inspectGraph(workflow: WorkflowDefinition, run = true) {
  const nodes = new Map(workflow.nodes.map(item => [item.id, item]));
  const pending = new Map(workflow.nodes.map(item => [item.id, 0]));
  const outgoing = new Map<string, string[]>();
  const inputKeys = new Set<string>();
  const issues: { nodeId?: string; message: string }[] = [];
  for (const edge of workflow.edges) {
    const source = nodes.get(edge.source), target = nodes.get(edge.target);
    const out = NODE_REGISTRY.get(source?.type)?.outputPorts.find(item => item.id === edge.sourceHandle);
    const input = NODE_REGISTRY.get(target?.type)?.inputPorts.find(item => item.id === edge.targetHandle);
    const key = `${edge.target}:${edge.targetHandle}`;
    if (!out || !input || out.dataType !== input.dataType || edge.source === edge.target || inputKeys.has(key)) {
      issues.push({ nodeId: edge.target, message: `节点「${target?.name || edge.target}」的连接无效、类型不兼容或端口已连接。` });
      continue;
    }
    inputKeys.add(key);
    pending.set(target.id, pending.get(target.id) + 1);
    const children = outgoing.get(source.id) || [];
    children.push(target.id);
    outgoing.set(source.id, children);
  }
  const order = workflow.nodes.filter(item => pending.get(item.id) === 0).map(item => item.id);
  for (let index = 0; index < order.length; index++) {
    for (const child of outgoing.get(order[index]) || []) {
      pending.set(child, pending.get(child) - 1);
      if (pending.get(child) === 0) order.push(child);
    }
  }
  if (order.length !== workflow.nodes.length) issues.push({ nodeId: workflow.nodes.find(item => !order.includes(item.id))?.id, message: '工作流存在循环依赖。' });
  if (run && !workflow.nodes.length) issues.push({ message: '请先添加节点。' });
  if (run) for (const item of workflow.nodes) {
    const def = NODE_REGISTRY.get(item.type);
    const connected = (portId: string) => inputKeys.has(`${item.id}:${portId}`);
    const textInputs={creative:['text'],script:['creative'],storyboard:['script'],prompt:['text','storyboard','image'],confirm:['text','prompt','image','video'],
      'generate-image':['text'],generate:['text','prompt','image','reference']}[item.type]||[];
    const hasText=textInputs.some(connected)||item.type==='generate'&&workflow.edges.some(edge=>edge.target===item.id&&edge.targetHandle==='approval'&&workflow.nodes.find(node=>node.id===edge.source)?.type==='confirm');
    const manual=String(item.config.manualInput||item.config.prompt||'').trim();
    const needsText=['creative','script','storyboard','prompt','confirm','generate-image','generate'].includes(item.type)&&!hasText&&!manual;
    const emptyField = Object.entries(def.configSchema).find(([key, spec]) => spec.required && (item.config[key] === undefined || String(item.config[key]).trim() === ''));
    const missingInput = def.inputPorts.find(input => input.required && !connected(input.id));
    if (['image','video'].includes(item.type) && !item.config.url && !item.config.asset) issues.push({nodeId:item.id,message:`节点「${item.name}」需要选择工作区素材或填写 HTTPS 地址。`});
    if (needsText || emptyField || missingInput) issues.push({ nodeId: item.id, message: `节点「${item.name}」缺少${emptyField?.[1].label || missingInput?.name || '上游提示词或文本'}。` });
  }
  return { order, issues, outgoing };
}

export function portableDefinition(workflow: WorkflowDefinition): WorkflowDefinition {
  return {...workflow,nodes:workflow.nodes.map(node=>node.config.asset?{...node,config:{...node.config,asset:''}}:node)};
}

/** Stable dependency snapshot used to decide whether display-only edits should invalidate approval. */
export function workflowDependencySnapshot(workflow:WorkflowDefinition,targetIds:string[]){
  const ids=new Set(targetIds),todo=[...targetIds];
  while(todo.length){const target=todo.pop()!,node=workflow.nodes.find(item=>item.id===target);for(const edge of workflow.edges)if(edge.target===target&&node?.inputSources?.[edge.targetHandle]!=='manual'&&!node?.fixedInputs?.[edge.targetHandle]&&!ids.has(edge.source)){ids.add(edge.source);todo.push(edge.source);}}
  return {nodes:workflow.nodes.filter(node=>ids.has(node.id)).map(({id,type,config,draftText,inputSources,fixedInputs})=>({id,type,config,draftText,inputSources,fixedInputs})).sort((a,b)=>a.id.localeCompare(b.id)),
    edges:workflow.edges.filter(edge=>ids.has(edge.source)&&ids.has(edge.target)&&workflow.nodes.find(node=>node.id===edge.target)?.inputSources?.[edge.targetHandle]!=='manual'&&!workflow.nodes.find(node=>node.id===edge.target)?.fixedInputs?.[edge.targetHandle]).map(edge=>[edge.source,edge.sourceHandle,edge.target,edge.targetHandle]).sort()};
}
