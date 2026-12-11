# MetaOnticVideo 独立代码质量复审

复审日期 2026-12-11。基线为 Git `9abe72c`、包版本 `4.6.36`，包含开始复审时已有的未提交修复和轮询回归测试。构建身份为 `566ac9c0df51`。本次只更新本报告，保留业务代码、测试及原审计和修复记录。

## 交付结论

**当前未满足业务交付条件。** 侧栏白屏、反馈保存及优化交接、累计视频合并阻断和常规轮询超时均已有针对性的修复证据。专业声音策略冲突仍在。另在模拟渠道的生成工具与真实断点链路上复现了一项 P1，已报告完成但缺少视频链接的上游任务，在续做时可能被重新提交。真实渠道是否扣费未验证。复审未确认 P0。

## 剩余缺陷和回归风险

### FR-07 · P1 · 上游报告成功但缺视频链接，续做再次提交

- **触发与证据**　用当前 `video_generate` 执行包装器及临时断点目录，模拟首次 POST 返回 `mock-task-1`，查询返回 `{status:"succeeded"}`，无视频地址。首次结果为 `failed/provider_bad_response`，断点中的 `pendingTask` 为 null。传原 `resume` 后，调用序列为 `POST → GET mock-task-1 → POST → GET mock-task-2`。这是纯模拟 HTTP，未调用真实服务。费用确认在完整插件入口另有守卫，本次探针用于核实执行器是否查询原任务。
- **根因**　查询成功但缺少取件地址时被归类为已明确失败。执行器据此清理已创建任务的防重记录及待查询状态。随后恢复路径按可重做的失败段执行。真实情况可能只是结果字段延迟或上游返回结构异常。
- **影响和验证要求**　用户可能在再次确认后提交第二个付费任务，原任务也可能仍可取件。应让缺少产物地址的成功回包保留原任务与查询证据，测试异常回包恢复后 POST 次数始终为一。上游明确失败并重新获授权的重做路径仍应可用。
- **状态**　已独立离线复现，待修。本项早于最近轮询修改存在。新测试只要求它不显示成功，还固定了 `failed` 状态，却没有检查后续重做路径。 [transport.ts:193](../../src/businesses/video-generation/providers/transport.ts#L193) · [seedance.ts:146](../../src/businesses/video-generation/providers/seedance.ts#L146) · [segment-run.ts:34](../../src/businesses/video-generation/workflow/segment-run.ts#L34) · [segment-executor.ts:33](../../src/businesses/video-generation/workflow/segment-executor.ts#L33) · [video-poll-deadline.test.mjs](../../tests/video-poll-deadline.test.mjs)

### AUD-02 · P1 · 专业创作的声音策略仍可能在生成时冲突

专业编译根据每段声音标记验证有效音频策略，实际预检和请求则使用制作规格的单一布尔值。无声标记加全局音频开启仍会触发 `SEEDANCE_AUDIO_CONFLICT`。差异中没有修改这条链路。之前的故障是提示词编译器离线复现，本轮复核了绑定与请求数据流，未完整提交混合声音的专业项目。恢复前应核对逐段有效策略在编译摘要、费用确认、请求体和旧断点间一致。 [workflow.engine.ts:130](../../src/businesses/film-production/workflows/workflow.engine.ts#L130) · [project.ts:43](../../src/businesses/video-generation/workflow/project.ts#L43) · [approval.ts:283](../../src/businesses/video-generation/workflow/approval.ts#L283) · [seedance.ts:47](../../src/businesses/video-generation/providers/seedance.ts#L47)

### AUD-03 · P1 的残余边界 · 未探测时续拍估价仍回退到计划时长

有实测结果的断点路径已修。交付包装器按段序号、任务 ID 和 URL 写回时长，恢复后估价读取该值。旧断点、`merge:false`、探测失败以及仅累计预览时可能仍没有可用的实测值，估价会使用该段计划时长。若上游实际返回的是累计视频，该值仍可能偏低。当前估价用例只验证实测可获得时的路径。建议分别验证实测、未知和旧断点，并明确提示当前使用的是实测值还是计划估计。线上账单未核对。 [resume.ts:82](../../src/businesses/video-generation/workflow/resume.ts#L82) · [approval.ts:143](../../src/businesses/video-generation/workflow/approval.ts#L143) · [segment-confirm.test.mjs](../../tests/segment-confirm.test.mjs)

### 其他未关闭问题

- **AUD-06**　新建项目最长 300 秒，自动分章条件是 600 秒，常规创建入口无法触发自动分章。显式分章仍可用，阈值含义需要产品确认。 [limits.ts:2](../../src/shared/constants/limits.ts#L2) · [workflow.engine.ts:29](../../src/businesses/film-production/workflows/workflow.engine.ts#L29)
- **AUD-07**　下载错误仍含完整媒体 URL，流写入未见字节上限。受影响地址必须实际包含签名等敏感参数，真实泄露及渠道行为均未验证。 [download.ts:22](../../src/businesses/video-generation/media/download.ts#L22)
- **AUD-08 / AUD-15**　反馈路由还未校验视频、任务和项目三方归属。同一组件的在途点击已经防重，跨页面或响应丢失后的重复请求仍没有稳定的服务端幂等标识。 [project-reader.ts:255](../../src/app/workbench/project-reader.ts#L255) · [project-workbench.ts:129](../../src/businesses/video-generation/client/project-workbench.ts#L129)
- **AUD-09 至 AUD-12**　开发锁文件未修改，之前的依赖公告未在本轮重新扫描。Node 开发环境声明差异和静态依赖环仍在，未见新增架构层。当前仓库仍无 Lint 命令。 [package.json](../../package.json) · [package-lock.json](../../package-lock.json) · [tsconfig.json:22](../../tsconfig.json#L22) · [segment-review.ts:6](../../src/businesses/video-generation/workflow/segment-review.ts#L6)

## 近期修复效果

| 项目 | 本轮证据与结论 |
|---|---|
| AUD-01，侧栏白屏 | Chrome 重新挂载设置与侧栏，实际点击「我的项目 → 创作首页 → 商品带货 → 创作首页 → 生成进度卡片 → 插件设置」，侧栏选中状态随点击变化，未捕获 JavaScript 异常。快照改成稳定引用，针对了 React 反复重渲染的根因。正式宿主和 Windows 未验收。 |
| AUD-04，反馈长度 | 现有集成用例通过实际注册的宿主路由，用 4000 字留言验证返回和保存契约。全文保留，派生问题描述遵守 1000 字限制。没有借缩短表单的方式回避保存问题。 |
| AUD-05 / AUD-15，反馈优化和重复点击 | 组件回归重跑通过，连续点击只提交一次，成功后优化草稿仍携带原意见，入口关联会话、项目及素材。换页过程中的真实桌面状态和跨页面幂等未验收。 |
| AUD-13，累计成片合并 | 用本地 FFmpeg 独立重放五段计划。输入长度 20/20/45/20/100 秒交付实际 100 秒，20/20/20/20/80 秒继续阻断。修复清除的是已经被累计输出排除的前段错误。该启发式依赖时长，验证不能证明真实画面、对白连续或同一时间线的内容真实性。 |
| AUD-14，异常反馈文件 | 临时持久化回归重跑通过，非数组 JSON 的读取和追加失败，原内容保留。数组内单条记录结构错误的处理未纳入该用例。 |
| AUD-16，轮询最长等待 | 重跑慢查询、轮询间隔过长、用户取消、401 和插件入口测试。正常超时保留原任务，续做 GET 原任务且 POST 仍为 1。FR-07 属于成功回包缺字段的另一分支，尚未覆盖到查询恢复。 |
| 早期剧本兼容、资产引用及跨镜头对白 | 当前全套测试中相关用例通过。动作旧格式、地点别名与句序约束都有专门断言。旧分镜若曾复用同一对白 ID，重新校验可能被拦，未用实际用户旧项目验证。 |

## 测试质量及架构判断

Git Diff 对被触及的测试显示，原合并的四种参数组合仍在，加入了中段异常、末段累计的第五组。侧栏新增空宿主快照身份断言，其他改动是新增用例、fixture 或导出。未发现删除原用例、降低通过阈值、注入假业务结果至产品或扩大架构层。FR-07 说明「没有视频时不能显示成功」的单层断言不足以验证费用和防重契约。应在执行器及公开入口同时校验请求次数、用户授权和保存的任务状态。

## 本轮实际执行

| 命令或操作 | 本轮结果 |
|---|---|
| `git status --short --untracked-files=all`、`git diff --stat`、`git diff --check`、`git log -4 --oneline` | 已核对基线及工作区改动。本轮仅更新本报告。 |
| `node scripts/check-active-video.mjs` | 未闭合视频记录 0。 |
| `npm run build`、`node scripts/verify-build.mjs` | 两套 TypeScript 检查及构建通过，身份校验 `566ac9c0df51`。 |
| `node --test tests/*.test.mjs` | 1029 项通过，0 失败，0 跳过。 |
| `npm run lint` | 退出 1，Missing script。Lint 未执行。 |
| 本地独立预览及 Chrome CDP | 使用模拟宿主数据重放主题、窄屏及导航，页面交互成功，无未处理 JavaScript 异常。 |
| esbuild 离线模拟及 FFmpeg 本地输入 | 复现 FR-07 的第二次 POST，确认两组长片合并结果。未发送任何模型请求。 |

## 未验证事项

正式 Harness 窗口与 Windows 安装、热加载、真实画布交互、真实 API Key 和付费模型、真实长片内容及渠道账单均未验收。线上更新和旧断点迁移仅有现有自动化证据。依赖公告未在本轮重新查询。业务交付至少需要关掉 FR-07 与 AUD-02，确认 AUD-03 的未知估价呈现策略，并完成真实宿主验收。
