import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Background, ReactFlow, applyNodeChanges, useReactFlow, useInternalNode, type NodeProps, type XYPosition } from '@xyflow/react';
import { imageRequest, saveCanvas, type CanvasNode, type CanvasProject } from '../../../businesses/canvas/canvas-store.js';
import type { CanvasNodeData, CanvasRun, ImageConfig, ImageRef } from '../../../businesses/canvas/types.js';
import { CanvasHeader } from './CanvasHeader.js';
import { CanvasSidebar } from './CanvasSidebar.js';
import { CanvasControls } from './CanvasControls.js';
import { CanvasEmptyState } from './CanvasEmptyState.js';
import { NodeMenu } from './NodeMenu.js';
import { ImageAssetNode, ImagePreview } from './nodes/ImageAssetNode.js';
import { ImageGenerationNode } from './nodes/ImageGenerationNode.js';

interface CanvasActions {
  model:string;
  modelMessage:string;
  reloadModels:()=>void;
  focus:string;
  patch:(id:string, data:Partial<CanvasNodeData>)=>void;
  preview:(image:ImageRef)=>void;
  prepare:(id:string)=>void;
  resume:(id:string)=>void;
  upload:(files:File[],position?:XYPosition,id?:string)=>void;
  choose:(id:string)=>void;
  copy:(id:string)=>void;
  locked:(id:string)=>boolean;
  remove:(id:string)=>void;
  fromImage:(id:string,image:ImageRef)=>void;
}
const Actions = createContext<CanvasActions>(null);

function CanvasCard({ id, type, data }: NodeProps<CanvasNode>) {
  const actions = useContext(Actions);
  const measured = Boolean(useInternalNode(id)?.measured.width);
  const patch = (fields: Partial<CanvasNodeData>) => actions.patch(id, fields);
  const useImage = (image: ImageRef) => actions.fromImage(id, image);
  return <article className="mov-canvas-card">
    <header><strong>{data.asset?.name || '图片生成'}</strong>
      <details className="nodrag nopan"><summary aria-label="节点操作">···</summary>
        <button onClick={() => actions.copy(id)}>复制节点</button>
        <button disabled={actions.locked(id)} onClick={() => actions.remove(id)}>删除节点</button>
      </details></header>
    {type === 'image-asset' && data.asset ? <ImageAssetNode image={data.asset} preview={actions.preview}
      useImage={() => useImage(data.asset!)} /> : <ImageGenerationNode data={data} patch={patch}
        model={actions.model} modelMessage={actions.modelMessage} reloadModels={actions.reloadModels} focus={actions.focus === id && measured}
        generate={() => actions.prepare(id)} resume={() => actions.resume(id)}
        upload={files => actions.upload(files.slice(0,1), undefined, id)} choose={() => actions.choose(id)}
        preview={actions.preview} useImage={useImage} />}
  </article>;
}
const nodeTypes = { 'image-generation':CanvasCard, 'image-asset':CanvasCard };

