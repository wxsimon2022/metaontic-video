# v4.6.43 发布核对

实际基线：v4.6.42。

MetaOnticVideo v4.6.43

优化
- 改善专业分镜的服装引用和口播声音校验，报错时指出具体镜头并提示如何修正。

验证
- 本地类型检查、构建及 1074 项测试通过。
- Windows 与 macOS 使用同一份成品通过安装及升级检查。 [GitHub Actions](https://github.com/wxsimon2022/metaontic-video/actions/runs/48919802385)
- 桌面GUI与付费调用未由发布脚本自动验证。
- GitHub 正式版成品已核对，npm 官方源已接收同一份成品。SHA-256 为 `e508cbc7b46bbde8a267476bce44b40c38c8a1b82882b3c570302fb7b3066bb9`。
- 插件市场索引已更新，回读 GitHub 主分支确认 dsh-metaontic-video 的首个版本为 4.6.43，来源为 npm。 [索引提交](https://github.com/wxsimon2022/metaontic-video/commit/8506df6fca02f45f0f500dab5115f4bf08d811cb)
- Gitee 镜像已调度。 [同步任务](https://github.com/wxsimon2022/metaontic-video/actions/runs/48919987377)

指南核对：已核对专业分镜的出镜服装与旁白归属、不加配乐和仅环境声的区分；本地 Markdown 已同步，保留原 PDF 和配图。
