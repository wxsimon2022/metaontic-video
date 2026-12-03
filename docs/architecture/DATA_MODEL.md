# V7.0｜数据模型与成果关系

## 当前权威记录

文档中的 `DSH_HOME` 指 [dshHome](../../src/shared/paths/index.ts) 的有效值。下面均为实际文件或宿主管理对象。

| 对象 | 位置与证据 | 版本和边界 |
|---|---|---|
| 专业项目、创意、剧本、提示词 | `DSH_HOME/metaontic-video/film-projects/<owner>/<id>/project.json`，同目录 `snapshots/`。 [production.service.ts](../../src/businesses/film-production/production.service.ts) | 新建 schema 3.1.0、聚合修订、分阶段 artifact 修订与 source_revisions。快照先写，主文件原子提交。淘汰策略保护批准和依赖版本。 |
| 任务、章节、决策 | 同一专业记录内 tasks、chapter_workbench、approvals、decisions 与 artifact；审核请求/检查点分别是 `review-requests.json`、`review-checkpoints.json`。 [artifact.version.ts](../../src/businesses/film-production/artifacts/artifact.version.ts) · [operation.repository.ts](../../src/businesses/film-production/projects/operation.repository.ts) | 任务记录与用户批准是独立事实。重复提交同稿保留现有修订；历史计划策略按存储字段兼容。 |
| 制作项目 | `DSH_HOME/metaontic-video/projects/<id>.json`，`version: 1`，含会话所有者、准备规格、分镜与 approved。 [project.repository.ts](../../src/businesses/video-generation/workflow/project.repository.ts) | 编译制作记录以稳定 ID、`filmSource` 指向源路径、修订、计划摘要及模型。工作台核对双方绑定，不依据同会话猜关联。 |
| 快速稿和分镜 | 会话工作目录中的脚本 Markdown、绑定 SVG 和展示事件，制作记录保存摘要和分镜版本。 [video-project.ts](../../src/businesses/video-generation/tools/video-project.ts) | 审批与实际脚本摘要、有效规格和来源绑定，Markdown 可源于会话正文的受控捕获。 |
| 视频提交、恢复、结果审核 | `DSH_HOME/state/metaontic-video/submissions/<submissionId>.json`、输出分段目录的 `paused-plan.json` 和 `segment-review.json`。 [submissions.ts](../../src/businesses/video-generation/providers/submissions.ts) · [resume.ts](../../src/businesses/video-generation/workflow/resume.ts) · [segment-review.ts](../../src/businesses/video-generation/workflow/segment-review.ts) | 防重 ID 与上游 taskId 不同，断点可包含原请求、角色图转换阶段和交付状态；绝对路径引用与原连接需兼容。缺失信息不能推断未提交。记录不保存 API 密钥，内联参考图或签名链接仍属私有数据。 |
| 媒体、成片与会话 | 用户工作目录下受登记的上传目录、分段/合并文件、实际视频结果 URL；原路径及会话仍由宿主或项目持有。 [storage.ts](../../src/businesses/video-generation/assets/storage.ts) · [segment-run.ts](../../src/businesses/video-generation/workflow/segment-run.ts) | 上传媒体按内容哈希寻址；生成结果来自上游和文件存在性。当前无统一跨项目作品版本目录。 |

## 目标关系

沿用已存在的项目和成果 ID。专业项目保存 `artifact(stage, revision)` 以及直接依赖修订；快速稿用增量字段表达稿件修订、正文摘要与来源，保留 Markdown 原文件。稳定运行引用连接制作计划摘要、批准事实、分段尝试与原供应商任务 ID。成片清单记录其素材、生成参数快照引用和输入剧本/提示词修订。旧视频的来源不随当前剧本变更。未证实关联标未知。

```mermaid
flowchart LR
  A["CreativeProject / 原会话引用"] --> B["创意、剧本和 Prompt 修订"]
  B --> C["逐修订批准 / 依赖图"]
  C --> D["制作计划摘要和执行引用"]
  D --> E["分段尝试 / Submission ID / Task ID"]
  E --> F["成片或原媒体引用"]
  B --> F
```

图是目标逻辑对象。用已有 JSON 增量字段或可重建索引承载，经阶段五确认后才选择具体布局。批准属于修订，执行属于已确认方案。计划失效仍保留历史材料与已提交任务。
