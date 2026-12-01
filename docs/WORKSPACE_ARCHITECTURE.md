# 视频创作助手工作台 V2.0 · 架构

## 当前入口与运行机制

[客户端入口](../src/businesses/video-generation/client.ts) 注册宿主 main，并只在当前视频创作会话注册 conversation.view 素材库槽位；普通会话不显示资产库，项目工作台只在左侧栏进入，不在对话顶部重复注册标签。 [侧栏页面](../src/businesses/video-generation/client/panel.ts) 从宿主会话目录取得列表，仅订阅选中的会话。 [详情组件](../src/businesses/video-generation/client/project-workbench.ts) 当前从已加载的工具结果和受控展示元数据投影到界面。 [工作台会话资格](../src/businesses/video-generation/client/workbench-sessions.ts) 存在浏览器本地。列表现在实际列出会话；分页缺失、工具输出预算限制或旧记录缺元数据，都可能让实际已有成果的项目看起来为空。

[视频业务](../src/businesses/video-generation/generation.service.ts) 注册生成、续拍、审核、查询、恢复及费用保护。 [专业创作服务](../src/businesses/film-production/production.service.ts) 通过 film_project 接收结构化动作，落盘后返回版本和 nextTask。 [视频导演预设](../src/agents/presets/video-director.ts) 与 [专业创作预设](../src/agents/presets/creative-video-designer.ts) 提供对应指引。阶段角色可以复用；当前交互式执行链不等同于通用后台队列。

## 权威数据

| 领域 | 来源与约束 |
| --- | --- |
| 专业项目 | DSH_HOME 下的 metaontic-video/film-projects/<会话摘要>/<专业项目 UUID>/project.json 持有修订、产物、审批、决策与创作任务 |
| 制作项目 | DSH_HOME 下的 metaontic-video/projects/<制作项目 UUID>.json 持有会话归属、角色选择、剧本及分镜摘要和批准参数。编译后的专业项目通过 filmSource 绑定来源版本、编译摘要和模型 |
| 视频任务 | paused-plan.json、分段结果、pendingTask、独占的提交记录、真实执行事件和原提供方查询 |
| 素材 | 工作区媒体文件、附件引用、生成结果本地文件和提供方 URL。文件或 URL 的可用性要分别核对 |
| 历史与作品 | 专业项目 snapshots、批准与依赖保留、现有生成与交付文件。成片跨任务版本关系仍需正式持久化 |

会话、专业项目 UUID 与制作项目 UUID 分属不同身份。一个会话内可能有多个项目。专业项目与制作项目仅按真实编译关系匹配。跨会话目录须遵守工作区与项目权限，写操作默认返回原授权会话。不能将列表可见性当成制作授权。 [制作保护](../src/businesses/video-generation/workflow/project.ts) · [项目仓库](../src/businesses/film-production/projects/project.repository.ts) · [编译关联](../src/businesses/film-production/workflows/compile.handler.ts)

## 建议读取模型

读取模型是可重建的展示投影。元数据索引只管理定位、排序、访问记录与可逆归档。后续按查询需要扩充，现有工具请求和存储契约继续承担业务写入。

| 投影 | 主要字段 | 现有映射 |
| --- | --- | --- |
| ProjectSummary | 类型化 projectKey、原项目 ID、sessionId、授权工作区、标题、时间、版本、下一步 | 专业项目、制作项目、宿主会话 |
| StageSummary | 阶段、当前修订、依赖修订、已批准修订、状态、受影响实体 ID | artifacts、approvals、last_change、stale_entity_ids |
| CreativeBrief | 标题、主题、故事线、规格、硬软约束和修订 | creative、project_spec |
| Script | 章节、场次、人物、动作、对白、可读文稿 | ScriptData、screenplay 及实体 ID |
| Character / Scene | 稳定 ID、场次、地点、状态、道具关系 | assets.data 与 script.data |
| Storyboard / VideoPrompt | 镜头 ID、时间、画面、对白引用、提示词、生成方式和修订 | shots.data.shots、prompts.data.prompts，按 shot_id 关联 |
| MediaAsset | 类型、来源、授权预览引用、项目关系、可用状态 | 工作区媒体 ID、附件、生成结果 |
| GenerationTask | taskId 或 submissionId、检查点引用、段号、状态、观察时间、失败代码 | 提交记录、视频段及实际状态查询 |
| VideoArtifact | 来源项目、真实执行引用、交付类型、修订、本地或远端引用、已确认参数 | 现有已交付结果；作品版本关系后续新增 |

[数据契约](../src/businesses/film-production/contracts/types.ts) · [产物清单](../src/businesses/film-production/artifacts/artifact.repository.ts) · [局部修订与失效](../src/businesses/film-production/artifacts/artifact.version.ts)

## Agent 与工作台的交互

1. UI 按权限读取摘要。打开阶段时加载当前版本必要字段，长材料分页获取。
2. 用户发出修改、制作或续做意图。请求只带已确认项目、阶段、实体 ID 与所见修订。保留宿主发送、附件和审批流程。
3. Agent 执行原工具。工具校验归属、依赖、修订及审批，再原子落盘。界面收到变更提示后重新读取权威状态。普通聊天文本、模型自述及动画均不作为状态事实。
4. 修改走现有 revise / submit 与批准门槛。遇修订冲突保留草稿并显示当前版本。状态来源不完整则显示待核对。
5. 继续任务先读原检查点。已提交任务只查原任务 ID；无 ID 的未知提交进入核对；已生成待交付只重试下载或合并；需要生成下一段时仍经过对应审核与费用确认。

## 风险控制

- 旧记录缺少可靠关联时提供原会话入口，不推断不存在的项目。显式接入既有项目要求确认所有者与实存记录，索引可重建、接入可撤销。
- 并发写入复用版本校验与项目锁。索引写入失败不能撤销创作成果。按原渠道及任务证据恢复，未知提交不自动重发。
- 保留状态待核对、查询失败、明确失败、停止本地等待、上游确认取消和交付失败的区别。
- 目录、日志和客户端投影不包含 API 密钥、完整原始响应或任意文件路径。签名预览 URL 仅在权限校验后按需提供。
- 大项目不能把全量历史、媒体或长剧本塞进一次查询。采用分页，资产按权限延迟加载。
- 各宿主版本能力按运行时探测。Windows/macOS 均须验证文件名、路径、文件占用、缩放与桌面主题。

[产品](WORKSPACE_PRODUCT_DESIGN.md) · [路线与验收](WORKSPACE_ROADMAP.md)
