# v4.6.47 发布核对

实际基线：v4.6.46。

MetaOnticVideo v4.6.47

优化
- 生成图片结果提供本地下载按钮，移除在线原图入口。

验证
- 发布脚本内本地构建与全量测试通过：1083/1083；类型检查及仓库检查通过。
- GitHub Actions 48964530777 成功；Windows/macOS 均以同一 `.tgz` 完成安装与升级检查。
- GitHub 正式版及附件核对通过，成品 SHA-256：`2a52746e33a1a63fa5b3f8e27a76d3c6c392f4a9962f3684a76717e4563d9958`。
- npm 官方源已接收并公开 4.6.47；公开元数据 integrity：`sha512-qqTdhjaQ3Jn3aT3ngNL5iO+FSHMG8PGp6lz6RogY0IjN/Ucn050V/KJ69ucJxaZ4klzQ3wae4NM/VmR2mXc7Mw==`。
- 市场索引提交 `28a1ed8` 已推送至 GitHub 主分支，4.6.47 来源为 npm；Gitee 镜像任务已调度，流水线 `48964791461`。
- 桌面GUI与付费调用未由发布脚本自动验证。

指南核对：已核对图片创作说明：补充本地下载按钮与本地副本不可用提示；Markdown仅本地保存，PDF和配图保留原样。
