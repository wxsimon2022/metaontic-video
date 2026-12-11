# v4.6.38 发布核对

实际基线：v4.6.37。

MetaOnticVideo v4.6.38

优化
- 丰富分镜的画面变化，按场景设计运动镜头的帧率、快门与曝光。
- 修复脚本识别和审核报错，角色图选择超时后可在原项目继续。

验证
- 本地类型检查、构建及 1044 项测试通过。
- Windows 与 macOS 使用同一份成品的安装及升级检查均通过。 [GitHub Actions](https://github.com/wxsimon2022/metaontic-video/actions/runs/48772706183)
- 桌面GUI与付费调用未由发布脚本自动验证。
- GitHub 正式版成品已核对，npm 官方源已接收同一份成品。SHA-256 为 `715afa56992c0a4dc63623886d4eaf4b8b9144eff4d99298047b4628c1a840f8`。
- Gitee 镜像已调度。 [同步任务](https://github.com/wxsimon2022/metaontic-video/actions/runs/48773051357)

指南核对：已核对分镜画面推进、运动摄影设计、审核取消后恢复以及角色图选择超时；本地 Markdown 已同步，保留原 PDF 和配图。
