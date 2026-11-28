# v4.4.2 发布核对

实际基线：v4.4.1。

MetaOnticVideo v4.4.2

优化
- 低于最新正式版时需先更新才能继续创作；已提交任务查询、取件与项目导出仍可使用。

验证
- 本地构建及测试通过。
- Gitee Release 成品已核对；随后将同一 4.4.2 版本发布到 npm 官方源，并核对官方与 npmmirror 的版本元数据、dsh.bundle、归档完整性及 SHA-512 一致。pnpm 在官方源和中国镜像均可按精确版本解析 4.4.2。
- 插件市场索引已从 Git 来源切换为 npm 来源并推送 Gitee master；最低版本策略 revision 2、minimum_version 4.4.2 已同步到 Gitee 与 GitHub master。
- 未运行 GitHub 双平台安装 CI，也没做 Windows/macOS 桌面实测；Windows 兼容性只有构建与打包层面的保证。
- 桌面GUI与付费调用未由发布脚本自动验证。

指南核对：最低版本策略已在使用说明书中说明：受限创作需更新，已提交任务查询与取件、项目读取与导出仍可用；无自动安装或重复提交。现有配图适用，无需调整。
