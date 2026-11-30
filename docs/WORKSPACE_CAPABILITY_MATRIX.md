# 视频创作助手工作台 V2.0 · 能力矩阵

状态以当前分支代码为依据。「部分实现」表示至少存在一条可用入口；表中列出待补的用户路径。阶段编号见 [路线图](WORKSPACE_ROADMAP.md)。

| 能力 | 现状 | 复用与缺口 | 阶段 |
| --- | --- | --- | --- |
| 侧栏首页、会话页工作台 | 已实现 | 复用宿主槽位、会话订阅和预览组件，重做工作区的组织与状态映射 | 2–3 |
| 创意输入、新建和搜索 | 已实现 | 当前将创意带入宿主草稿，列表搜索会话标题。复用宿主发送、附件和模型选择，增加真实项目查询 | 2–3 |
| 独立项目、原会话定位 | 部分实现 | 两类业务项目已落盘；浏览器按会话投影最近成果。需要项目目录、独立项目键和权限检查 | 3 |
| 已有项目恢复、最近访问 | 部分实现 | 可回原会话读取和续做；跨会话登记、最近访问排序需做目录元数据 | 3 |
| 项目重命名、复制和归档 | 可以复用宿主能力 | 宿主已有会话级操作；项目级语义需新增。复制只包含草案和授权引用，归档必须可恢复 | 3 |
| 永久删除项目 | 尚未实现 | 待共用资产、作品、在途任务生命周期和删除预览定义后另行实施 | 后续 |
| Agent 选择与执行 | 已实现 | 视频导演和专业创作预设、宿主执行器及审批继续复用。无通用后台执行队列 | 2、8 |
| 创意、剧本、分镜与提示词 | 已实现 | film_project 能保存结构化成果、版本、源依赖和局部修改。简流程有脚本文件和分镜示意图 | 3–4 |
| 图形化编辑及历史对比 | 部分实现 | 工作台已有改稿草稿入口；局部修订和快照已存。需要定位实体、版本列表、差异及恢复动作 | 4 |
| 素材设计与参考图生成 | 已实现 | 专业素材设定和角色参考图工具分别提供文本与媒体。沿用现有审核与费用边界 | 5 |
| 上传与预览媒体 | 已实现 | 资产库接收图片和视频，复用工作区文件、宿主附件和预览。音频独立上传与分类尚待能力核对 | 5 |
| 人物、场景、商品与项目素材关联 | 需要新增开发 | 复用现有实体 ID 和媒体引用，增加可编辑的项目/镜头关联与可用状态 | 5 |
| 视频生成、续拍及恢复 | 已实现 | 复用 video_generate、video_extend、分段审核、断点与原参数校验 | 6 |
| 任务查询与结果不明核对 | 已实现 | 复用 video_status、media_submission 和执行事件。工具卡可显示真执行；跨项目任务列表尚需索引 | 6 |
| 任务重试和取消 | 部分实现 | 可恢复下载/合并、已提交任务查询与受控续做。仅在提供方有确认机制时增加上游取消；不将停止等待解释为取消 | 6 |
| 作品预览与交付 | 部分实现 | 成片和分段已经可展示，已有输出目录。跨项目作品目录、可靠下载入口、作品版本、与生成规格的绑定待完善 | 7 |
| 四种创作方式 | 部分实现 | 快速与专业 Agent 已有；直接生成需独立入口与规则，模板需要模板数据和字段确认 | 8 |
| 全局任务或作品首页摘要 | 需要新增开发 | 依赖真实任务与作品索引上线。未提供数据时不呈现占位统计 | 6–8 |
| 主题、文件与桌面验证 | 部分实现 | 已有宿主主题、通用媒体组件和路径规范。需实际执行四尺寸、双主题及 Windows/macOS 覆盖 | 2–9 |

## 代码依据

- [UI 入口](../src/businesses/video-generation/client.ts) · [工作台详情](../src/businesses/video-generation/client/project-workbench.ts) · [素材视图](../src/businesses/video-generation/client/asset-library.ts) · [素材存储接口](../src/businesses/video-generation/integrations/assets.ts)
- [专业创作工具](../src/businesses/film-production/production.service.ts) · [工作流引擎](../src/businesses/film-production/workflows/workflow.engine.ts) · [专业版本与修订](../src/businesses/film-production/artifacts/artifact.version.ts)
- [角色参考图](../src/businesses/video-generation/tools/video-prepare-image.ts) · [视频提交](../src/businesses/video-generation/tools/video-generate.ts) · [续拍](../src/businesses/video-generation/tools/video-extend.ts) · [任务查询](../src/businesses/video-generation/tools/video-status.ts) · [断点](../src/businesses/video-generation/workflow/resume.ts)
