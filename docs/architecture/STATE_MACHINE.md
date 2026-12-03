# V7.0｜状态与允许转换

现有状态由多个载体保存。[workflow.engine.ts](../../src/businesses/film-production/workflows/workflow.engine.ts) 的 `nextTask` 检查专业状态与产物顺序；[approval.service.ts](../../src/businesses/film-production/approvals/approval.service.ts) 记录批准、修改、拒绝，拒绝进入 STOPPED；[artifact.version.ts](../../src/businesses/film-production/artifacts/artifact.version.ts) 记录任务状态与依赖失效；[result-state.ts](../../src/businesses/video-generation/workflow/result-state.ts) 推导视频阶段和交付可见性。workbench 是只读投影。

目标分轴由已有证据导出，初期比较新旧决策后再逐步启用。

| 状态轴 | 允许转换与条件 | 证据 |
|---|---|---|
| 项目生命周期 | 草稿→进行中；经用户拒绝或停止→停止并保留。停止后的再次进入先明确恢复选择。 | 持久项目、有效用户决策 |
| 流程 | 补需求→当前材料→待展示→待审批→可准备制作；拒绝→停，范围改变→回受影响阶段；独立审批仍分别等待。 | 已保存素材、实际展示、审批修订 |
| Agent 执行 | ready→running→completed/failed/结果未知；依赖版本变化前先判过期。重试有新 attempt，未知发起先核对原请求。 | 工具/模型调用结果、校验、输入修订 |
| 成果版本 | 候选→已保存→可批准；旧版本继续可追踪；上游变化只标受影响下游过期。 | artifact ID、revision、source revisions、内容摘要 |
| 用户确认 | 待展示→可审批→批准/修改/拒绝；无答复仍待决定；材料或参数变更时旧批准失效。 | 宿主人工结果、当前版本或规格指纹 |
| 上游任务 | 未提交→独占认领→已知 ID 或提交未知→处理中→上游成功/失败/取消。查询超时、本地停止等待是观察状态。 | 防重记录与原供应商响应 |
| 交付 | 无成果→远端可取→分段可预览→单段/已合并；下载或合并失败可重试交付。 | 本地文件、原 URL、真实媒体元数据 |

已提交任务查询和下载补交付走原任务，不能跳回新提交。下一次付费动作须具备当前审批、计划、排他操作证据；本地停止等待不能推断上游取消。编译成果必须核对专业源修订。没能可靠重建的旧状态标待核对，继续允许原对话访问。

回归要求覆盖冲突修订、用户修改、拒绝与中断、读后恢复、同动作重入、旧项目只读、网络超时与未知提交。所有负例断言新 POST 为 0。与 [任务执行](TASK_EXECUTION.md) 以状态码对接，不解析展示文字。
