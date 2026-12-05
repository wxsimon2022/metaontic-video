import { NODE_REGISTRY, type WorkflowDefinition } from './definition.js';

export const WORKFLOW_TEMPLATES = [
  { id:'quick', name:'快速文生视频', types:['text','prompt','confirm','generate','output'] },
  { id:'professional', name:'专业视频创作', types:['text','creative','script','storyboard','prompt','confirm','generate','output'] },
  { id:'image', name:'图生视频', types:['image','text','prompt','confirm','generate','output'] },
  { id:'direct', name:'直接提示词生成', types:['text','confirm','generate','output'] },
] as const;

export function newNode(type: string, position: {x: number; y: number}, id: string = crypto.randomUUID()) {
  const definition = NODE_REGISTRY.get(type);
  if (!definition) throw Error('未知节点类型。');
  return { id, name:definition.name, type, position, config:{ ...definition.defaultConfig },...(type==='confirm'||Object.hasOwn(definition.configSchema,'style')?{overrides:[]}: {}) };
}
export function newWorkflow(name: string, templateId?: string, uuid: () => string = () => crypto.randomUUID()): WorkflowDefinition {
  const now = new Date().toISOString();
  const template = WORKFLOW_TEMPLATES.find(item => item.id === templateId);
  const nodes = (template?.types || []).map((type, i) => newNode(type, { x:64 + i * 244, y:type === 'image' ? 300 : 100 }, uuid()));
  const edges: WorkflowDefinition['edges'] = [];
  for (const source of nodes) {
    const next = nodes[nodes.indexOf(source)+1];
    const targets = source.type === 'image' ? nodes.filter(item => ['prompt','confirm'].includes(item.type)) : next ? [next] : [];
    for (const target of targets) {
      const out = NODE_REGISTRY.get(source.type).outputPorts[0];
      const input = NODE_REGISTRY.get(target.type).inputPorts.find(port => port.dataType === out.dataType);
      if (input) edges.push({ id:uuid(),source:source.id,sourceHandle:out.id,target:target.id,targetHandle:input.id });
    }
  }
  return { id:uuid(), name, description:'',schemaVersion:1,revision:0,nodes,edges,composites:[],globalSettings:{duration:15,ratio:'9:16',resolution:'720p',audio:true,style:''},viewport:{x:0,y:0,zoom:1},createdAt:now,updatedAt:now };
}
