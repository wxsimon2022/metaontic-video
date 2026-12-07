export function CanvasSidebar({ add, upload }: { add: (element: HTMLElement) => void; upload: () => void }) {
  return <aside><button onClick={event => add(event.currentTarget)}>＋<small>添加节点</small></button>
    <button onClick={upload}>▧<small>导入图片</small></button></aside>;
}
