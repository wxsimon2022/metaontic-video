/** Production heuristic only. The model's actual reading speed still needs playback review. */
export function estimateDialogueMs(text: string, options: { language?: string; rate?: number; pauseMs?: number } = {}) {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const latin = options.language ? (text.match(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g)?.length ?? 0) : 0;
  const numbers = options.language ? (text.match(/\d/g)?.length ?? 0) : 0;
  const chinese = han > 0 || /^(?:zh(?:-|$)|中文|普通话|粤语)/i.test(options.language || '');
  const units = chinese ? han + latin * 2 + numbers : latin + numbers;
  return Math.ceil((units / (options.rate || (chinese ? 4 : 2.5))) * 1000) + (options.pauseMs || 0);
}

export function exceedsDialogueBudget(estimatedMs: number, availableMs: number) {
  return estimatedMs > availableMs * 1.25;
}
