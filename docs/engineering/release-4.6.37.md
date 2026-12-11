# v4.6.37 发布核对

实际基线：v4.6.36。

MetaOnticVideo v4.6.37

优化
- 修复工作台白屏，反馈可保存完整留言并带入优化。
- 改善专业剧本、场景与对白校验，按分段声音方案制作。
- 修复长片合并与超时续做，防止重复提交，明确续拍估价和缺失文件提示。

验证
- 本地类型检查、构建和 1037 项测试通过。
- Windows 与 macOS 使用同一份成品的安装和升级检查均通过。 [GitHub Actions](https://github.com/wxsimon2022/metaontic-video/actions/runs/48765355198)
- 桌面GUI与付费调用未由发布脚本自动验证。
- GitHub 正式附件已核对，npm 官方源已接受同一份成品。SHA-256 为 `359c711ea46c544b0d2180e10cee3a411ea2b054a08085be922a3c242b67958f`。
- Gitee 镜像已调度。 [同步任务](https://github.com/wxsimon2022/metaontic-video/actions/runs/48766017598)

指南核对：已逐项核对工作台导航与反馈、剧本动作和对白、地点引用、分段声音、续拍估价、原任务查询、媒体合并与缺失项目材料恢复。Markdown 已同步，保留本地 PDF 和配图。
