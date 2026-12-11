# MetaOnticVideo 缺陷修复记录

基线为 Git `9abe72c`，包版本 `4.6.36`。范围为已确认的 P1，以及顺手消除的同一反馈表单重复点击。当前没有已确认的 P0。本批保留原测试，新增 6 个回归用例，并加强既有侧栏测试的快照身份断言。

## 修复记录

| 编号 | 根因与实际改动 | 回归证据 | 状态和剩余风险 |
|---|---|---|---|
| AUD-01 | 工作区空回退和预览会话每次返回新对象。将两者换成稳定快照。 [panel.ts](../../src/businesses/video-generation/client/panel.ts) · [host.mjs](../../preview/host.mjs) | 快照断言与 Chrome 实际操作通过。侧栏打开后，可继续切换生成进度和设置，未捕获 JavaScript 异常。 | 本地预览至回归层已验证。正式 Harness、Windows 窗口仍未验收。 |
| AUD-03 | 实测媒体时长只在交付结果，未进入断点。只在序号、任务 ID 和媒体 URL 对应时写回现有可选时长，复用已保存的测量值。 [resume.ts](../../src/businesses/video-generation/workflow/resume.ts) · [video-generate.ts](../../src/businesses/video-generation/tools/video-generate.ts) · [video-extend.ts](../../src/businesses/video-generation/tools/video-extend.ts) | 用临时断点模拟 15 秒计划、30 秒实测，经过交付包装器写回，再由实际费用入口读到 30 秒。 | 已修复有探测结果的恢复。旧断点、仅链接和探测失败仍按原有计划时长估算。未核对真实账单。 |
| AUD-04 | 路由将完整留言同时当成单项问题描述。保留留言全文，只限制派生描述的长度。 [project-reader.ts](../../src/app/workbench/project-reader.ts) | 模拟宿主注册实际路由，提交并保存 4000 字，返回全文及 1000 字描述。 | 已修复，真实桌面表单未验收。 |
| AUD-05 / AUD-15 | 优化按钮引用已清空的表单，且保存时可重复点击。保存成功后绑定本次会话、项目、素材及原意见。请求在途锁定当前提交。 [project-workbench.ts](../../src/businesses/video-generation/client/project-workbench.ts) | 组件测试连续两次提交，只有一次请求。保存清空输入框后，优化草稿仍携带原留言。 | 同组件路径已修复。服务端跨页面幂等留待后续。 |
| AUD-13 / FR-06 | 成功累计段替换合并列表时未清除已经被替代段的错误，同时缺工具的提示可能被截断。清除已被累计结果覆盖的错误，并保留缺 FFmpeg 指引的原分支。 [merge.ts](../../src/businesses/video-generation/media/merge.ts) | 自动用例和真实 FFmpeg 本地媒体确认 20/20/45/20/100 交付 100 秒，末段只返 80 秒仍阻断。 | 合并回归已修复。真实上游返回模式以及无工具和 Windows 环境尚未实测。 |
| AUD-14 | 非数组 JSON 被当作空库，下一次保存覆盖源文件。现仅对不存在的文件初始化。 [feedback.ts](../../src/businesses/feedback/feedback.ts) | 临时文件回归确认读取及追加拒绝，原始内容完整保留。 | 已修复。未对用户现场文件执行迁移或修改。 |

## 待确认的 P1 方案

**AUD-02 声音策略契约。** 混合有声及无声时，专业编译使用按段策略，实际生成仍按审批规格的单一全局布尔值。推荐将逐段有效音频策略纳入专业制作计划的绑定校验，让制作审核、费用提示、首次请求与续做都从同一计划读取。旧断点查询及交付继续沿用原请求。新增付费提交前，旧计划如有策略冲突应重新编译并审核。该方案改变已审核制作规格的语义，本批未修改。待确认后用全有声、全无声、有声与无声混合、原任务恢复和旧断点回归验证。

## 实际执行

- `node scripts/check-active-video.mjs` 返回未闭合记录 0。
- `npm run build` 中包含 `npm run typecheck`。首次全量检查发现宿主 React 注入的未定型调用不能传泛型参数，修正为显式状态类型后重跑通过。`node scripts/verify-build.mjs` 通过。
- `node --test tests/{sidebar-panel,preview-boot,workbench-project-reader,evaluation-engine,segment-confirm,segment-concurrency}.test.mjs` 最终 48/48 通过。首轮快照测试对一个旧模拟快照也施加了引用检查，调整断言目标到本次修改的无服务回退，业务断言保持。
- `node --test tests/*.test.mjs` 最终 1023 通过，0 失败，0 跳过。覆盖既有集成用例和本批新增回归。
- `npm run lint` 退出 1，缺少脚本，Lint 未执行。
- `git diff --check` 通过。新增报告另执行 `git diff --no-index --check` 检查。
- 独立 Chrome 预览与本地 FFmpeg 媒体验收通过上述场景。模型调用和真实渠道费用均未触发。未安装到实际宿主或发布。

