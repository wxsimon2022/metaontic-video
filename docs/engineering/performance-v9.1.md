# MetaOnticVideo V9.1 性能与 Token 优化记录

## 本轮结论

本轮复用已有阶段计时、有限本地诊断日志、流式文本请求、项目修订和阶段依赖裁剪。新增真实文本模型请求用量记录与显式文本模型预算工具；没有新增模型调用、缓存服务、后端或运行时依赖。没有执行真实文本模型或付费视频生成。

## 实际测量

| 指标 | 本轮结果 | 口径 |
|---|---:|---|
| 自动化测试 | 939 通过，0 失败 | `node --test tests/*.test.mjs`；Mock/本地逻辑验证 |
| typecheck 与构建 | 通过 | `npm run build` |
| npm 包 | 4.6.2；918,910 B 压缩、2,158,961 B 解包、38 个文件 | 最终 `npm pack --dry-run --json`；不是旧版对照实验 |
| 构建产物 | `dist/index.js` 987,342 B；`dist/client.js` 910,324 B | 本轮最终构建后文件大小 |
| 上一份现存 dist/index.js | 976,276 B | 构建前工作区产物；与当前源码基线并非严格同版本，不能据此声称性能回退或改善 |
| 活跃视频任务 | 0 | 构建和本机安装前由 `check-active-video.mjs` 检查 |
| 真实模型耗时 / Token / 费用 | 未测 | 本轮没有真实模型请求；实际费用未知 |
| DSH 运行中热替换 | 未确认 | 安装脚本已验证磁盘文件与构建哈希，宿主未提供运行时激活证据 |

## 代码变更

- `src/agents/core/token-budget.ts`：集中计算输入字符保护线。只有调用方明确提供文本模型的 `context_window` / `max_input_tokens` 时才使用模型限制；输出预留采用已知 `max_output_tokens` 且不超过默认 12,000 Token。默认字符/Token 比率按 3:1 保守保护，明确标为估算，不作为实际 Token 数据。
- `src/businesses/film-production/reviews/independent-review.ts`：复用上述预算函数。现有评估输入先校验预算再请求，超限时停止，不静默截断。视频模型能力不会冒充文本模型上下文窗口。
- `src/businesses/video-generation/providers/text.ts`：流式请求记录从发起请求到首个正文片段的时间；成功后记录请求耗时、请求数、模型请求 ID、输入/输出字节数和提供方真实 Token 用量。仅供应商返回缓存 Token 时记录 `cachedTokens`；非流式请求不伪称首 Token 延迟。
- `src/shared/utils/logging.ts`：扩展固定字段白名单，只写数值、状态和供应商请求 ID，不记录提示词正文或密钥。供应商未返回 Token 用量时写 `tokenSource: unknown`。
- `src/businesses/video-generation/tools/video-script.ts`：补充快速脚本调用的请求耗时、首段响应、用量来源和请求数记录。
- `tests/{film-architecture,text-model,logging-cache}.test.mjs`：覆盖文本模型预算、供应商 Token 来源、流式首段响应、非流式未知首 Token、日志敏感字段过滤。

## 复用而未重复建设的能力

- 插件阶段耗时与请求上下文：`src/shared/utils/timing.ts`。
- 日志容量限制和敏感数据白名单：`src/shared/utils/logging.ts`。
- 创作模式路由、阶段依赖和上下文范围：`src/businesses/film-production/roles/context.composer.ts` 与 `workflows/workflow.engine.ts`。
- 局部修改与上游版本：项目 artifact revisions / stale 标记及 `REVISION` 路由。
- 文本模型流式取消：已有 `AbortSignal`、总超时和无输出超时。
- 独立审核输入摘要缓存：已有请求摘要和检查点复用。
- 视频提交防重及任务未知状态恢复：沿用现有生成执行器和项目门禁。

没有加入全局 LRU 缓存、平行 Agent 调度或 UI 性能面板：尚无测量证据显示静态配置/案例检索为瓶颈；也不能用缓存复用替代用户明确要求重新创作。没有改动真实模型重试和视频任务轮询策略。

## 可观测性边界

文本模型请求由插件直接发起，因此可以记录真实返回的 Token 与流式首正文片段时间。DSH 会话主模型的底层请求计数、Token、缓存命中和供应商延迟没有插件可访问的统一接口；当前日志不能代表全链路模型总量。文本模型价格与视频价格也没有固定可信价格来源，本轮不计算费用估算。

用户确认等待、视频模型生成时间和普通项目编辑时间没有伪装成插件执行耗时。真实模型性能优化需要在同模型、同输入和同参数下进行对照请求；本轮没有此类样本，不能声称真实创作变快或 Token 降低。

## 验证与安装

- `npm run typecheck`：通过。
- `npm run build`：通过。
- `node --test tests/*.test.mjs`：939 项通过，0 失败。
- `git diff --check`：通过。
- `npm pack --pack-destination /private/tmp`：通过；包内不包含本地说明书/PDF/配图。
- `npm run install:local -- desktop`：通过，安装到本机 DSH desktop profile；最终提示词更新后安装脚本验证版本 4.6.2、构建 ID `4cacdebede6b` 和构建文件哈希。
- 未改版本号、`releaseNotes`、标签或远端；未发布。
- 磁盘安装哈希不代表正在运行的 Harness 已热替换；当前无可用宿主信号确认运行时加载状态。按项目开发约定，只有 Harness 明确返回 `restart-required` 或确证不支持热加载时才提示重启。

## 后续验收边界

真实性能基线应使用 DSH 当前实际使用的文本模型记录至少多轮同输入结果，包括 provider usage、首 token 延迟、完整请求耗时和真实价格来源。宿主主模型指标须等 DSH 暴露受支持的遥测接口后再纳入。任何缓存、并行化或更激进的上下文压缩应先有基线并通过创作质量回归。
