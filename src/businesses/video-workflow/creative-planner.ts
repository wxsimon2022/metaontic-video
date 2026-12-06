import { NODE_REGISTRY, parseDefinition, type WorkflowDefinition, type WorkflowNode, type WorkflowEdge } from './definition.js';
import { newNode, WORKFLOW_TEMPLATES } from './templates.js';

export type CreativePlanRoute = 'DIRECT' | 'TEMPLATE' | 'RULE_BASED' | 'AGENT_ASSISTED' | 'CLARIFICATION';
export type CreativeIntent = 'text-to-video' | 'image-to-video' | 'video-reference' | 'image-generation' | 'director-video' | 'script-writing' | 'prompt-optimization' | 'unsupported';
type PlanNode = { key: string; type: string; config?: Record<string, unknown> };
type PlanConnection = { sourceKey: string; sourceHandle: string; targetKey: string; targetHandle: string };
export type CreativePlan = {
  id: string; schemaVersion: 1; workflowId: string; baseRevision: number; route: CreativePlanRoute; intent: CreativeIntent;
  summary: string; userRequirements: string; nodeSpecs: PlanNode[]; connections: PlanConnection[];
  composites?: { name: string; memberKeys: string[] }[]; focusKey?: string; missingInformation: string[]; riskNotes: string[];
  templateId?: string; status: 'READY' | 'NEEDS_INPUT' | 'UNSUPPORTED';
};
export type CreativePlanInput = {
  workflow: Pick<WorkflowDefinition, 'id' | 'revision' | 'globalSettings'>;
  request: string; preferredType?: 'video' | 'image' | 'director' | 'script' | 'prompt';
  templateId?: string; attachmentKind?: 'image' | 'video'; sourceNodeType?: string;
  videoCapability?: Record<string, any> | null; modelAvailable?: boolean; id?: string;
};

const directorIntent = /AI\s*导演|剧情短片|故事短片|设计.{0,8}(剧情|故事|分镜)|生成.{0,8}(剧本|分镜)|人物设定.{0,8}短片/i;
const productIntent = /带货|商品宣传|商品视频|产品广告|商品广告/i;
const getNode = (type: string) => NODE_REGISTRY.get(type);
const ports = (type: string) => getNode(type);

function planBase(input: CreativePlanInput, route: CreativePlanRoute, intent: CreativeIntent, summary: string,
  status: CreativePlan['status'], missingInformation: string[] = [], riskNotes: string[] = []): CreativePlan {
  return { id: input.id || crypto.randomUUID(), schemaVersion: 1, workflowId: input.workflow.id, baseRevision: input.workflow.revision,
    route, intent, summary, userRequirements: input.request.trim(), nodeSpecs: [], connections: [], missingInformation,
    riskNotes, status };
}

function ready(input: CreativePlanInput, fields: Pick<CreativePlan, 'route' | 'intent' | 'summary' | 'nodeSpecs' | 'connections'> & Partial<Pick<CreativePlan, 'composites' | 'focusKey' | 'templateId' | 'riskNotes'>>): CreativePlan {
  return { ...planBase(input, fields.route, fields.intent, fields.summary, 'READY', [], fields.riskNotes || []), ...fields, status: 'READY' };
}

function connection(sourceKey: string, sourceType: string, targetKey: string, targetType: string, dataType: string, targetPort?: string): PlanConnection {
  const output = ports(sourceType)?.outputPorts.find(item => item.dataType === dataType);
  const inputs = ports(targetType)?.inputPorts || [];
  const input = (targetPort && inputs.find(item => item.id === targetPort && item.dataType === dataType)) || inputs.find(item => item.dataType === dataType);
  if (!output || !input) throw Error(`创作方案端口不兼容：${sourceType} → ${targetType}（${dataType}）。`);
  return { sourceKey, sourceHandle: output.id, targetKey, targetHandle: input.id };
}

