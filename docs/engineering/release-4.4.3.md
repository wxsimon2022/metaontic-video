# v4.4.3 发布核对

实际基线：v4.4.2。

MetaOnticVideo v4.4.3

新增
- 新增视频创作工作台，集中查看项目、剧本、分镜与视频进度。

优化
- 左侧视频创作助手入口默认关闭；创意输入支持回车开始；创意与剧本支持 Markdown；提交记录异常时保留并阻止重复提交。

验证
- 本地构建及测试通过。
- Gitee Release 附件已核对；npm 官方源与中国镜像均已验证 4.4.3 的 `dsh.bundle` 和成品完整性，同一成品 SHA-256 为 `95ea3a3d17d646cb2f9689330e65faad28f0da345db84b5c8a094c004694ddb9`。
- 插件市场索引已切换 4.4.3 为 npm 来源并推送 Gitee master。
- GitHub v4.4.3 已公开，`metaontic-video-4.4.3.tgz` 与固定别名 `metaontic-video.tgz` 均与 Gitee 原件 SHA-256 一致。
- GitHub Actions `publish`（run 46536742003）的 Windows/macOS 成品安装及旧版迁移检查通过。
- 桌面GUI与付费调用未由发布脚本自动验证。

指南核对：逐项核对左侧入口默认关闭、创作首页与最近项目、项目工作台的阶段查看、回车开始创作及创意和剧本的 Markdown 阅读；已删除旧引导页描述，说明书正文、配图与 PDF 已同步。
