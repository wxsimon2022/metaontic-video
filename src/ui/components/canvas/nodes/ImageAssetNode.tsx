import type { ImageRef } from '../../../../businesses/canvas/types.js';
export function ImagePreview({ image, preview }: { image: ImageRef; preview: (image: ImageRef) => void }) {
  return <button className="mov-canvas-preview nodrag" onClick={() => preview(image)} aria-label={'查看大图 · ' + image.name}>
    <img src={image.url} alt={image.name} draggable={false} /></button>;
}

export function ImageAssetNode({ image, preview, useImage }: { image: ImageRef; preview: (image:ImageRef)=>void; useImage:()=>void }) {
  return <>
    <ImagePreview image={image} preview={preview} />
    <footer className="nodrag"><a href={image.url} target="_blank" rel="noreferrer" download={image.name}>下载／打开原图</a>
      <button onClick={useImage}>使用图片继续生成</button></footer>
  </>;
}
