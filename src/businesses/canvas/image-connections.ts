import type { Connection, Edge } from '@xyflow/react';
import type { CanvasProject } from './canvas-store.js';
import { displayedVersion, type ImageRef } from './types.js';

export function outputImage(project: CanvasProject, id: string) {
  const data = project.nodes.find(node => node.id === id)?.data;
  return data?.asset || (data && displayedVersion(data)?.image);
}

export function connectionError(project: CanvasProject, link: Pick<Connection, 'source' | 'target'>, models: string[]) {
  if (link.source === link.target) return '节点不能引用自己的图片。';
  if (!outputImage(project, link.source)) return '来源节点还没有可引用的图片。';
  const target = project.nodes.find(node => node.id === link.target);
  if (!target?.data.config || !models.includes(target.data.config.model)) return '目标节点需先选择支持参考图的图片模型。';
  if (project.edges.some(edge => edge.source === link.source && edge.target === link.target)) return '这两个节点已经连接。';

  const seen = new Set<string>();
  const visit = [link.target];
  while (visit.length) {
    const id = visit.pop()!;
    if (id === link.source) return '这条连接会形成循环引用。';
    if (seen.has(id)) continue;
    seen.add(id);
    for (const edge of project.edges) if (edge.source === id) visit.push(edge.target);
  }
  return '';
}

export function replaceImageReference(project: CanvasProject, target: string, image?: ImageRef, edge?: Edge): CanvasProject {
  return {
    ...project,
    edges:[...project.edges.filter(item => item.target !== target), ...(edge ? [edge] : [])],
    nodes:project.nodes.map(node => node.id === target && node.data.config
      ? { ...node, data:{ ...node.data, config:{ ...node.data.config, reference:image } } } : node),
  };
}

export function removeImageLinks(project: CanvasProject, edges: Edge[]) {
  const targets = new Set(edges.map(edge => edge.target));
  const removed = new Set(edges.map(edge => edge.id));
  return {
    ...project,
    edges:project.edges.filter(edge => !removed.has(edge.id)),
    nodes:project.nodes.map(node => targets.has(node.id) && node.data.config
      ? { ...node, data:{ ...node.data, config:{ ...node.data.config, reference:undefined } } } : node),
  };
}
