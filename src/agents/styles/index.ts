import cinematic from './cinematic.js';
import realistic from './realistic.js';
import commercial from './commercial.js';
import nostalgic from './nostalgic.js';
import minimalist from './minimalist.js';
import scienceFiction from './science-fiction.js';

export const VISUAL_STYLES = {
  cinematic,
  realistic,
  commercial,
  nostalgic,
  minimalist,
  science_fiction: scienceFiction,
  observational: { label: '真实纪实', visual: '以环境实际光和活动轴线取景，保留遮挡、曝光变化和用得上的环境纹理；不安排戏剧性置景。', criterion: '镜头让真实行为可读，跟随可观察变化。' },
  sitcom: { label: '生活情景喜剧', visual: '保留生活空间层次与明晰表情，室内实用光或阴天漫射光，给动作和反应留同框时间。', criterion: '画面能读出自然停顿，避免夸张嘴脸或假笑。' },
  eastern: { label: '东方美学', visual: '以门框、格栅或远近留白组织景深，用真实材质的柔和反射和节制色彩。', criterion: '留白服务主体，不擅加地域符号或改变年代。' },
  epic: { label: '史诗电影', visual: '用前景近物与远景尺度对照，稳定地平线和分层空气透视；光线变化从已有环境发生。', criterion: '空间尺度可读，不靠插入虚构景观或群众。' },
  fresh: { label: '治愈清新', visual: '选择柔和散射光、清楚自然的色彩与环境微动，给画面自然停驻的时间。', criterion: '舒缓来自观察与节奏，不默认夕阳、过曝或配乐。' },
  street: { label: '街头纪实', visual: '先确定现场行进方向与安全观察位置，在已有路人和遮挡中保持主体可辨；运镜可稳定或轻微手持。', criterion: '保留真实空间及可用环境声音，不安排额外表演。' },
  surreal: { label: '超现实艺术', visual: '以可控的倒影、色彩对置或构图联想改变观看感；真实题材中把非真实效果标作明确的表现手法。', criterion: '只有明确允许才改变物理场景，不改变原故事事实。' },
  animation_aesthetic: { label: '动画美学', visual: '清晰轮廓、稳定色块和有节拍的姿态变化，保持现有角色形状、道具和动作方向。', criterion: '画面风格一致，动态夸张不改变已锁动作和人物。' },
  wildlife: { label: '自然纪录片视觉', visual: '按真实生境组织前后层次，以稳定观察机位或有理由的跟随捕捉细小变化，利用已有自然光。', criterion: '动物行为和光线可读，不虚构野生动物与生境。' },
};
