import { useEffect, useRef, useState } from 'react';
import type { CanvasNodeData, ImageConfig, ImageRef } from '../../../../businesses/canvas/types.js';
import { ImagePreview } from './ImageAssetNode.js';

interface Props {
  data: CanvasNodeData;
  model: string;
  modelMessage: string;
  reloadModels: () => void;
  focus: boolean;
  patch: (patch: Partial<CanvasNodeData>) => void;
  generate: () => void;
  resume: () => void;
  upload: (files: File[]) => void;
  choose: () => void;
  preview: (image: ImageRef) => void;
  useImage: (image: ImageRef) => void;
}

export function ImageGenerationNode({ data, model, modelMessage, reloadModels, focus, patch, generate, resume, upload, choose, preview, useImage }: Props) {
  const promptInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!focus) return;
    const frame = requestAnimationFrame(() => promptInput.current?.focus({preventScroll:true}));
    return () => cancelAnimationFrame(frame);
  }, [focus]);
  const config = data.config!;
  const update = (fields: Partial<ImageConfig>) => patch({ config:{ ...config, ...fields } });
  const [previous, setPrevious] = useState(false);
  const image = data.results?.[previous && data.results.length > 1 ? 1 : 0]?.image;
  const pending = data.pending;
  const run = pending?.run;
  const locked = pending && run?.state !== 'failed';
  return <>
    {image ? <ImagePreview image={image} preview={preview} /> : <div className="mov-canvas-preview" aria-hidden>▧</div>}
    {image && <footer className="nodrag">
      <a href={image.url} target="_blank" rel="noreferrer" download={image.name}>下载／打开原图</a>
      <button onClick={() => useImage(image)}>继续创作</button>
      {(data.results?.length || 0) > 1 && <button onClick={() => setPrevious(!previous)}>{previous ? '最新图片' : '上一张'}</button>}
    </footer>}
    <textarea className="nodrag nopan nowheel" aria-label="图片描述" ref={promptInput} maxLength={5000}
      placeholder="描述你想生成的图片……" value={config.prompt} onChange={event => update({prompt:event.target.value})} />
    <div className="mov-canvas-settings nodrag">
      {config.reference && <div className="mov-canvas-ref">
        <button title="预览参考图" onClick={() => preview(config.reference!)}><img src={config.reference.url} alt={config.reference.name} /></button>
        <button onClick={() => update({reference:undefined})}>解除引用</button></div>}
      <div onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault(); event.stopPropagation();
        if (config.model === model && model) upload(Array.from(event.dataTransfer.files));
      }}>
        <label className="mov-canvas-file">上传参考图<input type="file" accept="image/png,image/jpeg,image/webp,image/gif"
          disabled={!model || model !== config.model} onChange={event => {
            upload(Array.from(event.target.files || [])); event.target.value = '';
          }} /></label>
        <button disabled={!model || model !== config.model} onClick={choose}>选择素材</button>
      </div>
      <label>模型 <select aria-label="图片模型" disabled={!model} value={config.model} onChange={event => update({model:event.target.value})}>
        <option value="">选择图片模型</option>
        {model && <option value={model}>Seedream 5.0 Pro</option>}
        {config.model && config.model !== model && <option value={config.model}>所选模型不可用</option>}
      </select></label>
      <span className="mov-canvas-muted">2048 × 2048 · 1 张</span>
    </div>
    {!model && <footer className="nodrag">
      <small role="status">{modelMessage || '正在检查图片模型…'}</small>
      {modelMessage && <button onClick={reloadModels}>重新检查模型</button>}
    </footer>}
    <footer className="nodrag">
      <span role="status">{run?.state === 'running' ? '正在生成…' : run?.message ||
        (pending ? '正在核对任务…' : image ? '生成完成' : '未生成')}</span>
      {run?.state === 'unknown' && <button onClick={resume}>查询原任务</button>}
      <button className="mov-canvas-primary" disabled={Boolean(locked) || !model || config.model !== model || !config.prompt.trim()}
        onClick={generate}>{image ? '重新生成' : '生成图片'}</button>
    </footer>
  </>;
}
