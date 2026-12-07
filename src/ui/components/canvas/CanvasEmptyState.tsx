export function CanvasEmptyState({ create }: { create: () => void }) {
  return <div className="mov-canvas-empty"><p>双击画布，创建节点。</p>
    <button onClick={create}><span aria-hidden>▧</span>生成图片</button></div>;
}
