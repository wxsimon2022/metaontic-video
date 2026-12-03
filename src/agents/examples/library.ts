import type { CreativeExample } from './schema.js';

const stamp = '2026-12-03';
type Seed = [string, string, string, string, string, string, string];
// Original authored teaching fragments. They demonstrate method and are never copied as story content.
const seeds: Seed[] = [
  ['short-drama','The repaired umbrella','夫妻生活','现实生活','线性叙事','妻子把漏雨的伞放在门边；丈夫先看伞，再看她湿透的袖口，停一下才说“我先把地擦了”。','让关心通过先处理眼前小事表达；保留克制对白和动作因果。'],
  ['short-drama','The late bus','朋友重逢','真实纪实','情绪递进','站台上一个人把空位留给迟到的朋友；公交驶过又停下，两人没有拥抱，只交换一个疲惫的笑。','以等待和微小反应承载关系，不用旁白解释友情。'],
  ['short-drama','The borrowed recipe','家庭生活','怀旧胶片','观察式叙事','女儿按旧纸条做菜，发现缺一味调料；父亲默默把小碟推到她手边，纸条被油渍压住一角。','道具承担记忆线索，避免凭空补写家庭往事。'],
  ['short-drama','The empty chair','情感短剧','院线电影','单镜头事件','饭桌对面空椅一直留在画面边缘；主人收第二副碗筷，动作停住，再把碗放回柜里。','单一动作完成情绪转折，结尾留白，不补悲情台词。'],
  ['short-drama','The wrong parcel','职场喜剧','生活情景喜剧','冲突递进','前台把两个相似包裹交换；同事检查标签后互看一眼，先同时伸手又同时缩回。','误会来自可见物件与动作，不靠夸张摔倒。'],
  ['comedy','The squeaky stool','生活搞笑','生活情景喜剧','喜剧停顿','老人甲刚说凳子质量差，老人乙换座后凳子又响；两人一齐低头看各自的凳脚，再若无其事接着聊天。','声音反复但只推进一次笑点；留半拍反应。'],
  ['comedy','The silent group photo','朋友聚会','真实纪实','反应喜剧','合影倒数时手机切到静音，三人保持笑容多等一秒，最边上的人悄悄放下手，快门才响。','用节奏错位和微动作制造幽默，不加额外角色。'],
  ['comedy','The careful sneeze','家庭生活','极简主义','单镜头事件','有人想打喷嚏，努力忍住；桌对面的人递来纸巾，喷嚏最终变成一声小小吸气。','只设计一个身体动作链，近景保持表演克制。'],
  ['comedy','The overprepared picnic','朋友交流','生活情景喜剧','对比式叙事','一人从包里依次拿出三把不同尺寸的勺子，朋友看着自己的空手，慢慢把餐巾折整齐。','道具揭示性格差异，控制拿取动作数量。'],
  ['product-ad','The pear cut','农产品展示','高端商业广告','产品展示','整颗梨保持自然斑点；刀落下后切面水润但不夸张，镜头停在果肉纹理和籽的位置。','只展示可见的新鲜外观，不编造甜度、产地认证或营养效果。'],
  ['product-ad','The ceramic mug','日用品','极简主义','视觉蒙太奇','窗边陶杯保持同一釉色与把手方向；蒸汽掠过杯口，手将杯子转动少许后停在标记面。','以一个可见使用动作展示材质；不改变产品外形。'],
  ['product-ad','The pump bottle','护肤品','高端商业广告','产品展示','泵头在干净台面上方按下一次，乳液落在手背；标签始终朝向镜头，光线沿瓶肩滑过。','包装与标签连续；不写未提供的功效或成分。'],
  ['product-ad','The folded jacket','服装','真实纪实','问题与解决方案','手指沿衣料纹理掠过，人物穿上后自然转身坐下；画面保留衣摆垂坠和袖口活动。','用实际穿着表现版型，不声称不存在的面料性能。'],
  ['commercial','The quiet headphone','数码产品','高端商业广告','产品展示','耳机放入盒中，合盖的磁吸动作作为节拍落点；微距切到接口与外壳边缘，整体轮廓不变。','两种镜头足够；避免旋转产品造成结构漂移。'],
  ['commercial','The desk lamp','家居品牌','院线电影','对比式叙事','同一张桌面从窗光转为台灯暖光，读者翻过一页；灯具位置与书本方向保持一致。','用真实照明变化呈现使用场景，不承诺护眼。'],
  ['commercial','The reusable bottle','生活方式广告','真实纪实','问题与解决方案','通勤者把水瓶放进包侧袋，到工位取出饮水；瓶身标识和颜色跨动作一致。','生活动作承担卖点表达，不虚构容量与保温时长。'],
  ['documentary','The irrigation gate','乡土纪录片','真实纪实','观察式纪录','农人俯身查看渠水，拨开一片贴在闸口的叶子，水线恢复；保留水流和衣袖摩擦声。','只讲画面能证实的劳动过程，不编写人物经历。'],
  ['documentary','The mender at work','人物纪录片','街头纪实','第一人称叙事','修鞋匠量鞋底、穿针、拉线，镜头在手部和顾客等待的脚步间观察；不要求面对镜头表演。','旁白补充背景而不复述手上动作；事实需有来源。'],
  ['documentary','The windbreak','治沙记录','自然纪录片','情绪递进','风吹动幼苗防护网，工作人员压回翘起的边角；远景交代地形，近景记录手与网的接触。','尊重真实地貌与天气，不合成不存在的绿洲。'],
  ['talking-head','One useful point','知识分享','极简主义','问题与解决方案','讲述人看镜头说明一个做法，手势只在关键词处出现；句后留短停顿供观众理解。','口语短句、稳定中近景；数据和结论须由用户提供或核验。'],
  ['talking-head','A local name','地方介绍','真实纪实','人物访谈','讲述人先说地名原文，再按已确认读音自然重复一次；镜头保持正面，背景只有真实地点线索。','专名读音需用户或可靠词典确认，不靠猜拼音。'],
  ['talking-head','The product in hand','商品口播','商业广告','产品展示','讲述人手持包装时让标签朝向镜头，说完一个卖点后停下展示，不边转身边快速报参数。','完整保留用户锁定词句；未知参数不补写。'],
  ['landscape','The reservoir at dawn','风光宣传片','自然纪录片','视觉蒙太奇','高位远景先交代水面与岸线，横移到近处芦苇，最后停在水纹反光；不加入地标建筑。','航拍路径简单，地理细节以参考素材为准。'],
  ['landscape','After the rain','城市街景','怀旧胶片','观察式纪录','雨停后行人绕开浅水，店铺灯映在地面；固定机位等一辆车经过，让倒影自然破开。','环境变化来自现场动作，不用虚构天气切换。'],
  ['image-to-video','Portrait turns to window','参考人物','院线电影','单镜头事件','沿用参考人物面容、发型和衣着；人物只缓慢转眼看向窗外，窗帘轻动，摄影机不重新定义人物。','将参考图视作身份和构图锚点，只描述获准的运动。'],
  ['image-to-video','Still product, moving light','参考商品','高端商业广告','单镜头事件','商品外观、标签和摆位不变；一束柔光缓慢扫过表面，背景保持静止。','图生视频描述变化量，不重写已经确定的商品外观。'],
  ['dance','Two-step balance','参考人物舞蹈','真实纪实','单镜头事件','全身构图保持稳定，人物完成左右两次重心转移，手臂顺势展开后站稳；服装和人物比例不变。','动作按先后拆开，避免同时要求快转、跳跃和环绕拍摄。'],
  ['dance','Hands and rhythm','手部动作','动画美学','视觉蒙太奇','双手随节拍先合再分，镜头从中景缓慢移到手部近景，动作完成后停一拍。','镜头只做一次位移，手指结构可见且不遮挡主体。'],
  ['animation','Paper boat journey','动画短片','超现实艺术','线性叙事','纸船沿桌面水迹漂向窗边，途中被书本挡住后从另一侧露出；纸张折痕始终一致。','超现实变化遵守单一视觉规则，避免随机变形。'],
  ['multi-segment','The orchard through a day','长视频纪录','自然纪录片','情绪递进','三章依次观察清晨检查、午间修枝、傍晚收工具；同一人物衣着与果园方位连续，旁白只连接时间变化。','章节各有新行动，继承前段状态，不重复铺陈。'],
];

