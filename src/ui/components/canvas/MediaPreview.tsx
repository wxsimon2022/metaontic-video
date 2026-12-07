import { useEffect, useRef, useState } from 'react';
import type { ImageRef } from '../../../businesses/canvas/types.js';

export function MediaImage({ image, large = false }: { image: ImageRef; large?: boolean }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  return <span className={large ? 'mov-canvas-media mov-canvas-media-large' : 'mov-canvas-media'}>
    {!ready && <span role="status">{failed ? '图片无法加载' : '正在加载图片…'}</span>}
    {!failed && <img src={image.url} alt={image.name} draggable={false} loading={large ? 'eager' : 'lazy'}
      onLoad={() => setReady(true)} onError={() => setFailed(true)} />}
  </span>;
}

export function ImagePreview({ image, preview }: { image: ImageRef; preview: (image: ImageRef) => void }) {
  return <button className="mov-canvas-preview nodrag nopan" onClick={() => preview(image)} aria-label={'查看大图 · ' + image.name}>
    <MediaImage key={image.url} image={image} />
  </button>;
}

export function ImageDownload({ image }: { image: ImageRef }) {
  return <a href={image.url} target="_blank" rel="noreferrer" download={image.name}>下载／打开原图</a>;
}

export function MediaDialog({ image, close }: { image: ImageRef; close:()=>void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded,setExpanded] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="mov-canvas-media-dialog" data-expanded={expanded}
    aria-label="图片预览" onCancel={event => {event.preventDefault();close();}}
    onKeyDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
    <MediaImage key={image.url} image={image} large />
    <footer>
      <ImageDownload image={image} />
      <button onClick={() => setExpanded(!expanded)}>{expanded ? '退出全屏' : '全屏查看'}</button>
      <button autoFocus onClick={close}>关闭</button>
    </footer>
  </dialog>;
}
