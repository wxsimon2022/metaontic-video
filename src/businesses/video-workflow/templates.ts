import { NODE_REGISTRY, type WorkflowDefinition } from './definition.js';

export const WORKFLOW_TEMPLATES = [
  { id:'quick', name:'一句话生成视频',category:'快速创作',description:'直接在视频制作节点写描述并开始创作。',scene:'text-to-video',requiredInputs:['视频描述'],capabilities:['video-generation'],version:1,visible:true,types:['generate'] },
  { id:'image', name:'让图片动起来',category:'快速创作',description:'添加参考图片，描述动作后制作视频。',scene:'image-to-video',requiredInputs:['参考图片','视频描述'],capabilities:['image-to-video'],version:1,visible:true,types:['image','generate'] },
  { id:'direct', name:'直接提示词生成',category:'视频创作',description:'编辑创作文字并连接到视频制作。',scene:'text-to-video',requiredInputs:['创作想法'],capabilities:['video-generation'],version:1,visible:true,types:['text','generate'] },
  { id:'professional', name:'AI 剧情短片',category:'AI 创作',description:'从创作想法开始，完善创意、剧本、分镜和视频描述。',scene:'director-video',requiredInputs:['创作想法'],capabilities:['creative-agents','video-generation'],version:1,visible:true,types:['text','creative','script','storyboard','prompt','generate'] },
  { id:'character', name:'人物参考视频',category:'视频创作',description:'使用人物参考图片设计动作和镜头，再制作视频。',scene:'character-reference',requiredInputs:['人物参考图片','动作描述'],capabilities:['image-reference','video-generation'],version:1,visible:true,types:['image','prompt','generate'] },
  { id:'image-video', name:'先生成角色图，再制作视频',category:'连续创作',description:'先生成角色定妆参考图，确认后再将其用于视频制作。',scene:'image-generation-to-video',requiredInputs:['角色描述','视频描述'],capabilities:['character-image-generation','video-generation'],version:1,visible:true,types:['generate-image','generate'] },
  // 商品分析节点尚未接入工作流，保留旧模板 ID 以兼容本地调用，但不向用户展示。
  { id:'commerce', name:'商品带货视频',category:'视频创作',description:'商品分析能力尚未接入流程画布。',scene:'commerce-video',requiredInputs:['商品素材'],capabilities:['product-analysis','video-generation'],version:1,visible:false,types:['image','prompt','generate'] },
] as const;

export function newNode(type: string, position: {x: number; y: number}, id: string = crypto.randomUUID()) {
  const definition = NODE_REGISTRY.get(type);
  if (!definition) throw Error('未知节点类型。');
  return { id, name:definition.name, type, position, config:{ ...definition.defaultConfig },...(type==='confirm'||type==='generate'||Object.hasOwn(definition.configSchema,'style')?{overrides:[]}: {}) };
}
export function newWorkflow(name: string, templateId?: string, uuid: () => string = () => crypto.randomUUID()): WorkflowDefinition {
  const now = new Date().toISOString();
  const template = WORKFLOW_TEMPLATES.find(item => item.id === templateId);
  const globalSettings={duration:15,ratio:'9:16' as const,resolution:'720p' as const,audio:true,style:''};
  const nodes = (template?.types || []).map((type, i) => {
    const item=newNode(type,{x:64+i*280,y:type==='image'?260:100},uuid());
    for(const key of ['duration','ratio','resolution','audio','style'])if(Object.hasOwn(item.config,key))item.config[key]=globalSettings[key];
    if(templateId==='image-video'&&type==='generate-image'&&!item.config.style)item.config.style='电影级真实光影，角色外观清晰稳定';
    if(Object.hasOwn(item.config,'style')||item.type==='confirm')item.overrides=[];
    if(templateId==='commerce'&&type==='prompt')item.config.instruction='围绕商品核心特点、目标用户和真实使用场景，设计简洁可信的带货视频提示词，不编造商品功效。';
    if(templateId==='character'&&type==='prompt')item.config.instruction='以参考图片保持人物外观一致，设计自然、可执行的短视频动作和镜头。';
    return item;
  });
  const edges: WorkflowDefinition['edges'] = [];
  for (const source of nodes) {
    const next = nodes[nodes.indexOf(source)+1];
    const targets = next ? [next] : [];
    for (const target of targets) {
      const out = NODE_REGISTRY.get(source.type).outputPorts[0];
      const targetPorts=NODE_REGISTRY.get(target.type).inputPorts.filter(port => port.dataType === out.dataType);
      // Prefer creative content ports over the optional approval port on video nodes.
      const input = targetPorts.find(port=>['prompt','text','image','reference','storyboard','creative','script'].includes(port.id))||targetPorts[0];
      if (input) edges.push({ id:uuid(),source:source.id,sourceHandle:out.id,target:target.id,targetHandle:input.id });
    }
  }
  const composites=templateId==='professional'?[{id:uuid(),type:'ai-director' as const,name:'AI 导演',memberNodeIds:nodes.filter(item=>['creative','script','storyboard','prompt'].includes(item.type)).map(item=>item.id),position:{x:nodes[1]?.position.x||340,y:nodes[1]?.position.y||100},collapsed:true}]:[];
  return { id:uuid(), name, description:'',schemaVersion:1,revision:0,nodes,edges,composites,globalSettings,viewport:{x:0,y:0,zoom:1},createdAt:now,updatedAt:now };
}