export const positiveExamples: CreativeExample[] = seeds.map(([genre,title,description,style,narrative,finalPrompt,analysis], index) => ({
  id: `core-${genre}-${String(index + 1).padStart(2,'0')}`, version: 1, title, description,
  exampleType: ['short-drama','comedy','documentary'].includes(genre) ? 'complete' : genre === 'talking-head' ? 'script' : 'model-prompt',
  genre, style, narrative, cinematography: index % 2 ? '稳定构图；动作先后清晰' : '以主体动作决定镜头，不添加无目的运镜',
  mood: index % 3 ? '克制、自然' : '由具体反应呈现', tags: [genre, style, narrative, index % 2 ? 'continuity' : 'locked-intent'],
  applicableModes: genre === 'image-to-video' ? ['image-to-video'] : genre === 'multi-segment' ? ['multi-segment'] : ['text-to-video'],
  applicableModels: ['*'], duration: index === 28 ? 5 : index === 29 ? 180 : genre === 'short-drama' || genre === 'comedy' || genre === 'product-ad' ? 15 : 10,
  aspectRatio: '9:16', originalUserInput: description, lockedConstraints: ['只保留用户指定主体与事实'],
  creativeBrief: description, script: finalPrompt, storyboard: `关键动作顺序：${finalPrompt}`, performanceDesign: '少量可见动作支持情绪；保留自然停顿。',
  soundDesign: genre === 'documentary' ? '保留与画面对应的环境声，旁白不复述画面。' : '仅保留与主体动作相关的对白或声音，不强制配乐。',
  finalPrompt, professionalAnalysis: analysis, qualityHighlights: ['具体可观察', '尊重硬约束', '避免无关细节'],
  knownRisks: ['文本示例未经真实模型或视频生成验证'], applicability: ['director','creative','screenwriter','storyboard','prompt-engineer','reviewer','dialogue','sound','quick'],
  validationStatus: 'REVIEWED', source: 'original-authored', reviewEvidence: '本轮逐条按用户意图、动作可执行性、事实边界和类型适配进行人工规则审阅；未做模型或视频验证。',
  enabled: true, createdAt: stamp, updatedAt: stamp,
}));
