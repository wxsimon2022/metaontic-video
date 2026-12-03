export const performance = '从人物当下目的写动作、呼吸、重心、视线或停顿。例：杯子停在半空，眉毛轻抬，随后才转头。只给当前反应需要的细节，不给所有人物套相同微表情。';

/** Observable cues are optional and local to the chosen beat. */
export const facialExpressions = {
  happy: '眼角放松，嘴角轻抬',
  surprised: '眉峰抬起，视线停在触发物上片刻',
  awkward: '视线短暂避开，嘴角收住再回应',
  angry: '下颌收紧，开口前顿一下',
  tense: '呼吸变浅，视线停在目标上',
  sad: '目光下垂，呼气后暂不接话',
  doubtful: '眼神停住，头微侧再看对方',
  smug: '下巴略抬，笑意短暂停留',
  dismissive: '目光移开，语气简短',
  resigned: '缓慢呼气，肩略放松',
  shy: '避开目光片刻，再短暂看回应对象',
  moved: '注视对方，声音停半拍再继续',
  hesitant: '开口前停顿，目光在对象与手中物之间移动',
  calm: '视线稳定，呼吸自然',
  afraid: '上身微收，眼睛留意触发方向',
  thoughtful: '目光停住，思索片刻后再回应',
} as const;

export const performanceDirection = '按人物目标和关系安排站位、视线及动作距离，先有触发事件再安排可见反应。只选一两种自然特征，稳定口播或纪实可维持情绪。短剧默认看交谈对象，口播可看镜头，访谈按采访形式决定；正反打保持轴线。只在当前环境和剧情需要时安排放杯、扶椅起身、点头等生活动作，保持重心和接触顺序。轮到的人开口，其他人倾听；如需抢话，经已审核剧本明确标注，不能假定模型可按指定音轨重叠。需要反应时留短停顿或同框观察，不强加特写。';

const genrePerformance: Record<string, string> = {
  short_drama: '用人物关系决定距离与反应，只在剧情转折处留反应节拍；无直视镜头要求时看向交谈对象。',
  comedy: '笑点由人物认真行动与情境反差产生，给对方听懂、停住再回应的空间，不让所有人夸张表演。',
  DOCUMENTARY: '观察当前人物的生活动作与可见神态，未拍到或未经确认的反应不写成事实。',
  rural_documentary: '以具体生活动作、道具习惯和现场声音呈现人物；地域与年龄本身不决定步态、口音或表情。',
  talking_head: '引导自然注视镜头、句末停顿和有意义的手势，原话及口音按用户要求。',
  product_sales: '明确手与商品的接触、操作反馈、展示角度和放回，避免挡住品牌或暗示未证实效果。',
  commercial_ad: '让人物动作服务真实可见的商品使用和主体识别。',
  dance: '写清支撑脚、重心过渡、节拍与停稳，镜头中保持所需肢体可见。',
  interview: '根据采访形式看向采访者或镜头，保留倾听、回应和自然停顿，未取得的答案不补写。',
};

export function performanceForGenres(genres: readonly string[]) {
  const selected = [...new Set(genres.map(id => Object.hasOwn(genrePerformance, id) ? genrePerformance[id] : '').filter(Boolean))];
  return selected.length ? '【类型表演】' + selected.join(' ') : '';
}
