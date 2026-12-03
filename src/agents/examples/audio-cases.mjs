const cue = (dialogue_id, start_ms = 0, end_ms = 6000, more = {}) =>
  ({ track: 'dialogue', dialogue_id, start_ms, end_ms, ...more });
const entry = (original_text, pronunciation, source, dialogue_id) => ({ original_text, pronunciation, source, dialogue_id });
export const audioCases = [
  { id:'rural-comedy', input:'15秒农村老人聊天，笑点后留停顿。', lines:['这凳子怎么响？','你先站起来看看。'], cues:[cue('D1',0,5000,{performance:'自然说完并停一拍'}),cue('D2',6000,13000,{listener_ids:['A']})] },
  { id:'couple', input:'15秒夫妻短剧，完整原话照录。', lines:['汤快凉了。','我给你盛一碗。'], cues:[cue('D1'),cue('D2',7000,13000,{lip_sync:true})] },
  { id:'cafe', input:'两位女性咖啡厅对话，保留杯碟环境声。', lines:['你坐这边吧。','好。'], cues:[cue('D1'),cue('D2',7000,12500),{track:'ambience',start_ms:0,end_ms:15000,sound:'远处低声交谈与轻微杯碟声'}] },
  { id:'three-speakers', input:'三人轮流说，听者不抢话。', lines:['门开了。','我看到了。','等一会。'], cues:[cue('D1',0,4000),cue('D2',4500,8500),cue('D3',9500,14500)] },
  { id:'mandarin', input:'单人普通话口播，正视镜头。', lines:['今天，我只讲一件事。'], cues:[cue('D1',0,9500,{lip_sync:true,pause_ms:500,action:'说完后点头'})], expect:'普通话' },
  { id:'number-price', input:'广告逐字保留118元、15秒和 A15 型号。', lines:['现在118元，15秒完成演示，型号A15。'], cues:[cue('D1',0,13500)], expect:'118元读作一百一十八元' },
  { id:'polyphonic', input:'根据上下文读准“银行”，原话保留。', lines:['我到银行办手续。'], dictionary:[entry('银行','yín háng','verified','D1')], cues:[cue('D1')], expect:'银行读音为yín háng' },
  { id:'place-names', input:'保留民勤、奈曼旗两个地名，未确认读音不猜。', lines:['这次介绍民勤和奈曼旗。'], dictionary:[entry('民勤','mǐn qín','user','D1'),entry('奈曼旗','未确认','unconfirmed','D1')], cues:[cue('D1',0,8500)], expect:'民勤读音为mǐn qín', omit:'奈曼旗读音为' },
  { id:'brand', input:'品牌名按用户口头确认的读法提示，原拼写不改。', lines:['这次演示MetaOnticVideo。'], dictionary:[entry('MetaOnticVideo','按用户确认逐段读品牌名','user','D1')], cues:[cue('D1',0,9500)], expect:'MetaOnticVideo读音为' },
  { id:'overflow', seconds:5, input:'5秒完全保留长对白。', lines:['今天我们邀请所有伙伴来到院子里看看这把祖父留下来的木椅是怎样被重新修好的。'], cues:[cue('D1',0,4000)], error:'AUDIO_DIALOGUE_BUDGET' },
  { id:'exact', input:'保留完整对白，数字只做读音提示。', lines:['我退休金两万。'], cues:[cue('D1',0,6500,{performance:'自然口语，句尾保留短停顿'})], expect:'句尾保留短停顿' },
  { id:'no-music', input:'有原对白，无背景音乐。', lines:['我先去开门。'], noMusic:true, cues:[cue('D1')], expect:'无背景音乐' },
  { id:'ambience-only', input:'只留沙漠原风声，没有人声或音乐。', lines:[], ambienceOnly:true, cues:[{track:'ambience',start_ms:0,end_ms:15000,sound:'荒漠自然风声'}], expect:'仅保留已说明的环境声' },
  { id:'emotion', input:'先高兴，听到消息后声音收低。', lines:['那就下次再约。'], cues:[cue('D1',3500,8500,{performance:'停半拍，声音放轻，保持原话'})], expect:'声音放轻' },
  { id:'product-foley', input:'商品开包装的材质声与接触同步。', lines:[], cues:[{track:'foley',start_ms:1000,end_ms:4200,sound:'短促纸盒摩擦',action:'撕开外包装'}], expect:'随撕开外包装发生' },
  { id:'documentary-60', input:'60秒两章节纪录片，画外旁白不占镜头人物。', lines:['师傅先检查轮胎。','交车前再试一次制动。'], segments:2, narration:true, expect:'画外旁白' },
  { id:'cross-segment', input:'前后两段保持同一人物的声音和原方言。', lines:['就在这里等。','他马上过来。'], segments:2, accent:'用户指定地方口音', expect:'用户指定地方口音' },
  { id:'unsupported-native', input:'指定未知模型却要求生成对白音轨。', lines:['这句必须有声。'], cues:[cue('D1')], model:'unknown-custom-video', error:'SEEDANCE_AUDIO_UNSUPPORTED' },
  { id:'edit-one-line', input:'只修改第二句对白，保留第一句和声音档案。', lines:['门开了。','等我回来。'], cues:[cue('D1'),cue('D2',7000,13000)], edit:'line' },
  { id:'edit-accent', input:'仅把口播口音改为自然粤语表现，沿用指定原话。', lines:['今天，我只讲这一件事。'], accent:'粤语', cues:[cue('D1',0,9000)], edit:'accent', expect:'粤语' },
];

export function audioFixture(item) {
  const seconds = item.segments ? 30 : item.seconds || 15;
  const revisionVoice = { language:'普通话', accent:item.accent || '标准普通话', timbre:'自然清楚' };
  if (item.accent === '粤语') revisionVoice.language = '粤语';
  const actors = ['A','B','C'].map((character_id,index) => ({character_id,name:['甲','乙','丙'][index],voice_profile:revisionVoice}));
  const lines = item.lines.map((exact_text, index) => ({
    dialogue_id:'D'+(index+1), exact_text, speaker_id:item.segments ? 'A' : actors[index].character_id, scene_id:'room',
  }));
  const segmentIds = item.segments ? [0,1] : [0];
  const shots = segmentIds.map(segment => ({
    shot_id:'S'+(segment+1), scene_id:'room', start_ms:segment*seconds*1000, end_ms:(segment+1)*seconds*1000,
    character_ids:item.narration ? [] : actors.map(actor=>actor.character_id), costume_ids:[], prop_ids:[],
    dialogue_refs:item.segments ? [lines[segment].dialogue_id] : lines.map(line=>line.dialogue_id),
    sound_design:{ strategy:'native', no_music:item.noMusic, ambience_only:item.ambienceOnly,
      continuity:item.segments && segment ? '继承前段相同话筒距离、声线和语言，不重说前句' : undefined,
      cues:item.segments ? [cue(lines[segment].dialogue_id, 3000, 13000, item.narration ? {track:'narration'} : {})] : item.cues },
  }));
  const script = { dialogue:lines, pronunciation_dictionary:item.dictionary };
  const assets = {characters:actors, scenes:[{scene_id:'room'}], props:[]};
  return { seconds, script, assets, shots, model:item.model || 'doubao-seedance-2-5-260628' };
}
