import type { ImageRef } from '../../../../businesses/canvas/types.js';
import { ImageDownload, ImagePreview } from '../MediaPreview.js';

export function ImageAssetNode({ image, preview, useImage }: { image: ImageRef; preview: (image:ImageRef)=>void; useImage:()=>void }) {
  return <>
    <ImagePreview image={image} preview={preview} />
    <footer className="nodrag nopan"><ImageDownload image={image} />
      <button onClick={useImage}>使用图片继续生成</button></footer>
  </>;
}
