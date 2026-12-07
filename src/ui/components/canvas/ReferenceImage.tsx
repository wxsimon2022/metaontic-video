import type { ImageRef } from '../../../businesses/canvas/types.js';
import { MediaImage } from './MediaPreview.js';

export function ReferenceImage({ image, linked, upload, choose, remove, preview }: {
  image?: ImageRef; linked: boolean; upload: (files: File[]) => void; choose:()=>void;
  remove:()=>void; preview:(image:ImageRef)=>void;
}) {
  return <div className="mov-canvas-references nodrag nopan"
    onDragOver={event => event.preventDefault()} onDrop={event => {
      event.preventDefault(); event.stopPropagation();
      upload(Array.from(event.dataTransfer.files).slice(0,1));
    }}>
    {image && <div className="mov-canvas-ref">
      <button title="预览参考图" onClick={() => preview(image)}><MediaImage key={image.url} image={image} /></button>
      <div><strong title={image.name}>{image.name}</strong><small>{linked ? '节点连线' : image.assetId ? '工作区素材' : '生成结果'}</small></div>
      <button onClick={remove}>移除</button>
    </div>}
    <label className="mov-canvas-file">{image ? '上传替换' : '上传参考图'}
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => {
        upload(Array.from(event.target.files || [])); event.target.value = '';
      }} />
    </label>
    <button onClick={choose}>{image ? '选择替换' : '选择素材'}</button>
  </div>;
}
