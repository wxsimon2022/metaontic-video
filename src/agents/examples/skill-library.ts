import type { CreativeExample } from './schema.js';

const reviewed = '本轮按可观察画面、动作连续性、职责适配和模型执行风险完成人工规则审阅；未进行模型或视频验证。';
const make = (id:string,title:string,type:CreativeExample['exampleType'],genre:string,roles:CreativeExample['applicability'],analysis:string,field:'cinematography'|'performanceDesign'|'soundDesign',text:string):CreativeExample => ({
  id:`skill-${id}`,version:1,title,description:analysis,exampleType:type,genre,style:'task-fit',tags:[id,genre,type],applicableModes:['*'],applicableModels:['*'],
  originalUserInput:`需要${title}的专业表达。`,[field]:text,finalPrompt:text,professionalAnalysis:analysis,qualityHighlights:[analysis],knownRisks:['实际生成表现取决于所用模型能力'],applicability:roles,
  validationStatus:'REVIEWED',source:'original-authored',reviewEvidence:reviewed,enabled:true,createdAt:'2026-12-03',updatedAt:'2026-12-03',
});
export const specializedExamples:CreativeExample[] = [
  make('camera-two-shot','双人同框倾听','cinematography','short-drama',['storyboard','prompt-engineer','reviewer'],'同框保留说话者与倾听者的关系，适合简短自然对话。','cinematography','起始为稳定双人中景；说话者转向对方，倾听者只点头一次；镜头不移动，结束仍保留两人视线关系。'),
  make('camera-reaction','台词后的反应停顿','cinematography','comedy',['storyboard','prompt-engineer','reviewer'],'反应镜头只在对白造成可见变化时使用，保留喜剧停顿。','cinematography','台词结束后留半拍，再切倾听者近景；眉毛轻抬后看回说话者，停在尚未回答的表情。'),
  make('camera-product-macro','商品材质微距','cinematography','commercial',['storyboard','prompt-engineer','reviewer'],'微距应显示真实材质和可识别结构，避免无意义环绕。','cinematography','从固定侧前方近摄标签边缘，柔光沿玻璃弧面移动；焦点停在瓶盖接缝，商品不旋转、不改包装。'),
  make('camera-space-reveal','前景遮挡揭示空间','cinematography','landscape',['storyboard','prompt-engineer','reviewer'],'移动有明确空间揭示目标，主体和地理关系可辨。','cinematography','摄影机从近处树叶后缓慢横移，树叶离开画面后显出远处河岸；只做横移，终点保持地形层次。'),
  make('performance-listen','自然倾听与回看','performance','short-drama',['character','storyboard','reviewer'],'倾听反应由对方话语触发，眼神先停留再移动。','performanceDesign','听者看着说话人，手指停下整理餐巾；对方说完后短暂停顿，再低头看桌面，不抢话。'),
  make('performance-comedy-beat','喜剧停顿后的表情变化','performance','comedy',['character','storyboard','reviewer'],'笑点落在事实反差，表演只呈现一处克制反应。','performanceDesign','听到反差对白后，人物维持原来的得意姿势半拍，笑容慢慢收住，眼神移向手边物件。'),
  make('performance-prop-pass','递交道具的动作连续','performance','short-drama',['character','storyboard','reviewer'],'手、道具和接收者的动作先后明确，避免物品瞬移。','performanceDesign','递出者先将杯底放稳在桌沿，再松手；接收者看向杯子，伸手握住杯身后才拿起。'),
  make('audio-dialogue-priority','短剧对白与音乐主次','audio','short-drama',['sound','dialogue','reviewer'],'对白是叙事主体，音乐克制或留空，停顿与反应保留。','soundDesign','逐句标明说话人和原文；轮到的一人说话，另一人倾听。环境底声轻且连续，音乐可无，不覆盖对白停顿。'),
  make('audio-documentary-bed','纪录片环境声层次','audio','documentary',['sound','dialogue','reviewer'],'环境声来自画面可见地点，旁白补充而不复述。','soundDesign','保留近处水流和衣袖摩擦，远处只留低电平自然环境；旁白间隙让原声独立出现，不默认配乐。'),
  make('audio-foley-contact','动作接触音效','audio','product-ad',['sound','dialogue','reviewer'],'音效紧随可见接触动作，材质与声源匹配。','soundDesign','包装纸只在手指实际折动时发出轻响；商品落桌后有一次短促接触声，动作停止后不重复播放。'),
];
