# V7.0｜模型与能力适配

| 类型 | 已实现 |
|---|---|
| 宿主会话模型 | Harness 按已选会话模式执行，插件注入规则和工具。和插件文本、图像、视频模型配置分离。 |
| 插件文本 | [text.ts](../../src/businesses/video-generation/providers/text.ts) `writeScript` 使用 OpenAI 兼容 chat completions，支持 SSE、输出结束与用量读取，供快速脚本与独立审核。 |
| 图片 | [seedream.ts](../../src/businesses/video-generation/providers/seedream.ts) 走异步提交、查询与取件；受确认、独立/共用 API 密钥和原任务恢复保护。 |
| 视频 | [seedance.ts](../../src/businesses/video-generation/providers/seedance.ts) 负责请求构造、续拍/参考素材、发送与真人受限处理；[transport.ts](../../src/businesses/video-generation/providers/transport.ts) 归一化渠道查询和传输。 |
| 通用多模态理解 | 已有宿主附件和阅读工具交互。当前源码未见一套对外统一的插件多模态理解适配器，V7.0 暂无扩展承诺。 |

[connection.ts](../../src/businesses/video-generation/providers/connection.ts) 管模式、有效地址、路径、模型、各类认证和调用快照。[capabilities.ts](../../src/businesses/video-generation/providers/capabilities.ts) 区分适配器已知、本地未知与实际渠道观察；Seedance 2.0/2.5 的本地时长区间分别 4–15 秒、4–30 秒。能力表和实际接入可用性需分别解释。专业编译当前约束 16:9 / 9:16 及 480p / 720p，不能依通用能力扩大现有产品承诺。观察只证明相应任务证据。

## 目标契约

以现有能力模块为主，在一处返回模型/渠道组合、版本、来源、适用参数及验证范围。时长、清晰度、画幅、首尾帧、参考视频与音频按约束校验，结果映射保留原任务状态线索。UI、规划、估价和适配器各用同一证据的必要投影；现有配置键和授权方式不变。

传输错误按请求阶段及「确定未创建 / 结果未知 / ID 已知」分类，保留真实 HTTP、固定错误码和渠道 request ID。能力未证实的取消、供应商幂等键、回调、重放、其他供应商素材标识保持未知。模型策略返回条件与限制，创作流程及审核由编排层决策。

验收以各接入的模拟 Authorization、请求体、状态映射和旧配置为准。实际渠道功能、计费及输出质量仅依据后续已授权验证。
