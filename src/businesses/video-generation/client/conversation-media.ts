/** 把已完成视频提升为对话里的独立结果行，避免只藏在可折叠的工具卡里。 */
export const VIDEO_RESULT_NODE_KIND = 'dsh-metaontic-video-result';
const VIDEO_TOOLS = new Set(['video_generate', 'video_extend', 'video_status']);

function eventTurn(event: any) {
  const turn = event?.data?.turn;
  return Number.isSafeInteger(turn) && turn >= 0 ? turn : undefined;
}

/** 只取结果里已经生成成功的视频，不把请求参数或参考图复制到对话节点。 */
export function videoMediaFromMeta(meta: any) {
  const projected = meta?.metaonticMedia;
  if (projected?.version !== 1 || !Array.isArray(projected.media)) return [];
  const media = [], seen = new Set();
  for (const item of projected.media) {
    if (item?.kind !== 'video' || (!item.localPath && !item.url)) continue;
    const key = item.localPath || item.url;
    if (seen.has(key)) continue;
    seen.add(key);
    media.push({ kind: 'video', label: String(item.label || '视频'), ...(item.localPath ? { localPath: item.localPath } : {}), ...(item.url ? { url: item.url } : {}) });
    if (media.length >= 40) break;
  }
  return media;
}

export function videoMediaFromEvent(event: any) {
  if (event?.type !== 'tool/result' || event?.data?.isError === true) return [];
  const name = event.data?.name || event.data?.call?.name;
  if (name && !VIDEO_TOOLS.has(name)) return [];
  return videoMediaFromMeta(event.data?.meta);
}

/** 与宿主会话节点约定一致：结果行落在 session，不随工具过程折叠。 */
export function createVideoResultDefinition() {
  return {
    kind: VIDEO_RESULT_NODE_KIND,
    target: 'chat',
    match(event: any) {
      if (eventTurn(event) === undefined) return null;
      return videoMediaFromEvent(event).length ? { id: `result:${event.seq}`, role: 'start' } : null;
    },
    start(_context: any, match: any) {
      const turn = eventTurn(match.event);
      const media = videoMediaFromEvent(match.event);
      if (turn === undefined || !media.length) throw new Error('metaontic-video result requires a completed video');
      return { turn, media, seq: match.event.seq };
    },
    update(context: any) { return context.state; },
    buildViewNode(context: any) {
      const state = context.state;
      if (!state?.media?.length) return null;
      return {
        key: context.key,
        kind: VIDEO_RESULT_NODE_KIND,
        id: context.id,
        target: 'chat',
        anchorSeq: state.seq,
        location: { kind: 'session' },
        visibility: 'visible',
        data: { turn: state.turn, media: state.media },
      };
    },
  };
}

export function createVideoResultNode({ h, MediaPreview }: any) {
  return function VideoResultNode(props: any) {
    const media = Array.isArray(props?.node?.data?.media) ? props.node.data.media : [];
    if (!media.length) return null;
    return h('section', { className: 'mov-chat-video-result', 'data-field': 'chat-video-result' },
      h(MediaPreview, { items: media, initialLimit: 2 }));
  };
}
