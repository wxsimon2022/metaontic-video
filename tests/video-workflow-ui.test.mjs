import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const canvas = await readFile(new URL('../src/businesses/video-workflow/client.ts', import.meta.url), 'utf8');
const client = await readFile(new URL('../src/businesses/video-generation/client.ts', import.meta.url), 'utf8');

test('flow canvas keeps React hooks in a fixed order when opening a workflow', () => {
  const componentStart = canvas.indexOf('return function WorkflowView');
  const firstConditionalReturn = canvas.indexOf('if(!doc){', componentStart);
  assert.notEqual(componentStart, -1);
  assert.notEqual(firstConditionalReturn, -1);
  assert.doesNotMatch(canvas.slice(firstConditionalReturn), /React\.use(?:Effect|LayoutEffect|Memo|Callback|State|Ref)\s*\(/);
  assert.match(canvas.slice(componentStart, firstConditionalReturn), /React\.useEffect\(\(\)=>\{if\(pickerOpen\)/);
  assert.match(canvas.slice(firstConditionalReturn), /keyboardHandlers\.current=\{keydown,keyup,blur,paste\}/);
});

test('first-time entry offers creation goals without asking users to choose a workflow template', () => {
  const emptyState = canvas.slice(canvas.indexOf("if(!doc){"), canvas.indexOf('if(snapshotOnly&&run)'));
  for (const label of ['一句话生成视频', '让图片动起来', 'AI 导演帮我创作', '自由创作']) assert.ok(emptyState.includes(label));
  assert.match(emptyState, /更多创作方式/);
  assert.match(emptyState, /继续之前的创作/);
});

test('flow canvas render exceptions produce a recoverable panel instead of a blank workbench', () => {
  assert.match(client, /class WorkflowRenderBoundary extends ReactComponent/);
  assert.match(client, /流程画布暂时无法显示。/);
  assert.match(client, /WorkflowRenderBoundary,\{component,componentProps:props\}/);
});
