const actor = (character_id, name, anchor, relationship) => ({
  character_id, name,
  costumes: [{ costume_id: character_id + '-base', character_id }, { costume_id: character_id + '-alternate', character_id }],
  performance_profile: {
    attributes: [{ key: '身份锚点', value: anchor, source: 'user' }],
    ...(relationship ? { relationships: [relationship] } : {}),
  },
});
const beat = (actor_id, start_ms, end_ms, action, detail = {}) => ({ actor_id, start_ms, end_ms, action, ...detail });
const line = (dialogue_id, speaker_id, exact_text) => ({ dialogue_id, speaker_id, exact_text, scene_id: 'room' });
const prop = (prop_id, holder_id, position) => ({ prop_id, holder_id, position });

export const performanceCases = [
  { id: 'rural-comedy', input: '两位农村老人坐在院门口聊天，听见自己的木凳响。', count: 2, relation: '熟人同桌，留出接话停顿', lines: [line('D1','A','这凳子怎么响？'), line('D2','B','你先站起来听听。')], beats: [beat('A',0,4000,'摸扶手后开口',{dialogue_id:'D1',target_id:'B'}),beat('B',4500,8500,'看向声音出处再回应',{dialogue_id:'D2',expression:'thoughtful'})] },
  { id: 'bedroom-couple', input: '夫妻在卧室收拾衣物，保持熟悉的日常语气。', count: 2, relation: '夫妻分工收拾，保留分开的站位和生活语气', beats: [beat('A',0,4500,'把叠好的衣物放到床侧'),beat('B',4000,8000,'接过衣物后在边桌放稳')] },
  { id: 'cafe-talk', input: '咖啡厅里两个女人交谈，一人说完另一人才回应。', count: 2, relation: '相对就座，目光在杯沿与对方之间切换', lines:[line('D1','A','你坐这里吧。'),line('D2','B','好，我听你说。')], beats:[beat('A',0,3500,'向对面示意座位',{dialogue_id:'D1',target_id:'B'}),beat('B',4000,7500,'放慢回应',{dialogue_id:'D2',expression:'calm'})] },
  { id: 'three-person', input: '三人轮流说话，互相倾听。', count: 3, lines:[line('D1','A','门开了。'),line('D2','B','我看到了。'),line('D3','C','那就等一会。')], beats:[beat('A',0,3000,'先说',{dialogue_id:'D1'}),beat('B',3500,6500,'听完接话',{dialogue_id:'D2'}),beat('C',7000,10000,'再给回应',{dialogue_id:'D3'})] },
  { id: 'mandarin', input: '单人普通话口播，正视镜头，无字幕。', lines:[line('D1','A','今天，我只讲一件事。')], beats:[beat('A',0,4500,'看镜头，用普通话完整说一句后停顿',{dialogue_id:'D1',expression:'calm'})] },
  { id: 'emotional-shift', input: '人物原本高兴，得知约定取消后失落。', shots:[{ entry:[{character_id:'A',emotion:'开心'}],exit:[{character_id:'A',emotion:'失落'}],emotion_trigger:'得知约定取消',beats:[beat('A',5000,9000,'收住笑意，移开目光',{expression:'sad'})] }] },
  { id: 'sit-stand-walk', input: '人物从坐姿站稳再走向门口。', shots:[{entry:[{character_id:'A',posture:'坐稳'}],exit:[{character_id:'A',posture:'走到门口后站稳'}],beats:[beat('A',0,4000,'双脚踩稳，再借扶手起身'),beat('A',4000,9500,'站稳后走向门口并停下')]}] },
  { id: 'cup-steps', input: '拿起、放下并重新拿起同一个茶杯。', props:['cup'], shots:[
    { props_start:[prop('cup',undefined,'桌面')],props_end:[prop('cup','A','右手')],beats:[beat('A',0,3000,'右手拿起茶杯',{prop_ids:['cup']})] },
    { props_start:[prop('cup','A','右手')],props_end:[prop('cup',undefined,'桌面')],beats:[beat('A',0,3000,'右手放杯，杯底触桌后松手',{prop_ids:['cup']})] },
    { props_start:[prop('cup',undefined,'桌面')],props_end:[prop('cup','A','右手')],beats:[beat('A',0,3000,'右手再拿起原杯',{prop_ids:['cup']})] },
  ] },
  { id: 'product-use', input: '只展示人物使用同一个商品，不新增功效。', props:['product'], beats:[beat('A',0,4000,'取到同一件商品，手部让出标签',{prop_ids:['product']}),beat('A',5000,9000,'用完放回原处',{prop_ids:['product']})] },
  { id: 'reference-dance', input: '参考图中的同一位人物做两步舞蹈，保留外貌服装。', reference:true, beats:[beat('A',0,5000,'先左脚承重再把重心移到右脚，停稳')] },
  { id: 'three-shots', input: '同一人物跨三个镜头保持站位和服装。', shots: Array.from({length:3},()=>({entry:[{character_id:'A',position:'桌旁',costume_id:'A-base'}],exit:[{character_id:'A',position:'桌旁',costume_id:'A-base'}]})) },
  { id: 'multi-segment', input: '同一位修理师跨两个视频段继续原动作。', segmented:true, reference:true, shots:[
    {exit:[{character_id:'A',position:'修理台前',posture:'站稳',costume_id:'A-base'}]},
    {entry:[{character_id:'A',position:'修理台前',posture:'站稳',costume_id:'A-base'}],beats:[beat('A',0,3000,'承接上一段，握住原零件继续动作')]},
  ] },
  { id: 'clothing-only', input: '只更换这个人物的服装，保留已锁定外貌。', revision:'costume', beats:[beat('A',0,5500,'延续原有走位')] },
  { id: 'emotion-only', input: '只调整本镜情绪为犹豫，保持原剧情与位置。', revision:'emotion', beats:[beat('A',0,4000,'开口前停半拍',{expression:'hesitant'})] },
  { id: 'one-quote', input: '只把第二句话改成“等我回来。”', count:2, revision:'dialogue', lines:[line('D1','A','门开了。'),line('D2','B','等我回来。')], beats:[beat('A',0,3000,'自然开口',{dialogue_id:'D1'}),beat('B',3500,8000,'等对方说完回应',{dialogue_id:'D2'})] },
  { id: 'action-time-conflict', input: '人物同一时间站起并坐下。', beats:[beat('A',0,4000,'起身'),beat('A',2500,5000,'坐下')], error:'PERFORMANCE_ACTION_OVERLAP' },
  { id: 'wrong-speaker', input: '原稿由 B 说台词，制作方案把它分给 A。', count:2, lines:[line('D1','B','门开了。')], beats:[beat('A',0,4000,'开口',{dialogue_id:'D1'})], error:'PERFORMANCE_DIALOGUE_SPEAKER' },
  { id: 'prop-continuity-error', input: '第一个镜头杯子在甲手里，第二个镜头没有交接就到乙手里。', count:2, props:['cup'], shots:[
    { props_end:[prop('cup','A','右手')] }, {props_start:[prop('cup','B','左手')]},
  ], error:'PERFORMANCE_PROP_DISCONTINUITY' },
];

