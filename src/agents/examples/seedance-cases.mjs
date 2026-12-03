export const seedance20 = 'doubao-seedance-2-0-mini-260615';
export const seedance25 = 'doubao-seedance-2-5-260628';

export const seedanceCases = [
  { id: 'five-second-product', seconds: 5, input: '玻璃瓶留在同一位置，固定近景，侧光沿瓶肩移过，标签保持清晰。' },
  { id: 'dog-run', seconds: 10, input: '同一只小狗沿院内石板路跑到门边停稳。机位平移跟随，只有脚步和环境声，无对白。' },
  { id: 'rural-comedy', seconds: 15, input: '[0–7000ms] 两位老人听到木凳响，互看一眼。\n[7000–15000ms] 一人抬手指椅子，另一人起身发现响声来自自己。' },
  { id: 'couple', seconds: 15, input: '妻子：“汤快凉了。”\n丈夫：“我给你盛一碗。”\n分先后说完，两人保留动作和停顿。' },
  { id: 'sales', seconds: 15, input: '展示350毫升保温杯开盖、盛水与关盖的过程，不编造保温数据。', lockedConstraints: ['禁止虚构保温时间。'] },
  { id: 'mandarin', seconds: 15, input: '讲述人：“今天，我只讲一件事。”\n标准普通话，固定中景，话后停顿，不添加字幕。' },
  { id: 'oasis', seconds: 15, input: '从沙丘边缘沿真实河道缓慢升高，从前景沙脊过渡到绿洲全貌。无建筑。' },
  { id: 'dance-reference', seconds: 15, input: '参考图的人原地两步重心转换再停稳，保持外貌、服装和全身构图。', referenceAssets: ['first_frame'], model: seedance25, warning: 'SEEDANCE_ADAPTIVE_RATIO' },
  { id: 'product-reference', seconds: 15, input: '图片1保持产品包装，图片2仅约束场景；瓶身转动少量角度后停住。', referenceAssets: ['reference_image', 'reference_image'] },
  { id: 'three-speakers', seconds: 15, input: '阿杰说{等一下。}\n小叶说{门开了。}\n老人说{让它开着。}\n他们按顺序说话，结束后保留反应。' },
  { id: 'overlong-dialogue', seconds: 5, input: '人物说{今天我们邀请所有伙伴来到院子里看看这把祖父留下来的木椅是怎样被重新修好的。}', error: 'SEEDANCE_DIALOGUE_BUDGET' },
  { id: 'complex-action', seconds: 5, input: '【动作】一边提篮子一边用同只手推门。\n【动作】转身。\n【动作】跨过门槛。', warning: 'SEEDANCE_ACTION_COMPLEXITY' },
  { id: 'camera-conflict', seconds: 10, input: '【运镜】固定机位、环绕\n人物保持不动。', error: 'SEEDANCE_CAMERA_CONFLICT' },
  { id: 'unsupported-parameter', seconds: 15, input: '保持构图。', resolution: '8k', error: 'SEEDANCE_SPEC' },
  { id: 'ratio-only', seconds: 15, input: '固定全景，两人递伞，接稳后才松手。', ratio: '16:9', compareRatio: '9:16' },
  { id: 'documentary-60', input: '记录修车师开工到交车，不虚构采访；环境声自然。', model: seedance25, segments: [
    { seconds: 30, creativeIntent: '[0–30000ms] 清早摆放工具，检查车轮与手边零件。环境只取实声。' },
    { seconds: 30, mode: 'extend', referenceAssets: ['reference_video'], creativeIntent: '[0–30000ms] 承接修理台光线和持物手，装回车轮后交车。' },
  ] },
];

export function materializeSeedanceCase(item) {
  const base = {
    model: item.model || seedance20, mode: 'generate', creativeIntent: item.input,
    seconds: item.seconds, ratio: item.ratio || '9:16', resolution: item.resolution || '720p',
    generateAudio: true, referenceAssets: item.referenceAssets || [], lockedConstraints: item.lockedConstraints,
  };
  return (item.segments || [{}]).map(segment => ({ ...base, ...segment }));
}
