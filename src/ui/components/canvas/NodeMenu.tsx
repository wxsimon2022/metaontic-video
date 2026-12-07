export function NodeMenu({ x, y, generate, upload }: { x:number; y:number; generate:()=>void; upload:()=>void }) {
  return <div className="mov-canvas-menu" style={{left:x, top:y}} aria-label="添加节点">
    <button onClick={generate}>图片生成</button><button onClick={upload}>图片素材</button></div>;
}
