import { useReactFlow, useViewport } from '@xyflow/react';
export function CanvasControls() {
  const flow = useReactFlow();
  const { zoom } = useViewport();
  return <div className="mov-canvas-controls">
    <button aria-label="缩小" onClick={() => void flow.zoomOut()}>−</button>
    <button title="恢复默认视图" onClick={() => void flow.setViewport({x:0,y:0,zoom:1})}>{Math.round(zoom * 100)}%</button>
    <button aria-label="放大" onClick={() => void flow.zoomIn()}>＋</button>
    <button onClick={() => void flow.fitView({ padding:.2 })}>适应内容</button>
  </div>;
}
