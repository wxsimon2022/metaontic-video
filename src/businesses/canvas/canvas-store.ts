import type { Node, Viewport } from '@xyflow/react';
import type { CanvasNodeData } from './types.js';

export type CanvasNode = Node<CanvasNodeData & Record<string, unknown>, 'image-generation' | 'image-asset'>;
export interface CanvasProject {
  id: string;
  name: string;
  nodes: CanvasNode[];
  viewport: Viewport;
  createdAt: number;
  updatedAt: number;
}
const key = 'metaontic-video.canvas.v1';
export const defaultViewport = { x:0, y:0, zoom:1 };

export function loadCanvas(): CanvasProject {
  const raw = localStorage.getItem(key);
  if (raw) {
    const project = JSON.parse(raw);
    if (!Array.isArray(project.nodes) || !project.viewport) throw new Error('画布记录无法读取');
    return project;
  }
  return { id:crypto.randomUUID(), name:'未命名项目', nodes:[], viewport:defaultViewport, createdAt:Date.now(), updatedAt:Date.now() };
}

export function saveCanvas(project: CanvasProject) {
  const nodes = project.nodes.map(({ id, type, data, position }) => ({ id, type, data, position }));
  localStorage.setItem(key, JSON.stringify({ ...project, nodes, updatedAt:Date.now() }));
}

export async function imageRequest(action: string, fields = {}) {
  const response = await fetch(new URL('/metaontic-video/canvas-image', document.baseURI), {
    method:'POST', headers:{ 'Content-Type':'application/json' },
    body:JSON.stringify({ action, ...fields }),
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.message || '图片服务暂不可用'), { rejected:data.rejected });
  return data;
}