export function materializePerformanceCase(item) {
  const ids = ['A','B','C'].slice(0,item.count || 1);
  const names = ['甲','乙','丙'];
  const cast = ids.map((id, i) => actor(id, names[i], item.reference ? '同一参考图人物及可见造型' : '沿用原稿的人物设定',
    item.relation && i === 0 ? {character_id:'B',behavior:item.relation} : undefined));
  const shots = (item.shots || [{beats:item.beats}]).map((performance,index) => {
    const duration = item.segmented || (item.shots?.length ?? 1) === 1 ? 15_000 : 5_000;
    return { shot_id:'S'+(index+1), scene_id:'room', start_ms:duration*index, end_ms:duration*(index+1), duration_ms:duration,
      character_ids:ids, costume_ids:ids.map(id=>id+'-base'), prop_ids:item.props || [], dialogue_refs:(item.lines || []).map(value=>value.dialogue_id),
      performance };
  });
  return {
    assets:{ characters:cast, scenes:[{scene_id:'room'}], props:(item.props || []).map(prop_id=>({prop_id,name:prop_id==='cup'?'茶杯':'商品'})) },
    script:{ characters:cast.map(({character_id,name})=>({character_id,name})), dialogue:item.lines || [], scenes:[{scene_id:'room'}] },
    shots,
    before: item.input + (item.lines?.length ? '\n' + item.lines.map(entry=>names[ids.indexOf(entry.speaker_id)]+'：“'+entry.exact_text+'”').join('\n') : ''),
  };
}
