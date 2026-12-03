# V8.0｜类型差异与 Profile 扩展

当前首页模板为 drama、product、documentary、presenter、scenery、free；它们是入口标签，不等同已确认的后端 work_type。[首页模板](../../src/businesses/video-generation/client/panel.ts#L10) · [现有专业 Profiles](../../src/businesses/film-production/profiles/index.ts)

专业旧类型为 DRAMA、COMEDY、LIFESTYLE、DOCUMENTARY、COMMERCIAL、PROMOTIONAL，均含角色规则及类型成果约束。快速 `writingProfileInstructions` 读取该旧类型的编剧、分镜与交付要点。专业另支持四维策略，genre 有 comedy/drama/documentary/animation/romance/thriller，format 有 skit/short_film/micro_drama/series/interview/commercial/vlog/music_video，purpose 有 entertainment/promotion/education/sales，style_profile 有 rural_documentary/minidv/cinematic_realism/stylized_animation。tone 和自由视觉描述独立承载。 [profile.registry.ts](../../src/businesses/film-production/profiles/profile.registry.ts) · [profile.resolver.ts](../../src/businesses/film-production/profiles/profile.resolver.ts)

| 用户任务 | 已有语义与缺口 | 建议专业差异及版本化验收 |
|---|---|---|
| 剧情短剧、喜剧 | DRAMA/COMEDY 与相关 genre/format | 以关系→行动→反应→结果；喜剧核对铺垫与停顿，保留反应时间。不机械增加反转。 |
| 商品广告 | COMMERCIAL、commercial、sales | 已有卖点事实边界。增加外形/标签/材质锚点、柔侧逆光、使用动作和落版节奏。以用户资料对照每项卖点。 |
| 乡土纪录片 | DOCUMENTARY、documentary/rural_documentary | 真实可观察劳动、自然光环境声、地域证据、旁白克制。镜头与真实材料区分，采访假设与原话分别标记。 |
| 人物口播 | 首页 presenter，专业可借用 interview/EXPLANATORY | 增补口播播讲策略，逐句预算、视线与手势、收音和读音证据优先。仅依据真实能力描述口型。 |
| 风光宣传片 | PROMOTIONAL 可组合 promotion，首页 scenery | 限定地理事实；画面可用空间层次或真实航拍路径，有批准才加入人物或虚构地貌。 |
| 人物动作与舞蹈 | 角色/镜头已有动作规则，未见等价独立动作 Profile | 增加局部动作策略：支撑脚、重心转移、发力路径、动作落点与完整主体边界。节奏和连续真实体验交 A/B。 |
| 生活观察及自由创作 | LIFESTYLE；自由入口未固定 genre | 生活氛围用自然行动和变化，不强加冲突；自由创作尊重原想法。动画、爱情、惊悚仍沿真实选定维度组合。 |

目标为现有 Profile 增加可组合导演、编剧、摄影、美术、表演、声音、节奏、审核和示例 ID，只补有差异的项目。用户明确约束覆盖默认配置；与真实性规则冲突时需用户澄清事实、虚构或明确演绎。禁止从首页行为猜 work_type。方案中的口播/动作暂不注册，未来由类型与用途组合或新增 Profile 的决策由阶段三验收。
