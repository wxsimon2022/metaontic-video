export function CanvasHeader({ name, rename, back }: { name: string; rename: (name: string) => void; back: () => void }) {
  return <header><button onClick={back}>← 返回工作台</button><input aria-label="项目名称" maxLength={80}
    onKeyDown={event => event.stopPropagation()} onKeyUp={event => event.stopPropagation()}
    value={name} onChange={event => rename(event.target.value)} /><span>创作画布</span></header>;
}
