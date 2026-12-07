export interface ImageRef {
  name: string;
  url: string;
  assetId?: string;
  workspace?: string;
  runId?: string;
}
export interface ImageConfig {
  prompt: string;
  model: string;
  reference?: ImageRef;
}
export interface CanvasRun {
  id: string;
  state: 'running' | 'complete' | 'failed' | 'unknown';
  taskId?: string;
  message?: string;
  image?: ImageRef;
}
export interface CanvasNodeData {
  config?: ImageConfig;
  asset?: ImageRef;
  results?: { image: ImageRef; config: ImageConfig }[];
  pending?: { id: string; config: ImageConfig; run?: CanvasRun };
}
