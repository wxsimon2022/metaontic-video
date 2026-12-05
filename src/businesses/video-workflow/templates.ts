import { NODE_REGISTRY, type WorkflowDefinition } from './definition.js';

export const WORKFLOW_TEMPLATES = [
  { id:'quick', name:'快速文生视频', types:['text','generate'] },
  { id:'image', name:'图生视频', types:['image','generate'] },
  { id:'direct', name:'直接提示词生成', types:['text','generate'] },
  { id:'professional', name:'专业剧情短片', types:['text','creative','script','storyboard','prompt','generate'] },
  { id:'character', name:'人物参考视频', types:['image','prompt','generate'] },
  { id:'commerce', name:'商品带货视频', types:['image','prompt','generate'] },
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
