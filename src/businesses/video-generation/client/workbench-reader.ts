import { WORKBENCH_READ_PATH } from '../../../shared/constants/workbench.js';

export async function requestWorkbench(input: object, signal: AbortSignal) {
  const response = await fetch(new URL(WORKBENCH_READ_PATH, document.baseURI), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  });
  if (!response.ok) throw new Error('Workbench read failed: ' + response.status);
  return response.json();
}
