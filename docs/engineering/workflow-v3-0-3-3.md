# V3.0.3.3 创作入口收敛记录

## 源码审查与决策

- 工作台首页 `src/businesses/video-generation/client/panel.ts` 原有自然语言输入已经能够创建 DSH 视频创作会话；下面另有六类图片模板卡片，造成先选模式、再输入想法的重复路径。本次保留会话创建逻辑，将模式卡片改成三个只填入示例文案的轻量建议。
- 流程画布空白页 `src/businesses/video-workflow/client.ts` 原有五张模式卡片直接实例化模板。本次改为统一输入想法/素材并创建一个本地工作流；使用 `planCreativeRequest` 和 `buildCreativePlan` 在本地确定性准备最小流程，模板收至折叠区。
- 继续创作列表、历史工作流、既有模板 ID、项目会话和执行引擎保留。没有新增第二套项目存储、Agent、服务或执行器。
- 明确商品视频等尚未接通 Planner 的请求不会创建虚假执行流程；系统保留文字输入供用户继续处理，并展示 Planner 的状态说明。

## 实际改动

- `src/businesses/video-generation/client/panel.ts`：主 CTA 统一为“新建创作”；六种大卡片改为三枚轻量描述建议；新建会话仍复用 DSH 宿主原入口。
- `src/businesses/video-generation/client/locale.ts`：将首页文案改为创作想法/描述示例，不向普通用户展示 Agent 模式术语。
- `src/businesses/video-workflow/client.ts`：空白工作流首页提供自然语言输入、图片/视频文件添加、单一新建 CTA、轻量建议和折叠模板；有输入时先本地规划并一次性保存工作流，未就绪时保存用户文本/素材引用供继续完善。创建或规划不执行媒体任务。
- 此文件也修复 V3.0.3.1 复查发现的问题：画布自身补充命名尺寸容器，使响应式规则应用于真实面板；小地图默认隐藏，按需打开并移至缩放工具上方。
- `tests/sidebar-panel.test.mjs`、`tests/video-workflow-ui.test.mjs`：验证单一入口、示例填充、折叠模板、Planner 流程、容器规则和小地图默认状态。

## 验证

- 变更前检查无未闭合的视频执行记录。
- `npm run build`：通过。
- `node --test tests/*.test.mjs`：992 项通过。
- `git diff --check`：通过。
- `npm pack --dry-run --json`：通过，正式包 `dsh-metaontic-video-4.6.5.tgz`，约 2.05 MB。
- DSH desktop 本地成品已安装并通过文件哈希校验，构建标识 `baa9bbdd19aa`；安装器未确认正在运行的 Harness 已加载该构建。
- 流程编排仅调用本地 Planner；测试未触发 Agent、图片/视频模型或付费任务。
- 当前无法从 Harness 桌面控制通道打开插件页面；截图只能确认宿主窗口，不能作为首页或画布实机验收。Windows 桌面实测未覆盖。

## 平台、兼容和回滚

更改限于 TypeScript/JavaScript 渲染、CSS 容器查询和现有 DSH API；没有操作系统专属路径或进程逻辑。Windows 与 macOS 共用相同实现。需宿主 Chromium/WebView 支持 CSS Container Queries。既有模板和本地工作流定义未迁移；回滚首页 JSX/样式和对应测试即可恢复旧入口，不影响项目、任务和历史产物。
