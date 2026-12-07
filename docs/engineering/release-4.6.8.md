# v4.6.8 发布核对

实际基线：v4.6.7。

MetaOnticVideo v4.6.8

优化
- 专业项目独立审核扩大输出预算、延长等待时间，并补齐可确定的审核范围与问题责任人。

验证
- 本地构建及测试通过。
- GitHub Actions [47790115281](https://github.com/wxsimon2022/metaontic-video/actions/runs/47790115281) 通过；Windows/macOS 使用同一 `.tgz` 完成安装及上一版升级检查。
- Gitee、GitHub、npm 官方源与中国镜像均核对为同一成品，SHA-256：`345ecb6c105aa81c8efad2ce77e39dc2ae00a3ae933792e618d7d2c993888c0f`。三个发布通道状态均为 verified；npm 提交后经同版本续跑核验，没有重复上传。
- Gitee 附件配额触发清理：删除 Gitee 的 v4.4.6、v4.4.5、v4.4.4 发行版及对应标签；保留最近 8 个正式版。GitHub 发行版与标签、本地标签未因配额清理而更改。
- 桌面GUI与付费调用未由发布脚本自动验证。

指南核对：核对专业项目独立审核的输出预算、单次等待上限及无响应停止时间；说明书 Markdown 与 PDF 已同步，并复核配置步骤、审核请求状态查询、失败恢复和计费说明。
