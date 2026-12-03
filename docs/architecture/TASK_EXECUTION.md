# V7.0｜视频任务执行与恢复

## 当前执行链

`applyVideoBusiness` 将 `video_generate`、`video_extend` 包装为授权、复核、续做锁、实际费用和进度记录。两个入口规划后复用 [executeSegmentPlan](../../src/businesses/video-generation/workflow/segment-executor.ts)。[runTask](../../src/businesses/video-generation/providers/seedance.ts) 复用原请求、任务 ID 和真人转换状态；[guardedSubmit](../../src/businesses/video-generation/providers/submissions.ts) 写临时记录并硬链接独占认领后才提交，立即持久化已取到的上游 ID。随后保存业务断点，[waitForCompletion](../../src/businesses/video-generation/providers/transport.ts) 循环 GET，处理成功、失败、取消、超时或未知。默认轮询间隔 5 秒，默认总等待 10 分钟，连续查询错误默认预算 5 次；精确剩余预算问题见 A10。

| 事件 | 当前恢复入口与约束 |
|---|---|
| 断网或结果不明且无上游 ID | 保存防重记录；`media_submission` 核对同一连接身份和原渠道证据。不能直接重放原 POST。 |
| 已有上游 ID、查询失败/超时、本地停止 | `video_status` 或 `resume` 查询原任务；不把本地停止视为供应商取消。 |
| 明确失败 | 按错误类别处置；进入新的付费尝试前仍走原审核和费用确认。 |
| 真人限制 | 仅匹配明确分类后走 [real-person.ts](../../src/businesses/video-generation/workflow/real-person.ts)；逐图检查点、单独费用同意、转换图展示与审核、一次受控重试。 |
| 已生成待下载、待合并 | [runSegmentDelivery](../../src/businesses/video-generation/workflow/segment-run.ts) 复用结果和本地媒体；FFmpeg 与网络故障属于交付，可补取件。费用查询失败不触发重做。 |
| 下一段 | 已完成段先返回并展示，`review_segment` 绑定实际媒体之后再允许下一段费用审批。 |

## 目标执行边界与验收

逐步将重复入口决策收进现有执行模块。配置快照固定调用参数，任务记录按运行 ID、计划修订、段号和尝试维护。尝试至少保留「认领、提交未知、上游 ID 已知、已观察终态、交付结果」证据。采用本机唯一认领和可核对提交语义，不承诺跨机 exactly-once；保留恢复格式和未决认领。

故障矩阵分别注入认领完成、POST 后未取 ID、已取 ID 但断点未写、终态到达但交付未写、下载/合并中断和费用查询失败。重启后保证原任务可查，未知操作能解释，现有媒体可访问。对未知路径、新旧配置不符、重复确认、并发续做和权限失败，都用 Mock 计数断言未授权的新 POST 为 0。真机 Windows 文件占用与 macOS 路径/文件系统检查单列。