/** Local-first planning. It does not call an Agent, model, or media task. */
export function planCreativeRequest(input: CreativePlanInput): CreativePlan {
  const request = input.request.trim();
  const selected = input.sourceNodeType;
  const attached = input.attachmentKind;
  const imageSource = attached === 'image' || selected === 'image' || selected === 'generate-image';
  const videoSource = attached === 'video' || selected === 'video';
  const chosen = input.templateId || '';
  const preferred = input.preferredType || 'video';
  const useDirector = preferred === 'director' || chosen === 'professional' || (!chosen && preferred === 'video' && directorIntent.test(request));
  const capability = input.videoCapability;
  const risks: string[] = [];
  if (input.modelAvailable === false) risks.push('尚未读取到可用视频模型；开始生成前需要先完成模型配置。');

  if (productIntent.test(request) || chosen === 'commerce') {
    return planBase(input, 'CLARIFICATION', 'unsupported', '当前流程画布尚未接入商品创作能力，没有创建无法运行的步骤。', 'UNSUPPORTED', ['商品创作节点尚不可用']);
  }
  if (chosen && !WORKFLOW_TEMPLATES.some(item => item.id === chosen && item.visible)) {
    return planBase(input, 'CLARIFICATION', 'unsupported', '所选创作模板当前不可用。', 'UNSUPPORTED', ['选择当前已启用的创作方式']);
  }
  if (chosen === 'image' && !imageSource) return planBase(input, 'CLARIFICATION', 'image-to-video', '请先添加参考图片，再准备图片转视频步骤。', 'NEEDS_INPUT', ['参考图片']);
  if (chosen === 'character' && !imageSource) return planBase(input, 'CLARIFICATION', 'unsupported', '人物参考视频需要人物参考图片。', 'NEEDS_INPUT', ['人物参考图片']);
  if (chosen === 'image-video' && !request) return planBase(input, 'CLARIFICATION', 'image-generation', '先写一句想生成的角色或画面，再准备图片和视频步骤。', 'NEEDS_INPUT', ['图片描述和视频动作描述']);
  if ((attached || imageSource || videoSource) && ['script', 'prompt'].includes(preferred)) {
    return planBase(input, 'CLARIFICATION', 'unsupported', '当前创作步骤不能使用所选媒体素材，素材没有被引用。', 'UNSUPPORTED', ['选择视频创作或 AI 导演方式'], risks);
  }

  if (!request && !attached && !selected) return planBase(input, 'CLARIFICATION', 'text-to-video', '先写一句创作想法，或添加一份参考素材。', 'NEEDS_INPUT', ['创作描述或参考素材'], risks);
  if ((imageSource || videoSource) && preferred === 'video' && !request) {
    return planBase(input, 'CLARIFICATION', videoSource ? 'video-reference' : 'image-to-video',
      videoSource ? '还需要说明新视频要呈现什么内容。' : '还需要描述图片中的画面要如何运动。', 'NEEDS_INPUT', ['视频描述或动作描述'], risks);
  }
  if (useDirector && !request) return planBase(input, 'CLARIFICATION', 'director-video', '先写下故事想法，AI 导演才能准备创作方案。', 'NEEDS_INPUT', ['创作想法'], risks);
  const createsVideo = preferred === 'video' || useDirector || chosen === 'character' || chosen === 'image-video';
  if (createsVideo && imageSource && capability?.reference_image_supported === false) {
    return planBase(input, 'CLARIFICATION', 'image-to-video', '当前视频模型不支持参考图片，已停止规划以免素材被忽略。', 'UNSUPPORTED', ['选择支持图片参考的视频模型'], risks);
  }
  if (createsVideo && videoSource && capability?.reference_video_supported === false) {
    return planBase(input, 'CLARIFICATION', 'video-reference', '当前视频模型不支持参考视频，已停止规划以免素材被忽略。', 'UNSUPPORTED', ['选择支持视频参考的视频模型'], risks);
  }
  const maxSeconds = Number(capability?.supported_durations_ms?.max) / 1000;
  const duration = Number(input.workflow.globalSettings?.duration || 15);
  if (createsVideo && Number.isFinite(maxSeconds) && maxSeconds > 0 && duration > maxSeconds) {
    return planBase(input, 'CLARIFICATION', imageSource ? 'image-to-video' : 'text-to-video',
      `当前默认时长为 ${duration} 秒，超过所选模型单段上限 ${maxSeconds} 秒。`, 'NEEDS_INPUT', ['调整视频时长或选择支持该时长的模型'], risks);
  }
  if ((imageSource || videoSource) && createsVideo && capability?.model_name &&
    (imageSource && capability.reference_image_supported !== true || videoSource && capability.reference_video_supported !== true)) {
    risks.push('模型能力未确认支持此参考素材；保留了素材引用，运行前仍会再次校验。');
  } else if ((imageSource || videoSource) && createsVideo && !capability?.model_name) {
    risks.push('尚未读取当前模型的素材参考能力；素材不会被静默移除，运行前还会再次校验。');
  }

  const specs: PlanNode[] = [];
  const edges: PlanConnection[] = [];
  const add = (key: string, type: string, config: Record<string, unknown> = {}) => specs.push({ key, type, config });
  const attachReference = (targetKey: string, targetType: string) => {
    if (attached) {
      add('reference', attached, { purpose: '动作' });
      edges.push(connection('reference', attached, targetKey, targetType, attached === 'image' ? 'IMAGE_ASSET' : 'VIDEO_ASSET'));
    } else if (selected && (imageSource || videoSource)) {
      const dataType = videoSource ? 'VIDEO_ASSET' : 'IMAGE_ASSET';
      if (!ports(selected)?.outputPorts.some(item => item.dataType === dataType)) throw Error('当前选中内容没有可引用的素材输出。');
      edges.push(connection('@selected', selected, targetKey, targetType, dataType));
    }
  };

  if (chosen === 'image-video') {
    if (capability?.reference_image_supported === false) return planBase(input, 'CLARIFICATION', 'image-to-video',
      '当前视频模型不支持图片参考，不能安全使用先生成图片再制作视频的流程。', 'UNSUPPORTED', ['选择支持图片参考的视频模型'], risks);
    if (!capability?.model_name) risks.push('尚未确认当前视频模型支持图片参考；运行前会再次校验。');
    add('picture', 'generate-image', { manualInput: request, style: '电影级真实光影，主体外观清晰稳定', characterType: 'stylized' });
    add('video', 'generate', { prompt: '' });
    edges.push(connection('picture', 'generate-image', 'video', 'generate', 'IMAGE_ASSET', 'image'));
    return ready(input, { route: 'TEMPLATE', intent: 'image-generation', templateId: chosen, summary: '已准备图片制作和视频制作步骤；两步都不会自动运行。',
      nodeSpecs: specs, connections: edges, focusKey: 'picture', riskNotes: [...risks, '视频动作描述需要在视频制作步骤中补充；图片与视频生成分别需要费用确认。'] });
  }

  if (chosen === 'character') {
    add('prompt', 'prompt', { manualInput: request, instruction: '以人物参考图片保持人物外观一致，设计自然、可执行的短视频动作和镜头。' });
    if (attached) {
      add('reference', attached, { purpose: '人物' });
      add('video', 'generate', { prompt: '' });
      edges.push(connection('reference', attached, 'video', 'generate', attached === 'image' ? 'IMAGE_ASSET' : 'VIDEO_ASSET'));
    } else {
      add('video', 'generate', { prompt: '' });
      edges.push(connection('@selected', selected!, 'video', 'generate', 'IMAGE_ASSET'));
    }
    edges.push(connection('prompt', 'prompt', 'video', 'generate', 'VIDEO_PROMPT'));
    return ready(input, { route: 'TEMPLATE', intent: 'image-to-video', templateId: chosen,
      summary: '已按人物参考视频准备动作描述与视频制作步骤，人物素材已关联。', nodeSpecs: specs, connections: edges, focusKey: 'video',
      riskNotes: [...risks, '描述整理步骤在你运行时才调用；视频制作仍需费用确认。'] });
  }

  if (useDirector) {
    add('idea', 'text', { value: request });
    add('creative', 'creative', { style: input.workflow.globalSettings?.style || '' });
    add('script', 'script', { style: input.workflow.globalSettings?.style || '' });
    add('storyboard', 'storyboard', { style: input.workflow.globalSettings?.style || '' });
    add('prompt', 'prompt', { style: input.workflow.globalSettings?.style || '' });
    if (attached) {
      add('reference', attached, { purpose: '动作' });
      edges.push(connection('reference', attached, 'video', 'generate', attached === 'image' ? 'IMAGE_ASSET' : 'VIDEO_ASSET'));
    }
    add('video', 'generate', { prompt: '' });
    edges.push(connection('idea', 'text', 'creative', 'creative', 'TEXT'), connection('creative', 'creative', 'script', 'script', 'CREATIVE_PLAN'),
      connection('script', 'script', 'storyboard', 'storyboard', 'SCRIPT'), connection('storyboard', 'storyboard', 'prompt', 'prompt', 'STORYBOARD'),
      connection('prompt', 'prompt', 'video', 'generate', 'VIDEO_PROMPT'));
    if (selected && (imageSource || videoSource)) attachReference('video', 'generate');
    return ready(input, { route: 'AGENT_ASSISTED', intent: 'director-video', summary: '已准备创作想法 → AI 导演方案 → 视频制作。AI 创作步骤只在你主动运行时调用。',
      nodeSpecs: specs, connections: edges, composites: [{ name: 'AI 导演', memberKeys: ['creative', 'script', 'storyboard', 'prompt'] }], focusKey: 'video',
      riskNotes: [...risks, '准备流程不会运行 Agent；视频生成仍需单独确认费用。'] });
  }

  if (preferred === 'image') {
    if (imageSource || videoSource) return planBase(input, 'CLARIFICATION', 'unsupported', '当前图片生成能力不接收参考素材，不能把素材标记为已使用。', 'UNSUPPORTED', ['移除参考素材或改用其他创作方式'], risks);
    add('image', 'generate-image', { manualInput: request });
    return ready(input, { route: chosen ? 'TEMPLATE' : 'DIRECT', intent: 'image-generation', templateId: chosen || undefined,
      summary: '已准备独立图片制作步骤。', nodeSpecs: specs, connections: edges, focusKey: 'image', riskNotes: risks });
  }
  if (preferred === 'script' || preferred === 'prompt') {
    const type = preferred === 'script' ? 'script' : 'prompt';
    add(type, type, { manualInput: request });
    return ready(input, { route: 'DIRECT', intent: preferred === 'script' ? 'script-writing' : 'prompt-optimization',
      summary: preferred === 'script' ? '已准备独立剧本创作步骤。' : '已准备独立描述优化步骤。', nodeSpecs: specs, connections: edges, focusKey: type, riskNotes: risks });
  }

  if (attached) {
    add('reference', attached, { purpose: '动作' });
    add('video', 'generate', { prompt: request });
    edges.push(connection('reference', attached, 'video', 'generate', attached === 'image' ? 'IMAGE_ASSET' : 'VIDEO_ASSET'));
  } else {
    add('video', 'generate', { prompt: request });
    if (selected && (imageSource || videoSource)) attachReference('video', 'generate');
  }
  if (!attached && selected === 'text' && ports('text')?.outputPorts.length) edges.push(connection('@selected', 'text', 'video', 'generate', 'TEXT'));
  const templateId = chosen || (attached === 'image' ? 'image' : undefined);
  const route: CreativePlanRoute = chosen || attached ? 'TEMPLATE' : selected ? 'RULE_BASED' : 'DIRECT';
  const summary = imageSource ? '已准备图片转视频步骤，参考图片已关联。' : videoSource ? '已准备参考视频创作步骤，素材引用已保留。' : '已准备独立视频制作步骤，无需手动连线。';
  return ready(input, { route, intent: imageSource ? 'image-to-video' : videoSource ? 'video-reference' : 'text-to-video',
    templateId, summary, nodeSpecs: specs, connections: edges, focusKey: 'video', riskNotes: risks });
}

