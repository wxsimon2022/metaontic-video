# MetaOnticVideo 代码审计报告

审计日期为 2026-12-11。基线为 Git `6635ab1`、包版本 `4.6.36`，包含审计开始前工作树中对白连续性校验及其测试的两处未提交改动。审计期间，上述两处改动进入 Git `9abe72c`。提交范围与审计开始时的差异一致。审计仅新增本报告。

## 结论

原始审计记录 12 项发现。补充复审新增 4 项，合计 **P1 7 项、P2 8 项、P3 1 项**。在已验证范围内未确认 P0。优先处理侧栏渲染崩溃、专业创作声音配置、续拍计费口径、工作台反馈保存和优化内容丢失。浏览器白屏在独立预览实测复现，正式 Harness 影响仍需单独验证。开发依赖公告已确认，正式插件运行时是否受影响尚无证据。

严重度按实际影响评估。原始审计执行记录保留。复审和修复后的证据另见文末及[缺陷修复记录](BUG_FIX_LOG.md)。

## P1

### AUD-01　侧栏外部存储快照不稳定，预览切换后白屏

- **模块和位置**　客户端工作台。 [panel.ts:284](../../src/businesses/video-generation/client/panel.ts#L284) · [host.mjs:42](../../preview/host.mjs#L42)
- **问题与触发**　Chrome 打开独立预览，点击「左侧栏面板」后页面正文变空，捕获 `Maximum update depth exceeded`，栈经过 React 的 `updateStoreInstance`。后续按钮不可用。
- **根因与影响**　工作区服务缺失时，`getSnapshot` 每次调用都新建空对象。预览的当前会话模拟器也每次新建快照。React 按引用比较快照，连续读取同一状态会持续重渲染。预览已确认受影响，缺少工作区服务的正式宿主走同一回退，具体宿主版本待实测。
- **建议与验证**　复用固定空快照，让模拟器在状态变化时才替换快照。用带和不带工作区服务的两种宿主装配挂载面板，检查切换、卸载、重新进入以及控制台异常。
- **状态和依据**　浏览器实测与源码确认，高置信，待修。
- **修复阶段更新**　已修复并通过独立 Chrome 预览复测，未验收正式 Harness。

### AUD-02　专业编译与实际生成使用不同的音频策略

- **模块和位置**　专业编译、制作规格、费用确认和 Seedance 请求。 [workflow.engine.ts:130](../../src/businesses/film-production/workflows/workflow.engine.ts#L130) · [project.ts:43](../../src/businesses/video-generation/workflow/project.ts#L43) · [approval.ts:283](../../src/businesses/video-generation/workflow/approval.ts#L283) · [seedance.ts:47](../../src/businesses/video-generation/providers/seedance.ts#L47) · [seedance.ts:89](../../src/businesses/video-generation/providers/seedance.ts#L89)
- **问题与触发**　已编译的无声段遇到启用音频的有效制作规格时，生成预检拒绝 `SEEDANCE_AUDIO_CONFLICT`。本次直接调用实际提示词编译器，同一带无声标记的 15 秒提示词在音频关闭时通过，音频开启时报该错误。
- **根因与影响**　编译根据每段声音标记选择布尔值，返回的制作规格只绑定提示词与分段，音频在后续被解析为全局默认值。全无声项目可在第一段失败，混合声音策略可在后续段才失败。无实际付费复现。
- **建议与验证**　把逐段音频策略随计划绑定进审核摘要、预检和执行。若暂时只支持全片统一开关，在制作审核前明确指出冲突。用无声、有声、混合与断点恢复四类固定计划验证用户确认、快照和模拟请求体一致。
- **状态和依据**　实际编译器离线复现，编译至请求的数据流静态确认，高置信，待修。
- **修复阶段更新**　已离线复现，无代码变更。逐段音频绑定涉及制作审核契约，等待方案确认。

### AUD-03　累计视频作为续拍输入时，确认页可能按新增时长估价

- **模块和位置**　视频恢复及计费。 [approval.ts:143](../../src/businesses/video-generation/workflow/approval.ts#L143) · [resume.ts:170](../../src/businesses/video-generation/workflow/resume.ts#L170) · [segment-executor.ts:76](../../src/businesses/video-generation/workflow/segment-executor.ts#L76) · [merge.ts:330](../../src/businesses/video-generation/media/merge.ts#L330)
- **问题与触发**　若上一段上游链接指向累计视频，例如第二段计划新增 15 秒但实际返回 30 秒，第三段仍使用该链接作为输入，费用确认却可读取计划中的 15 秒。仅在渠道返回累计视频或媒体实测时长与计划不符时产生差异。
- **根因与影响**　交付过程可探测 `durationSeconds`，恢复记录只序列化 `seconds`，重读后估价退回计划时长。可能低估后续续拍费用，实际渠道账单未测。
- **建议与验证**　原子记录与输入 URL 对应的媒体实测时长和来源。未知时在费用确认中明确区分估算时长和真实输入时长。模拟累计输出，验证重启后的下一段估价和请求引用一致，同时覆盖老断点和 `merge:false`。
- **状态和依据**　保存、重读、估价及参考链接路径静态确认，高置信。渠道触发频率未知，待修。
- **修复阶段更新**　已修复有实测媒体时长的断点路径并通过恢复估价回归。旧断点和未探测媒体仍使用计划值，真实账单未验收。

### AUD-04　工作台允许输入 4000 字，但超过 1000 字时保存失败

- **模块和位置**　反馈表单、工作台路由、反馈模型。 [project-workbench.ts:142](../../src/businesses/video-generation/client/project-workbench.ts#L142) · [project-reader.ts:255](../../src/app/workbench/project-reader.ts#L255) · [project-reader.ts:268](../../src/app/workbench/project-reader.ts#L268) · [feedback.ts:22](../../src/businesses/feedback/feedback.ts#L22)
- **问题与触发**　输入 1001–4000 个中文字符后，表单与路由允许提交，路由将全文同时作为单条问题描述，模型抛 `FEEDBACK_TEXT_TOO_LONG`，路由返回通用 500。
- **根因与影响**　留言与单项问题描述的限制不同，映射时复用全文，用户收不到边界提示。实际 `createFeedback` 离线验证 1000 通过，1001 和 4000 失败。
- **建议与验证**　保留完整用户留言，问题描述使用单独字段或统一受约束的规则。错误返回可操作的输入提示。验证 1000、1001、4000、4001 边界以及中文和表情输入。
- **状态和依据**　业务函数复现及接口静态确认，高置信，待修。
- **修复阶段更新**　已修复并通过实际路由及临时文件持久化回归，4000 字正文完整保留。

### AUD-05　反馈保存成功后再点优化，默认带入选项值而丢掉留言

- **模块和位置**　项目工作台反馈表单。 [project-workbench.ts:125](../../src/businesses/video-generation/client/project-workbench.ts#L125) · [project-workbench.ts:145](../../src/businesses/video-generation/client/project-workbench.ts#L145)
- **问题与触发**　填写具体意见，例如「第二段对白被截断」，保存成功后立即使用优化按钮。成功分支已把编辑框清空，优化动作随后从空编辑框读取，转而使用当前满意度枚举。
- **根因与影响**　后续动作绑定的是可编辑表单状态，而不是成功响应对应的反馈快照。用户意见已持久化，但本次优化指令未携带原留言，题材、素材或选项切换也可能错配。
- **建议与验证**　按已保存反馈 ID 读取快照或显式保留成功提交的数据。验证保存、编辑框清空、切换素材、重复点击和切换项目时，后续动作始终对应原反馈。
- **状态和依据**　事件处理和渲染表达式静态确认，高置信。需在真实工作台验收，待修。
- **修复阶段更新**　已修复并通过组件交互回归。正式 Harness 工作台未验收。

## P2

### AUD-06　普通可创建项目无法触发自动分章规则

- **模块和位置**　专业创作工作流。 [limits.ts:2](../../src/shared/constants/limits.ts#L2) · [production.service.ts:106](../../src/businesses/film-production/production.service.ts#L106) · [production.service.ts:262](../../src/businesses/film-production/production.service.ts#L262) · [workflow.engine.ts:29](../../src/businesses/film-production/workflows/workflow.engine.ts#L29)
- **问题与触发**　新项目最大 300 秒，自动要求 `chapter_plan` 和强制 `chapter_submit` 却从 600 秒生效。通过正常创建入口无法达到阈值。
- **根因与影响**　创建上限和自动分章阈值各自定义。现有显式分章或历史已分章项目仍有路径，受影响的是普通长片自动引导。未把审阅负载或超时归咎于此项。
- **建议与验证**　明确产品支持范围，集中定义阈值，或按已批准章节预算和上下文量驱动分章。按边界验证新项目、旧项目以及已分章项目的 `next` 和提交契约。
- **状态和依据**　确定性的常量与条件比对，高置信，待产品确认和修复。

### AUD-07　视频下载失败会透出完整上游 URL，下载流缺少大小上限

- **模块和位置**　视频交付与错误边界。 [download.ts:22](../../src/businesses/video-generation/media/download.ts#L22) · [download.ts:33](../../src/businesses/video-generation/media/download.ts#L33) · [download.ts:41](../../src/businesses/video-generation/media/download.ts#L41) · [merge.ts:311](../../src/businesses/video-generation/media/merge.ts#L311)
- **问题与触发**　下载遇 HTTP 错误、空响应或网络错误时，错误消息包含原始 URL，并被拼入交付错误。若该地址带签名查询参数，可能进入工具结果和宿主会话。正常响应流有超时但未见字节限制。
- **根因与影响**　交付错误直接透传原始媒体地址，流管道只负责读写与临时文件清理。影响限于带敏感参数的地址或异常大的响应。结构化插件日志有专门的脱敏路径，未发现其中已存在实际密钥泄露。
- **建议与验证**　统一安全错误输出，隐藏查询凭据，按可配置限额做流式计数且超限清理临时文件。用模拟 HTTP adapter 验证签名占位符不出现在用户结果中，并验证正常、超限、取消、失败清理。
- **状态和依据**　数据流静态确认，高置信。真实会话持久化范围和渠道签名形式待宿主核实，未访问第三方媒体。

### AUD-08　反馈路由未核对素材和任务确属所选项目

- **模块和位置**　工作台宿主路由。 [project-reader.ts:255](../../src/app/workbench/project-reader.ts#L255) · [project-reader.ts:258](../../src/app/workbench/project-reader.ts#L258) · [project-reader.ts:268](../../src/app/workbench/project-reader.ts#L268)
- **问题与触发**　在已存在制作项目的正常反馈调用中，遗留页面状态若传错视频或任务 ID，服务端仅检查本地媒体文件或 HTTP 地址的形式，并落盘关联值。未见任务和素材属于项目的后端集合校验。
- **根因与影响**　读取项目只用于检查存在，缺少项目、制作任务、成果三方绑定检查。可能污染本地反馈与后续评估。宿主认证及跨用户影响未验证。
- **建议与验证**　在保存前依据项目的已知任务及交付事实校验两项 ID。离线测试同项目真实配对、两个合法项目的错误配对及无法确认归属的历史条目。
- **状态和依据**　接口源码确认，高置信。实际错误关联未在用户状态落盘，待修。

### AUD-09　开发锁文件含 5 个被官方审计标记的包

- **模块和位置**　构建与内部 Hyperframes。 [package.json:119](../../package.json#L119) · [package-lock.json:1740](../../package-lock.json#L1740) · [generation.service.ts:90](../../src/businesses/video-generation/generation.service.ts#L90)
- **问题与触发**　对当前锁文件执行 npm 官方审计，报告 high 2 个和 moderate 3 个。high 为 `undici 7.25.0` 与 `ws 8.22.1`，moderate 为 `@hono/node-server 2.1.5`、`hono 4.13.14` 与 `hyperframes 0.8.223`。运行相关开发或内部组件并使用公告所涉及能力时才可能受影响。
- **根因与影响**　固定开发依赖和传递依赖仍在告警范围。锁文件将这 5 项标记为 dev，正式包依赖声明为空，默认不注册内部工具。未确认正式插件宿主可以到达公告涉及路径。
- **建议与验证**　先核对兼容修订，在独立开发环境升级和重跑官方审计，验证 Hyperframes 内部操作与两平台构建。避免直接强制升级整个依赖树。
- **状态和依据**　官方审计与锁文件确认，高置信。产品可达性未验证。 [Undici 公告](https://github.com/advisories/GHSA-vmh5-mc38-953g)

### AUD-10　根包 Node 版本声明未覆盖开发依赖要求

- **模块和位置**　开发环境与内部渲染。 [package.json:87](../../package.json#L87) · [package-lock.json:1740](../../package-lock.json#L1740) · [hyperframes.ts:82](../../src/businesses/video-generation/internal/hyperframes.ts#L82) · [publish.yml:40](../../.github/workflows/publish.yml#L40)
- **问题与触发**　根包声明 Node >=20。完整安装开发依赖时，锁定的 Hyperframes 要求 Node >=22，内部渲染入口进一步要求 Node >=22.12。当前 Node 20 已有的依赖树可以构建公开包，启用内部工具会被运行时拒绝。
- **根因与影响**　公开插件运行门槛与开发、渲染工具链门槛混在一份环境说明中。使用 Node 20 做严格引擎检查的开发者可能遇到依赖引擎冲突。此次没有重装依赖验证具体安装器行为。
- **建议与验证**　分别声明公共运行最低版本和开发工具链版本。在临时 Node 20/22 环境分别验证正式包安装和开发环境安装、构建及内部渲染检查。
- **状态和依据**　清单和运行守卫静态确认，高置信，实际安装结果待验证。

### AUD-11　默认类型检查覆盖不足，仓库没有可运行的 Lint 入口

- **模块和位置**　工程质量门禁。 [tsconfig.json:22](../../tsconfig.json#L22) · [tsconfig.contracts.json:3](../../tsconfig.contracts.json#L3) · [package.json:124](../../package.json#L124) · [dialogue-scheduler.ts:10](../../src/agents/audio/dialogue-scheduler.ts#L10)
- **问题与触发**　默认全局关闭 strict，严格配置只指定三个入口及其传递依赖。额外执行全量 `tsc --strict` 输出 410 条诊断，包含可能为 undefined 的字段访问与隐式 any。执行 `npm run lint` 返回缺少脚本。
- **根因与影响**　全仓类型和风格门禁缺失，非严格模式隐藏了部分契约差异。410 条是编译器诊断数量，不能直接视作 410 个运行缺陷。
- **建议与验证**　为宿主入参、状态恢复和 UI 异步入口分区启用严格校验，逐批清理诊断。提供可复现的 Lint 和 CI 命令，确认新提交可以捕获具体回归。
- **状态和依据**　命令实测，高置信，待修。

## P3

### AUD-12　项目审批与分段审核形成运行时静态依赖环

- **模块和位置**　视频审核。 [project.ts:2](../../src/businesses/video-generation/workflow/project.ts#L2) · [segment-review.ts:6](../../src/businesses/video-generation/workflow/segment-review.ts#L6)
- **问题与触发**　加载项目审批时依赖分段审核，后者又通过审批模块导入会话、持久化和锁函数。当前构建可加载，未复现初始化异常。
- **根因与影响**　存储及运行锁入口被上层业务模块重新导出，调用方经上层回流。增加顶层初始化、变更打包策略时存在时序维护风险。
- **建议与验证**　改用原定义模块消除回流边，保持现有审批操作契约。运行静态导入检测、宿主工具注册、分段审核与续做测试。
- **状态和依据**　对 326 个 TS/TSX 文件、784 条同仓静态边进行强连通分量扫描，发现该组件成环，高置信。动态导入和宿主运行时依赖图不在此次扫描内。

## 执行记录

| 命令或检查 | 结果 |
|---|---|
| `git rev-parse --short HEAD`、`git status --short`、`npm ls --depth=0` | 基线 `6635ab1`，Node v20.20.2 / npm 10.8.2。已有两处未提交改动。依赖列表可读，两个 extraneous 包为 `@emnapi/runtime` 和 `@img/sharp-wasm32`。未执行干净安装。 |
| `node scripts/check-active-video.mjs` | 未闭合执行记录 0。 |
| `npm run typecheck` | 通过仓库两套 TypeScript 配置。 |
| `npm run lint` | 退出 1，Missing script。 |
| `./node_modules/.bin/tsc -p tsconfig.json --strict --pretty false` | 退出 2，410 条诊断。 |
| `node --test tests/*.test.mjs` | 1017 通过，0 失败，0 跳过。 |
| `npm run build`、`node scripts/verify-build.mjs` | 通过，成品身份 `5b7f71aa173b`。 |
| `npm run check:repo`、`git diff --check` | 仓库忽略项检查和已有工作树差异检查通过。 |
| `npm pack --dry-run --json` | 通过，42 个条目，压缩尺寸约 1.30 MB。清单未见本地说明书、配图目录、环境文件或 node_modules。 |
| `npm audit --json --registry=https://registry.npmjs.org --cache=/tmp/mov-audit-npm --fetch-retries=0` | 沙箱内 DNS 失败，经授权重跑取得官方结果，2 high / 3 moderate。 |
| `node --check`、Python `ast.parse`、`bash -n` | 32 个脚本 MJS、2 个 Python 工具及 1 个 shell 脚本通过语法检查。 |
| TypeScript AST/强连通分量扫描 | 326 文件、784 条边、1 个多文件成环组件。 |
| esbuild 临时离线探针 | 确认声音冲突和反馈 1000/1001/4000 字边界。无外部生成请求。 |
| `npm run preview`、经授权的本地预览与 Chrome CDP | 初次沙箱绑定失败，后续首页与 JS 均 HTTP 200。Chrome 确认设置页挂载、深浅色切换、窄宽切换和语言按钮响应。点击侧栏造成白屏，崩溃后未能在同一会话独立验收生成进度卡片。 |

## 已检查范围与证据边界

| 模块或范围 | 实际覆盖 | 尚未检查或未验证 |
|---|---|---|
| 根工程、主机及客户端入口、配置和打包 | 从 `src/index.ts`、`src/client.ts` 核对装配与配置职责，检查锁文件、打包、产物身份、静态依赖、空值和重复实现风险。 | 未做逐行人工通读、覆盖率插桩、冷缓存全新安装或宿主动态依赖图。 |
| 专业创作、角色与技能 | 抽查项目生命周期、分章、场次和对白引用、终审、审批绑定、生成规格及向制作项目的桥接。相关现有测试执行。 | 未逐一验证全部题材和提示词，未运行真实文本终审，也未验证全部 15–300 秒规格的真实生成。 |
| 视频供应商、图片和下载 | 抽查模型选择、审批层与请求构造、计费、分段断点、原任务查询、合并与结果状态。结构化日志脱敏已读。 | 真实渠道、付费生成、签名资源、真实账单、长片质量以及两平台成片合并未实测。 |
| UI、工作台、素材与导入 | 设置预览和侧栏点击实测。抽查 React 状态订阅、表单、工作台反馈提交、Canvas 任务轮询和恢复、上传与素材读取相关调用。 | 正式 Harness 窗口及 Windows UI、真实插件设置写入、素材上传下载、拖拽撤销、模型权限、画布全部动作未逐项交互验收。 |
| 平台设置、迁移、在线更新、遥测和通知 | 核对注册入口、部分错误分支和更新来源判断，现有配置、更新、迁移和遥测测试执行。 | 未修改实际设置或安装来源，未升级插件，未发送真实遥测，未验证通知投递、Windows 文件占用或宿主热加载。 |
| 评估、反馈与内部渲染 | 反馈模型离线验证，评估相关测试执行。核对内部注册开关及 Hyperframes 依赖边界。 | 未运行内部 HTML/Chromium 渲染、完整创作评估或端到端线上反馈。 |
| 发布、镜像、文档与其他资源 | 查看 GitHub 配置和脚本目录，执行脚本语法检查、相关单测和包清单检查。 | 未执行 npm 发布、Gitee 同步、历史标签清理、实际双平台 CI、推广页、价格资料、使用说明插图或 PDF 内容审阅。 |
| 安全与隐私 | 对请求、凭据传递、日志白名单、错误回显、工作台归属、路径及包清单做防御性检查。只检查 Git 跟踪清单，未读取本地环境文件内容。 | 未审计宿主实现、生产服务、生产凭据、第三方数据或真实历史密钥泄漏。 |

测试覆盖核对基于用例与入口，能确认当前已有恢复、审批、提示词、阶段校验、安装及更新契约测试。未看到覆盖 AUD-01 的浏览器侧栏切换断言，也未实测 AUD-02 至 AUD-05 涉及的完整桌面交互。测试通过与上述边界缺失可以同时成立。

审计完成后保留本报告作为修复计划依据。现有业务源码和测试文件保持审计前状态。

## 补充审计发现

### AUD-13　累计末段可用，早期错误仍阻塞合并

- **严重度、模块和位置**　P1，视频交付。 [merge.ts:337](../../src/businesses/video-generation/media/merge.ts#L337)
- **问题、复现及根因**　五段各计划 20 秒，FFmpeg 本地输入实测 20/20/45/20/100 秒，原逻辑识别末段为累计文件，但未清理已经排除的第 3 段错误，合并暂停。
- **影响及方案**　混合增量和累计结果可能重复进入交付失败。确认累计段接管合并输入时，同步清除被替代段的阻断，异常末段继续阻断。
- **验证、状态及依据**　实际 FFmpeg 对照复测，修复后该输入交付 100 秒，80 秒异常末段仍阻断。模拟回归通过，高置信。真实渠道的累计模式比例未知。

### AUD-14　结构异常的反馈文件被当成空库并覆盖

- **严重度、模块和位置**　P1，反馈持久化。 [feedback.ts:20](../../src/businesses/feedback/feedback.ts#L20)
- **问题、复现及根因**　临时反馈文件包含有效 JSON 对象及已有记录，旧读取函数把根值非数组当成空列表，追加后重写原文件。不存在和存在但格式不符共用空列表语义。
- **影响及方案**　非数组存量文件在下一次保存时可能失去原文。仅文件不存在允许按空库初始化，结构异常应拒绝写入并保留原件。
- **验证、状态及依据**　离线读写复现并修复。回归确认读取及追加均返回明确错误，原文件逐字节保留，高置信。

### AUD-15　反馈重复点击可能产生重复记录

- **严重度、模块和位置**　P2，工作台反馈。 [project-workbench.ts:131](../../src/businesses/video-generation/client/project-workbench.ts#L131) · [feedback.ts:22](../../src/businesses/feedback/feedback.ts#L22)
- **问题、复现及根因**　旧按钮在请求中可再次提交，服务为每次提交分配独立 ID。用临时存储连续保存相同内容，生成两条记录。
- **影响及方案**　重复意见污染本地数据。客户端锁住同一次未完成的提交。跨页面或首次响应丢失后的服务端幂等需要单独确定请求标识。
- **验证、状态及依据**　同一组件的重复点击已通过回归验证。跨页面重复请求及服务端幂等仍未处理，高置信。

### AUD-16　轮询超过已配置的最长等待时间

- **严重度、模块和位置**　P2，视频任务轮询。 [transport.ts:141](../../src/businesses/video-generation/providers/transport.ts#L141) · [transport.ts:209](../../src/businesses/video-generation/providers/transport.ts#L209)
- **问题、复现及根因**　将最长等待设为 1000ms、轮询间隔设为 3000ms，模拟接口始终回 running，实测约 3011ms 才返回 timeout，查询两次。截止时间仅在查询后比较，休眠及单次请求沿用各自的完整时限。
- **影响及方案**　用户可能等待超过设置时间。每轮在发起查询前判断剩余时间，并让查询和休眠受剩余预算约束。保留原任务 ID 和主动取消语义。
- **验证、状态及依据**　真实轮询函数和模拟接口实测，高置信，留待 P2 阶段。建议用虚拟时钟验证慢请求、长间隔和主动取消。

复审基线为 `9abe72c`，重新执行了构建及类型检查、构建身份校验、1017 项当时已有测试、全量严格模式、Lint 命令、Chrome 预览、npm 官方审计、脚本语法、静态依赖扫描和包清单。全量严格检查仍有 410 条诊断，Lint 仍缺少入口，依赖扫描仍报告 2 high / 3 moderate。修复后的新用例及结果见 [缺陷修复记录](BUG_FIX_LOG.md)。

## 复审后状态更新

- **FR-07** 已修复。成功回包缺视频链接时保留原任务，自动回归覆盖现有和旧版失败断点的只查询恢复。
- **AUD-02** 已修复。制作确认与生成请求沿用原已审核的分段声音标记，无架构或公开接口变更。
- **AUD-03** 有实测时按实测估价，其余明确标注参考视频时长未经实测，并提示累计输入可能产生更高费用。真实账单尚未核验。

本批完整构建及 1034 项测试通过。详见 [缺陷修复记录](BUG_FIX_LOG.md)。
