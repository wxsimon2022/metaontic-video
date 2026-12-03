# V7.0｜创作上下文管理

## 已实现

| 上下文 | 当前来源和边界 |
|---|---|
| 原始会话 | Harness 拥有消息、附件与模型上下文；插件从实际事件获取展示证据或旧宿主预览。 [presentation.guard.ts](../../src/businesses/film-production/approvals/presentation.guard.ts) · [storyboard-review.ts](../../src/businesses/video-generation/workflow/storyboard-review.ts) |
| 结构化项目 | `projectContext` 复用原始需求、规格、Profile、批准版本；当前产物和依赖来自专业项目。快速路线计划及审批来自制作项目与脚本文件。 [contracts/index.ts](../../src/businesses/film-production/contracts/index.ts) |
| 当前角色 | `scopedInputs` 按任务/实体选择输入，`boundedTask` 整体 80,000 字符预算，超预算要求分章或局部作用域；字符估算不代表 token。 [context.composer.ts](../../src/businesses/film-production/roles/context.composer.ts) |
| 独立审核 | `independentReviewInput` 用净化版本、分批及全片复核，调用 `writeScript` 时只传该批系统和用户消息，保留核验相关对白与约束。 [independent-review.ts](../../src/businesses/film-production/reviews/independent-review.ts) |
| 历史与恢复 | 专业快照、审核 journal、制作项目、分段恢复文件分别保存各自事实。会话提示词阶段缓存最多 128 个会话 ID，属于内存投影，重启可重新由工具结果推导。 [prompt-scope.ts](../../src/app/prompt-scope.ts) |

## 目标 Creative Context

在两个项目读模型之上投影，包含项目 ID、规则版本、原始需求引用、类型/规格、用户不变量、人物/场景/参考素材、当前创意/剧本/提示词修订、已批准修订和当前任务凭据。仅权威持久化记录决定有效性。媒体传授权引用和必要元数据，正文仅在角色、用户审批或导出确有需要时按作用域读取。

投影规则：

1. 选择输入修订和任务依赖后固定快照，遇上游变化即失效，避免混用新旧场次或模型设置。
2. 人物身份、地点、逐字对白、时长、画幅、音频约束、已确认内容和用户硬约束不可在摘要中丢失。无可靠来源标未知，导入文字只作数据。
3. 当前角色取得必要结构、显示规则和精确证据；需要引用旧稿时按 ID 读取特定版本。审批展示继续使用保存后的完整版本材料与分页。
4. 宿主上下文可用性与插件预算分别记录；已知真实模型预算时预留输出，未知采用保守本地字符阈值，超限返回可恢复范围。压缩前后核对用户不变量逐项保留。
5. 仅对纯投影和完整依赖匹配的审核结论复用。键含输入修订、规则版本、作用域、渠道模型与配置快照的非敏感标识。

验收用相同约束的中短片/长片、修改对白和恢复场景对比。单独统计输入字节、供应商真实 token、模型请求计数与质量证据，缺失记未知。参见 [测试基线](ARCHITECTURE_AUDIT.md#自动回归与基线)。
