# v4.6.40 发布核对

实际基线：v4.6.39。

MetaOnticVideo v4.6.40

优化
- 单段视频直接作为完整成片展示一次，减少重复的分段和成片入口。

验证
- 本地类型检查、构建及 1044 项测试通过。
- Windows 与 macOS 使用同一份成品通过安装及升级检查。 [GitHub Actions](https://github.com/wxsimon2022/metaontic-video/actions/runs/48775330015)
- 桌面GUI与付费调用未由发布脚本自动验证。
- GitHub 正式版成品已核对，npm 官方源已接收同一份成品。SHA-256 为 `f840a30df6b55dffa0af994cc203c2c21ee637ac72e294c229f9eead39b326ed`。
- GitHub 状态查询首次失败，同标签续跑已核验通过。Gitee 镜像已调度。 [同步任务](https://github.com/wxsimon2022/metaontic-video/actions/runs/48786146330)

指南核对：已核对单段成片、仅有播放链接及多段合并的展示方式，本地 Markdown 已同步，保留原 PDF 和配图。
