# v4.6.42 发布核对

实际基线：v4.6.41。

MetaOnticVideo v4.6.42

优化
- 按场景设计段内多镜头、动作与剪辑，区分首尾帧和普通参考图。
- 改善续拍与声音设置的传递，审核取消或剧本提交格式报错后可沿原项目继续。

验证
- 本地类型检查、构建及 1073 项测试通过。
- Windows 与 macOS 使用同一份成品通过安装及升级检查。 [GitHub Actions](https://github.com/wxsimon2022/metaontic-video/actions/runs/48918788344)
- 桌面GUI与付费调用未由发布脚本自动验证。
- GitHub 正式版成品已核对，npm 官方源已接收同一份成品。SHA-256 为 `8c0468260d1086db20012f2c2d8c817cdc0d891452a8bfee3fd576cff0899585`。
- Gitee 镜像已调度。 [同步任务](https://github.com/wxsimon2022/metaontic-video/actions/runs/48918987286)

指南核对：已核对段内多镜头、参考图角色、续拍衔接、声音设置、审核取消和剧本格式报错后的恢复；本地 Markdown 已同步，保留原 PDF 和配图。