/** Adds a plan to the existing workflow atomically and validates it with the production schema. */
export function buildCreativePlan(workflow: WorkflowDefinition, plan: CreativePlan, options: {
  idFactory?: () => string; origin: { x: number; y: number }; selectedSourceId?: string; assetId?: string;
}): { workflow: WorkflowDefinition; createdNodeIds: string[]; focusNodeId: string } {
  if (plan.status !== 'READY' || plan.route === 'CLARIFICATION') throw Error('创作方案尚未补齐必需信息，不能写入画布。');
  if (plan.workflowId !== workflow.id || plan.baseRevision !== workflow.revision) throw Error('画布内容已变化，请根据当前内容重新规划。');
  if (!plan.nodeSpecs.length || workflow.nodes.length + plan.nodeSpecs.length > 100 || workflow.edges.length + plan.connections.length > 200) {
    throw Error('创作方案为空，或画布节点和连接数量已达到上限。');
  }
  const idFactory = options.idFactory || (() => crypto.randomUUID());
  const keys = new Set<string>();
  for (const spec of plan.nodeSpecs) {
    if (!/^[a-z][a-z0-9_-]{0,39}$/i.test(spec.key) || keys.has(spec.key) || !NODE_REGISTRY.has(spec.type)) throw Error('创作方案包含重复标识或未注册的创作步骤。');
    keys.add(spec.key);
  }
  const byKey = new Map<string, WorkflowNode>();
  const nodes = plan.nodeSpecs.map((spec, index) => {
    const node: WorkflowNode = newNode(spec.type, { x: options.origin.x + index * 274, y: options.origin.y }, idFactory());
    node.config = { ...node.config, ...(spec.config || {}) } as WorkflowNode['config'];
    for (const field of ['duration', 'ratio', 'resolution', 'audio']) {
      if (Object.hasOwn(node.config, field) && workflow.globalSettings?.[field] !== undefined) node.config[field] = workflow.globalSettings[field];
    }
    if (Object.hasOwn(node.config, 'style') && workflow.globalSettings?.style) node.config.style = workflow.globalSettings.style;
    if (spec.type === 'generate-image' && !node.config.style) node.config.style = '电影级真实光影，主体清晰稳定';
    if (spec.key === 'reference') {
      if (!options.assetId || !['image', 'video'].includes(spec.type)) throw Error('参考素材尚未保存，未创建半成品步骤。');
      node.config.asset = options.assetId;
    }
    if (spec.type === 'generate' && String(spec.config?.prompt || '').trim()) node.inputSources = { ...(node.inputSources || {}), prompt: 'manual' };
    byKey.set(spec.key, node);
    return node;
  });
  const selectedSource = workflow.nodes.find(node => node.id === options.selectedSourceId);
  if (plan.connections.some(item => item.sourceKey === '@selected') && !selectedSource) throw Error('引用的画布内容已经不存在，请重新规划。');
  const edges: WorkflowEdge[] = plan.connections.map(item => {
    const source = item.sourceKey === '@selected' ? selectedSource : byKey.get(item.sourceKey);
    const target = byKey.get(item.targetKey);
    const output = source && NODE_REGISTRY.get(source.type)?.outputPorts.find(port => port.id === item.sourceHandle);
    const input = target && NODE_REGISTRY.get(target.type)?.inputPorts.find(port => port.id === item.targetHandle);
    if (!source || !target || !output || !input || output.dataType !== input.dataType) throw Error('创作方案的连接与实际节点端口不兼容。');
    return { id: idFactory(), source: source.id, sourceHandle: output.id, target: target.id, targetHandle: input.id };
  });
  const composites = (plan.composites || []).map(group => {
    if (group.memberKeys.length < 2 || new Set(group.memberKeys).size !== group.memberKeys.length) throw Error('AI 导演组合成员无效。');
    const memberNodeIds = group.memberKeys.map(key => byKey.get(key)?.id);
    if (memberNodeIds.some(id => !id)) throw Error('AI 导演组合引用了未创建的步骤。');
    return { id: idFactory(), type: 'ai-director' as const, name: group.name, memberNodeIds: memberNodeIds as string[],
      position: { ...byKey.get(group.memberKeys[0])!.position }, collapsed: true };
  });
  const next = parseDefinition({ ...workflow, nodes: [...workflow.nodes, ...nodes], edges: [...workflow.edges, ...edges], composites: [...(workflow.composites || []), ...composites] });
  const focusNodeId = byKey.get(plan.focusKey || plan.nodeSpecs.at(-1)!.key)?.id;
  if (!focusNodeId) throw Error('创作方案没有可定位的主要步骤。');
  return { workflow: next, createdNodeIds: nodes.map(node => node.id), focusNodeId };
}

