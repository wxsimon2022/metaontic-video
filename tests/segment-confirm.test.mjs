import { api as context } from './module-test-api.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

test('续做确认说清第几段做完、接下来第几段、整条还差多少', () => {
  const generated = context.segmentContinueLine({ toolName: 'video_generate', done: 1, lastSeconds: 15, nextSeconds: 5 });
  assert.equal(generated.zh, '第 1 段（15 秒）已经生成好。接下来生成第 2 段（5 秒）');
  assert.match(generated.en, /Segment 1 \(15s\) is done/);
  assert.match(generated.en, /Next up: generate segment 2 \(5s\)/);

  const extended = context.segmentContinueLine({ toolName: 'video_extend', done: 2, lastSeconds: 15, nextSeconds: 4 });
  assert.equal(extended.zh, '第 2 段（15 秒）已经生成好。接下来延长第 3 段（4 秒）');
  assert.match(extended.en, /Next up: extend segment 3 \(4s\)/);

  const first = context.segmentContinueLine({ done: 0, lastSeconds: 0, nextSeconds: 15 });
  assert.match(first.zh, /还没有生成任何分段/);
  assert.doesNotMatch(first.zh, /已经生成好/);
  assert.doesNotMatch(first.en, /Segment 0/);
});

test('续拍确认读取交付探测保存的累计参考视频时长', async t => {
  const dir = await mkdtemp(path.join(tmpdir(),'mov-segment-duration-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const segment = {index:1,kind:'generate',seconds:15,taskId:'task',status:'succeeded',videoUrl:'https://example.invalid/clip.mp4'};
  const config = {};
  await context.saveProgress(dir,{config,toolName:'video_generate',stamp:'test',prompt:'演示',
    fullPlan:[{kind:'generate',seconds:15},{kind:'extend',seconds:15}],
    cursor:15,referenceUrl:segment.videoUrl,options:{},segments:[segment]});
  const unmeasured = await context.estimateArgsFor(config,'video_generate',{resume:dir});
  assert.equal(unmeasured.inputVideoSeconds,15);
  assert.equal(unmeasured.inputDurationEstimated,true);
  const tool = context.withResumeLock({execute:async()=>({resumeDir:dir,segments:[{...segment,durationSeconds:30}]})},
    'video_generate',config);
  await tool.execute({resume:dir},{});
  assert.equal((await context.readPauseFile(dir)).steps[0].durationSeconds,30);
  const measured = await context.estimateArgsFor(config,'video_generate',{resume:dir});
  assert.equal(measured.inputVideoSeconds,30);
  assert.equal(measured.inputDurationEstimated,false);
});
