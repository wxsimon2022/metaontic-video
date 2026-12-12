# v4.6.44 发布核对

实际基线：v4.6.43。

MetaOnticVideo v4.6.44

优化
- 错误提示补充失败阶段、具体字段或分镜行数，便于定位原因。
- 最低支持版本提升至4.6.44，旧版需升级后继续创作。

验证
- 本地类型检查、构建及 1076 项测试通过。
- Windows 与 macOS 使用同一份成品通过安装及升级检查。 [GitHub Actions](https://github.com/wxsimon2022/metaontic-video/actions/runs/48928556470)
- 桌面GUI与付费调用未由发布脚本自动验证。
- GitHub 正式版成品已核对，npm 官方源已接收并公开版本元数据，updatePolicy 为 revision 10、minimum_version 4.6.44。成品 SHA-256：`5e47616da41037c62d3e57862e5a86e23efc91ae03a261a978344e9a36c9f55e`。
- 插件市场索引已推送并回读确认 4.6.44、来源 npm。 [索引提交](https://github.com/wxsimon2022/metaontic-video/commit/bf93c25a3dbe96f986569c01f4d2a2e89556ac0c)
- Gitee 镜像任务已成功。 [同步任务](https://github.com/wxsimon2022/metaontic-video/actions/runs/48928778673)
- 中国 npm 镜像已同步至 4.6.44；`latest` 的 updatePolicy 为 revision 10、minimum_version 4.6.44。官方源与镜像包的 `dsh.bundle` 及成品完整性核对通过。 [同步校验](../../scripts/sync-npm-mirror.mjs)

指南核对：已核对更新入口与最低版本限制说明，明确升级后才可继续新创作；旧任务查询、取件及项目导出仍可使用。本地 Markdown 无需写入版本号，保留原 PDF 与配图。
