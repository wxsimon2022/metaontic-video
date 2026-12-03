import { cinematicGenres } from './index.js';
import talkingHead from './talking-head.js';

const genre = (name: string, narrative: string, quality: string, skills: readonly string[] = ['storytelling']) =>
  ({ name, narrative, quality, skills });

/** Narrative purpose and evidence only. Lighting palettes and camera defaults belong to other dimensions. */
export const CREATIVE_GENRES = {
  short_drama: genre('剧情短剧', cinematicGenres.DRAMA, '人物选择推动结果，保留已给人物与结局。', ['storytelling', 'performance']),
  comedy: genre('搞笑短剧', cinematicGenres.COMEDY, '包袱有铺垫，靠人物反应和停顿兑现。', ['performance', 'editing']),
  emotional_drama: genre('情感短剧', '用关系中的一个动作或决定推进情绪，让反应和沉默留下余韵。', '不靠突然换人或强加悲剧煽情。', ['performance', 'dialogue']),
  product_sales: genre('商品带货', cinematicGenres.COMMERCIAL, '使用过程可见，口播卖点只来自已确认资料。'),
  commercial_ad: genre('商业广告', '从品牌主张选一段可见证据，以动作和产品记忆点收束。', '不伪造功效、认证、Logo或包装。'),
  portrait_documentary: genre('人物纪录片', '以真实行为和已授权的原话呈现人物处境，缺证据留为观察计划。', '不编造履历、内心或采访。', ['sound']),
  rural_documentary: genre('乡土纪录片', cinematicGenres.DOCUMENTARY, '地域、动作与劳动细节有据，避免假采访。', ['sound', 'continuity']),
  nature_documentary: genre('自然纪录片', '从真实生境和行为展开，关注可观察痕迹与环境变化。', '物种、季节和地理不能臆造。', ['continuity']),
  talking_head: genre('人物口播', talkingHead, '说话人、原话、口音及停顿一致；不要求硬切。', ['dialogue', 'sound']),
  interview: genre('人物采访', '用有证据的问答、停顿和反应建立人物；把拟问与已有回答分开。', '无原始回答时不填写受访者原话。', ['dialogue']),
  landscape_promo: genre('风光宣传片', cinematicGenres.PROMOTIONAL, '保留真实地貌，用空间层次而非虚构景观增加变化。'),
  city_promo: genre('城市宣传片', '沿真实街区、地标或公共活动的关系推进，把地点识别留给可见证据。', '不虚构地标位置和城市数据。'),
  dance: genre('舞蹈视频', '围绕已选动作、节拍、支撑脚和落点组织，不凭空加入支线。', '保留主体、服装与全身动作可读性。', ['performance', 'continuity']),
  action: genre('动作视频', '行动按预备、发力、接触、恢复推进，明确参与者、重心和终态。', '动作不瞬移，不擅自追加未指定的行为。', ['performance', 'continuity']),
  animation: genre('动画视频', '以角色剪影、关键姿势和道具反馈表现事件，保持世界规则。', '符号与动作有清楚节拍，角色造型不随机变动。', ['continuity']),
  science_fiction: genre('科幻创作', '先遵守已有世界设定，用一个可见的因果事件呈现技术或空间变化。', '只在授权的虚构范围内新增设定。'),
  music_video: genre('音乐视频', '按乐句、强拍或音乐情绪组织意象变化；无音源证据时只给节拍方案。', '不演示已授权音乐或已实现同步之外的承诺。', ['editing', 'sound']),
  free: genre('自由创作', '从原始意图选择单个动作、观察或事件，不强制加入人物和冲突。', '优先核对原意再选择表现方法。', []),
};