/** Finds a clear region near the selected source or in the visible canvas without moving existing nodes. */
export function creativePlanOrigin(workflow: WorkflowDefinition, view: { x: number; y: number; zoom: number },
  viewport: { width: number; height: number }, selectedSourceId?: string, nodeCount = 1): { x: number; y: number } {
  const selected = workflow.nodes.find(node => node.id === selectedSourceId);
  const width = Math.max(232, 232 + Math.max(0, nodeCount - 1) * 274);
  const height = 430;
  const candidates: { x: number; y: number }[] = [];
  if (selected) candidates.push({ x: selected.position.x + (selected.position.width || 232) + 48, y: selected.position.y });
  const zoom = view.zoom || 1;
  candidates.push({ x: (viewport.width * .42 - view.x) / zoom, y: (viewport.height * .38 - view.y) / zoom });
  if (workflow.nodes.length) {
    const right = Math.max(...workflow.nodes.map(node => node.position.x + (node.position.width || 232)));
    const bottom = Math.max(...workflow.nodes.map(node => node.position.y + (node.position.height || 180)));
    const left = Math.min(...workflow.nodes.map(node => node.position.x));
    candidates.push({ x: right + 56, y: Math.min(...workflow.nodes.map(node => node.position.y)) });
    candidates.push({ x: left, y: bottom + 56 });
  } else candidates.push({ x: 80, y: 80 });
  const clear = (candidate: { x: number; y: number }) => workflow.nodes.every(node =>
    candidate.x >= node.position.x + (node.position.width || 232) + 24 || candidate.x + width <= node.position.x - 24 ||
    candidate.y >= node.position.y + (node.position.height || 180) + 24 || candidate.y + height <= node.position.y - 24);
  const found = candidates.find(clear);
  if (found) return found;
  const right = Math.max(80, ...workflow.nodes.map(node => node.position.x + (node.position.width || 232) + 56));
  return { x: right, y: 80 };
}
