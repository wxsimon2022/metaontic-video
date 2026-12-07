import type { CanvasProject } from './canvas-store.js';

export type GraphEdit = { before: CanvasProject; after: CanvasProject };

/** Apply only the graph fields changed by this edit. Preserve live task and result data. */
export function restoreGraph(current: CanvasProject, from: CanvasProject, to: CanvasProject): CanvasProject | null {
  const fromNodes = new Map(from.nodes.map(node => [node.id,node]));
  const toNodes = new Map(to.nodes.map(node => [node.id,node]));
  const removed = (id: string) => fromNodes.has(id) && !toNodes.has(id);
  if (current.nodes.some(node => removed(node.id) && node.data.pending && node.data.pending.run?.state !== 'failed')) return null;
  const nodes = current.nodes.filter(node => !removed(node.id)).map(node => {
    const start = fromNodes.get(node.id);
    const end = toNodes.get(node.id);
    if (!start || !end) return node;
    const moved = start.position.x !== end.position.x || start.position.y !== end.position.y;
    const original = start.data.config;
    const desired = end.data.config;
    const live = node.data.config;
    // Explicit restore-config edits can be undone without overwriting later typing.
    const config = original && desired && live ? {
      prompt:live.prompt === original.prompt ? desired.prompt : live.prompt,
      model:live.model === original.model ? desired.model : live.model,
      reference:original.reference !== desired.reference ? desired.reference : live.reference,
    } : live;
    return {
      ...node,
      position:moved ? end.position : node.position,
      data:config === live ? node.data : { ...node.data, config },
    };
  });
  const liveIds = new Set(nodes.map(node => node.id));
  for (const node of to.nodes) if (!fromNodes.has(node.id) && !liveIds.has(node.id)) nodes.push(node);
  const oldEdges = new Set(from.edges.map(edge => edge.id));
  const desired = new Set(to.edges.map(edge => edge.id));
  const edges = [...current.edges.filter(edge => !oldEdges.has(edge.id) || desired.has(edge.id)),
    ...to.edges.filter(edge => !oldEdges.has(edge.id) && !current.edges.some(item => item.id === edge.id))];
  return { ...current, nodes, edges };
}
