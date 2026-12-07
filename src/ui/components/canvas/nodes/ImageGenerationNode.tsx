import { useEffect, useRef, useState } from 'react';
import type { CanvasNodeData, ImageConfig, ImageRef } from '../../../../businesses/canvas/types.js';
import { displayedVersion } from '../../../../businesses/canvas/types.js';
import { ImagePreview, ImageDownload } from '../MediaPreview.js';
import { ReferenceImage } from '../ReferenceImage.js';
import { ImageHistory } from '../ImageHistory.js';

interface Props {
  data: CanvasNodeData;
  models: string[];
  modelMessage: string;
  reloadModels: () => void;
  focus: boolean;
  linked: boolean;
  waiting: boolean;
  restore: (config: ImageConfig) => void;
  clearReference: () => void;
  patch: (patch: Partial<CanvasNodeData>) => void;
  generate: () => void;
  resume: () => void;
  upload: (files: File[]) => void;
  choose: () => void;
  preview: (image: ImageRef) => void;
  useImage: (image: ImageRef) => void;
}

export function imageModelLabel(model: string) {
  return model === 'doubao-seedream-5-5-261028' ? 'Seedream 5.5' : 'Seedream 5.0 Pro';
}

export function ImageGenerationNode({ data, models, modelMessage, reloadModels, focus, linked, waiting, restore, clearReference, patch, generate, resume, upload, choose, preview, useImage }: Props) {
  const promptInput = useRef<HTMLTextAreaElement>(null);
  const focused = useRef(false);
  const composing = useRef(false);
  const [composition, setComposition] = useState<string>();

  useEffect(() => {
    if (!focus || focused.current) return;
    const frame = requestAnimationFrame(() => {
      focused.current = true;
      promptInput.current?.focus({preventScroll:true});
    });
    return () => cancelAnimationFrame(frame);
  }, [focus]);
  const config = data.config!;
  const update = (fields: Partial<ImageConfig>) => patch({ config:{ ...config, ...fields } });
  const shown = displayedVersion(data);
  const image = shown?.image;
  const pending = data.pending;
  const run = pending?.run;
  const locked = pending && run?.state !== 'failed';
  return <>
    {image ? <ImagePreview image={image} preview={preview} /> : <div className="mov-canvas-preview" aria-hidden>▧</div>}
    {image && <footer className="nodrag">
      <ImageDownload image={image} />
      <button onClick={() => useImage(image)}>继续创作</button>
    </footer>}
    <textarea className="nodrag nopan nowheel" aria-label="图片描述" ref={promptInput} maxLength={5000}
      placeholder="描述你想生成的图片……" value={composition ?? config.prompt}
      onKeyDown={event => event.stopPropagation()} onKeyUp={event => event.stopPropagation()}
      onCompositionStart={event => {
        composing.current = true;
        setComposition(event.currentTarget.value);
      }}
      onCompositionEnd={event => {
        composing.current = false;
        update({prompt:event.currentTarget.value});
        setComposition(undefined);
      }}
      onChange={event => {
        const prompt = event.currentTarget.value;
        if (composing.current) setComposition(prompt);
        else if (prompt !== config.prompt) update({prompt});
      }} />
    <ReferenceImage image={config.reference} linked={linked} upload={upload} choose={choose}
      preview={preview} remove={clearReference} />
    <div className="mov-canvas-settings nodrag nopan">
      <label>模型 <select aria-label="图片模型" disabled={!models.length} value={config.model} onChange={event => update({model:event.target.value})}>
        <option value="">选择图片模型</option>
        {models.map(model => <option key={model} value={model}>{imageModelLabel(model)}</option>)}
        {config.model && !models.includes(config.model) && <option value={config.model}>所选模型不可用</option>}
      </select></label>
      <span className="mov-canvas-muted">1:1 · 2048 × 2048 · 1 张</span>
      <details className="mov-canvas-parameters"><summary>模型详情</summary><div>{config.model || '未选择模型'}</div></details>
    </div>
    {(!models.length || modelMessage) && <footer className="nodrag nopan">
      <small role="status">{modelMessage || '正在检查图片模型…'}</small>
      {modelMessage && <button onClick={reloadModels}>重新检查模型</button>}
    </footer>}
    {shown && <ImageHistory versions={data.results!} shown={shown} select={displayVersion => patch({displayVersion})} restore={restore} />}
    <footer className="nodrag nopan">
      <span role="status">{waiting ? '等待费用确认' : run?.state === 'running' ? '正在生成…' : run?.message ||
        (pending ? '正在核对任务…' : image ? '生成完成' : '未生成')}</span>
      {run?.state === 'unknown' && <button onClick={resume}>查询原任务</button>}
      <button className="mov-canvas-primary" disabled={composition !== undefined || waiting || Boolean(locked) || !models.includes(config.model) || !config.prompt.trim()}
        onClick={generate}>{image ? '重新生成' : '生成图片'}</button>
    </footer>
  </>;
}