## 复审后追加修复

| 编号 | 根因与改动 | 验证和剩余范围 |
|---|---|---|
| FR-07 | 渠道成功回包缺视频地址原先归类为明确失败，进而解开防重状态。生成轮询与状态查询改为取件未确认。兼容读取带原任务 ID 的旧失败断点，恢复原任务指针；缺 ID 时提示先核对。 [transport.ts](../../src/businesses/video-generation/providers/transport.ts) · [video-status.ts](../../src/businesses/video-generation/tools/video-status.ts) · [resume.ts](../../src/businesses/video-generation/workflow/resume.ts) | 构建后的登记工具、费用预检、模拟渠道和原断点共同验证新旧两种记录。均只 POST 一次，续做 GET 原任务。真实渠道未调用。 |
| AUD-02 | 未把已核对提示词中的分段声音标记用于实际开关。现保持已绑定的标记为来源，预检提示和逐段请求都按该标记解析。普通未标记提示词沿用已有配置，冲突或外部声音标记继续由原校验处理。未新增公开参数或变更摘要格式。 [seedance-prompt.ts](../../src/businesses/video-generation/providers/seedance-prompt.ts) · [approval.ts](../../src/businesses/video-generation/workflow/approval.ts) · [video-generate.ts](../../src/businesses/video-generation/tools/video-generate.ts) | 已审核计划与反向全局默认值进行两组测试，确认费用提示和模拟 POST 一致。混合计划经断点验证先无声、后有声。未验证真实音轨。 |
| AUD-03 | 缺少实测视频时长时，估价仍依赖上一段计划。保留计划估算以兼容旧断点，并在制作确认明确参考时长未实测及累计输入可能更贵。已实测时沿用实际秒数。本地使用说明同步。 [approval.ts](../../src/businesses/video-generation/workflow/approval.ts) | 已测 15 秒计划与 30 秒实测的估价口径切换，以及中文、英文续拍费用提示。未核对真实账单。 |

执行 `node scripts/check-active-video.mjs`、`npm run build`、`node scripts/verify-build.mjs`、`node --test tests/*.test.mjs`、`git diff --check`。最终 1034 项通过，0 失败，0 跳过。首次全套检查发现测试宿主的依赖注入缺口，以及取消旧估价回退会破坏现有调用。修复后保留旧计划估算口径并增加标识。Lint 命令缺失。此次未热替换正式 Harness、未发布、未发起付费请求。

## 服务端上报回查

只读拉取控制台最近七天两页共 265 条记录。4.6.36 的相关上报包括 `video_project` 入参错误 9 条、通用内部错误 5 条，`film_project` 文件缺失 1 条，`video_estimate` 独立镜头计划无效 1 条。错误摘要未提供前两类的原始入参或堆栈，未把通用错误逐条归因。渠道鉴权、模型配置和取消类上报未当作同一源码缺陷修复。

- 专业项目和制作项目找不到时返回各自明确的状态码和原会话恢复提示。专业只读查询不再为不存在的项目创建空目录。审核脚本文件缺失、专业编译源文件缺失有独立提示。脚本初次审核使用同一份文件字节计算摘要和读取正文。相关方法位于 [production.service.ts](../../src/businesses/film-production/production.service.ts)、[production.binding.ts](../../src/businesses/film-production/production.binding.ts)、[project.repository.ts](../../src/businesses/video-generation/workflow/project.repository.ts) 和 [video-project.ts](../../src/businesses/video-generation/tools/video-project.ts)。
- 独立镜头估价参数不符时按具体错误指出第几镜或合计时长与目标的差异，仍保持相同的生成限制和用户确认要求。 [planning.ts](../../src/businesses/video-generation/workflow/planning.ts)
- 新增三个宿主工具入口回归，覆盖四类文件缺失及独立镜头估价，均断言不提交模型请求。全套首轮发现四个用例依赖先检查 projectId 再验证会话，已按原顺序修复。最终 `npm run build`、产物校验和 `node --test tests/*.test.mjs` 通过，1037 项测试通过。Lint 未配置，Git 差异检查通过。未改服务端历史数据、未部署、未发版，正式宿主尚未加载本批修复。