export function CanvasWorkspace({ initial, back, workspace, request = imageRequest }: {
  initial: CanvasProject; back:()=>void; workspace:string; request?:typeof imageRequest;
}) {
  const [project, setProject] = useState(initial);
  const current = useRef(initial);
  const flow = useReactFlow<CanvasNode>();
  const surface = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const uploadPosition = useRef<XYPosition | undefined>(undefined);
  const [menu, setMenu] = useState<{ x:number; y:number; point:XYPosition }>();
  const [focus, setFocus] = useState('');
  const [error, setError] = useState('');
  const [model, setModel] = useState('');
  const [modelMessage, setModelMessage] = useState('');
  const [modelRevision, setModelRevision] = useState(0);
  const [preview, setPreview] = useState<ImageRef>();
  const [picker, setPicker] = useState<{ id:string; images:ImageRef[] }>();
  const [confirmation, setConfirmation] = useState<{ node:string; id:string; config:ImageConfig }>();
  const [busy, setBusy] = useState(false);
  const confirming = useRef(false);
  const updating = useRef(new Set<string>());

  function change(update: (old:CanvasProject)=>CanvasProject, persist = true) {
    const next = update(current.current);
    if (persist) {
      try { saveCanvas(next); }
      catch { setError('画布保存失败，请检查宿主存储空间。'); return false; }
    }
    current.current = next;
    setProject(next);
    return true;
  }

  function patch(id: string, fields: Partial<CanvasNodeData>, attempt?:string) {
    return change(old => ({ ...old, nodes:old.nodes.map(node => node.id === id && (!attempt || node.data.pending?.id === attempt)
      ? { ...node, data:{ ...node.data, ...fields } } : node) }));
  }

  useEffect(() => {
    let open = true;
    setModelMessage('');
    request('models').then(value => {
      if (open) { setModel(value.model || ''); setModelMessage(value.message || ''); }
    }).catch(error => { if (open) setModelMessage(error.message || '图片服务不可用，请检查插件设置。'); });
    return () => { open = false; };
  }, [request, modelRevision]);

  function applyRun(nodeId: string, run: CanvasRun) {
    const node = current.current.nodes.find(item => item.id === nodeId);
    const pending = node?.data.pending;
    if (!pending || pending.id !== run.id) return;
    if (run.state === 'complete' && run.image) {
      patch(nodeId, { pending:undefined, results:[{image:run.image, config:pending.config}, ...(node.data.results || [])].slice(0,2) }, run.id);
    } else if (JSON.stringify(pending.run) !== JSON.stringify(run)) {
      patch(nodeId, { pending:{ ...pending, run } }, run.id);
    }
  }

  useEffect(() => {
    let open = true;
    async function poll() {
      await Promise.all(current.current.nodes.map(async node => {
        const pending = node.data.pending;
        if (!pending || ['failed','unknown'].includes(pending.run?.state) || updating.current.has(pending.id)) return;
        updating.current.add(pending.id);
        try {
          const run = await request('status', { id:pending.id });
          if (open) applyRun(node.id, run);
        } catch { if (open) setError('无法查询图片任务，画布会继续检查。'); }
        finally { updating.current.delete(pending.id); }
      }));
    }
    void poll();
    const timer = window.setInterval(poll, 2000);
    return () => { open = false; window.clearInterval(timer); };
  }, [request]);

  const center = () => {
    const rect = surface.current!.getBoundingClientRect();
    return flow.screenToFlowPosition({x:rect.left + rect.width / 2, y:rect.top + rect.height / 2});
  };

  function create(type: CanvasNode['type'], position: XYPosition, data: CanvasNodeData) {
    const id = crypto.randomUUID();
    if (change(old => ({ ...old, nodes:[...old.nodes.map(node => ({...node, selected:false})),
      { id, type, position, data:{...data}, selected:true, dragHandle:'.mov-canvas-card > header' }] }))) {
      if (type === 'image-generation') setFocus(id);
    }
    setMenu(undefined);
  }
  const newImage = (position: XYPosition, reference?:ImageRef) => create('image-generation', position,
    { config:{prompt:'', model, reference} });
  const initialNode = () => { const point = center(); newImage({x:point.x-180,y:point.y-180}); };
  const locked = (id: string) => {
    const pending = current.current.nodes.find(node => node.id === id)?.data.pending;
    return Boolean(pending && pending.run?.state !== 'failed');
  };

  function showMenu(x: number, y: number, point:XYPosition) {
    const rect = surface.current!.getBoundingClientRect();
    setMenu({ x:Math.max(4,Math.min(x-rect.left,rect.width-145)), y:Math.max(4,Math.min(y-rect.top,rect.height-90)), point });
  }
  function openFiles(position?:XYPosition) {
    setMenu(undefined);
    uploadPosition.current = position;
    input.current?.click();
  }

  function assetRef(item): ImageRef {
    return { name:item.name || '图片素材', assetId:item.id, workspace,
      url:new URL('api/file?path=' + encodeURIComponent(item.localPath), document.baseURI).href };
  }

  async function upload(files: File[], position?:XYPosition, nodeId?:string) {
    if (!files.length) return;
    setError('');
    try {
      if (!workspace) throw new Error('请先在已登记的工作区打开一个视频创作会话，再导入图片。');
      const start = position || center();
      for (const [index, file] of files.slice(0,20).entries()) {
        if (file.size > 20 * 1024 * 1024 || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
          throw new Error('请选择 20 MB 以内的 PNG、JPEG、WebP 或 GIF 图片。');
        }
        const response = await fetch('/metaontic-video/assets?' + new URLSearchParams({project:workspace,name:file.name}), {
          method:'POST', headers:{'Content-Type':'application/octet-stream'}, body:file,
        });
        const data = await response.json();
        if (!response.ok || data.asset?.kind !== 'image') throw new Error('图片导入失败，请检查工作区和文件格式。');
        const image = assetRef(data.asset);
        if (nodeId) setReference(nodeId, image);
        else create('image-asset', {x:start.x+index*28,y:start.y+index*28}, {asset:image});
      }
    } catch (err) { setError(err.message); }
  }

  function setReference(id: string, image: ImageRef) {
    const config = current.current.nodes.find(node => node.id === id)?.data.config;
    if (config) patch(id, { config:{ ...config, reference:image } });
  }

  async function choose(id: string) {
    const images = current.current.nodes.flatMap(node => [node.data.asset, ...(node.data.results || []).map(item => item.image)]).filter(Boolean);
    try {
      if (workspace) {
        const response = await fetch('/metaontic-video/assets?' + new URLSearchParams({project:workspace}));
        if (!response.ok) throw new Error();
        const data = await response.json();
        images.push(...(data.assets || []).filter(item => item.kind === 'image' && item.localPath).map(assetRef));
      }
    } catch { setError('无法读取工作区素材，仍可选择画布中的图片。'); }
    setPicker({id,images:[...new Map(images.map(image => [image.url,image])).values()]});
  }

  async function prepare(id: string) {
    const config = current.current.nodes.find(node => node.id === id)?.data.config;
    if (!config || locked(id) || confirming.current) return;
    confirming.current = true;
    setBusy(true); setError('');
    try {
      const offer = await request('prepare', { config });
      setConfirmation({ node:id, id:offer.id, config });
    } catch (err) { setError(err.message); }
    finally { confirming.current = false; setBusy(false); }
  }

  async function submit() {
    if (!confirmation || confirming.current) return;
    const { id, node, config } = confirmation;
    if (!current.current.nodes.some(item => item.id === node) || locked(node)) return;
    confirming.current = true;
    updating.current.add(id);
    setBusy(true);
    try {
      if (!patch(node, { pending:{ id, config } })) return;
      setConfirmation(undefined);
      await request('submit', { id, confirmed:true });
    } catch (err) {
      if (err.rejected) applyRun(node, { id, state:'failed', message:err.message });
      else setError('未收到提交确认，正在核对原任务。');
    } finally { confirming.current = false; updating.current.delete(id); setBusy(false); }
  }

  async function resume(id: string) {
    const pending = current.current.nodes.find(node => node.id === id)?.data.pending;
    if (!pending) return;
    try { applyRun(id, await request('resume', {id:pending.id})); }
    catch (err) { setError(err.message); }
  }

  function copy(id: string) {
    const node = current.current.nodes.find(node => node.id === id);
    if (node) create(node.type, {x:node.position.x+32,y:node.position.y+32}, {config:node.data.config,asset:node.data.asset});
  }

  return <div className="mov-canvas mov-wb-theme" onKeyDown={event => {
    if (event.nativeEvent.isComposing || (event.target as HTMLElement).closest('input,textarea,select,button,[contenteditable]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
      const node = current.current.nodes.find(item => item.selected);
      if (node) { event.preventDefault(); copy(node.id); }
    }
    if (event.key === 'Escape') { setMenu(undefined); setPreview(undefined); setPicker(undefined); if (!busy) setConfirmation(undefined); }
  }} onPaste={event => {
    if ((event.target as HTMLElement).closest('input,textarea,[contenteditable]')) return;
    const files = Array.from(event.clipboardData.files).filter(file => file.type.startsWith('image/'));
    if (files.length) { event.preventDefault(); void upload(files); }
  }}>
    <CanvasHeader name={project.name} rename={name => change(old => ({...old,name}))} back={back} />
    <CanvasSidebar add={element => { const rect=element.getBoundingClientRect(); showMenu(rect.right+6,rect.top,center()); }} upload={() => openFiles()} />
    <div className="mov-canvas-surface" ref={surface} tabIndex={0} onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault();
        const point = flow.screenToFlowPosition({x:event.clientX,y:event.clientY});
        void upload(Array.from(event.dataTransfer.files),point);
      }}>
      <Actions.Provider value={{ model,modelMessage,reloadModels:() => setModelRevision(value => value+1),focus,patch,preview:setPreview,prepare,resume,upload,choose,copy,locked,
        remove:(id:string) => change(old => ({...old,nodes:old.nodes.filter(node => node.id !== id)})),
        fromImage:(id:string,image:ImageRef) => {
          const source = current.current.nodes.find(node => node.id === id);
          if (source) newImage({x:source.position.x+400,y:source.position.y},image);
        },
      }}>
        <ReactFlow nodes={project.nodes.map(node => ({...node,dragHandle:'.mov-canvas-card > header',deletable:!locked(node.id)}))}
          nodeTypes={nodeTypes} nodesConnectable={false} edges={[]} minZoom={.2} maxZoom={2.5}
          defaultViewport={initial.viewport} zoomOnDoubleClick={false} panOnDrag={[0,1,2]} panActivationKeyCode="Space"
          deleteKeyCode={['Backspace','Delete']} onPaneClick={event => {
            if (event.detail === 2) {
              showMenu(event.clientX,event.clientY,flow.screenToFlowPosition({x:event.clientX,y:event.clientY}));
            } else setMenu(undefined);
          }}
          onNodesChange={changes => change(old => ({...old,nodes:applyNodeChanges(changes,old.nodes)}),
            changes.some(item => item.type === 'remove' || item.type === 'position' && item.dragging === false))}
          onMoveEnd={(_,viewport) => change(old => ({...old,viewport}))}>
          <Background gap={24} size={1.2} color="var(--canvas-dot)" />
        </ReactFlow>
      </Actions.Provider>
      {!project.nodes.length && <CanvasEmptyState create={initialNode} />}
      <CanvasControls />
      {menu && <NodeMenu {...menu} generate={() => newImage(menu.point)} upload={() => openFiles(menu.point)} />}
      {error && <div className="mov-canvas-error" role="alert">{error}<button onClick={() => setError('')}>关闭</button></div>}
    </div>
    <input hidden ref={input} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => {
      void upload(Array.from(event.target.files || []),uploadPosition.current);
      event.target.value='';
    }} />
    {confirmation && <div className="mov-canvas-overlay"><section role="dialog" aria-modal="true" aria-label="确认图片生成费用">
      <h2>确认图片生成费用</h2><p>Seedream 5.0 Pro · 2048 × 2048 · 1 张</p>
      <p>本次图片生成单独按渠道实际用量计费。</p><blockquote>{confirmation.config.prompt}</blockquote>
      {confirmation.config.reference && <p>参考图 · {confirmation.config.reference.name}</p>}
      <footer><button autoFocus disabled={busy} onClick={() => setConfirmation(undefined)}>取消</button>
        <button className="mov-canvas-primary" disabled={busy} onClick={() => void submit()}>确认并生成</button></footer>
    </section></div>}
    {preview && <div className="mov-canvas-overlay"><section role="dialog" aria-modal="true" aria-label="图片预览">
      <img className="mov-canvas-large" src={preview.url} alt={preview.name} />
      <footer><a href={preview.url} download={preview.name} target="_blank" rel="noreferrer">下载／打开原图</a>
        <button autoFocus onClick={() => setPreview(undefined)}>关闭</button></footer>
    </section></div>}
    {picker && <div className="mov-canvas-overlay"><section role="dialog" aria-modal="true" aria-label="选择素材">
      <h2>选择图片素材</h2>
      {picker.images.length ? <div className="mov-canvas-picker">{picker.images.map(image =>
        <ImagePreview key={image.url} image={image} preview={() => {setReference(picker.id,image);setPicker(undefined);}} />)}</div> : <p>还没有图片素材。</p>}
      <button autoFocus onClick={() => setPicker(undefined)}>关闭</button>
    </section></div>}
  </div>;
}
