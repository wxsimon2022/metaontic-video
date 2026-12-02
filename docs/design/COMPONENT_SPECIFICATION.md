# 工作台组件规范

| 组件 | 规范与当前用法 |
| --- | --- |
| Button / IconButton | 继承 `.mov-wb-button`。品牌动作使用 `.mov-ws-primary`，次要动作使用 `.mov-ws-secondary`，图标动作使用 `.mov-ws-icon-button`。图标同时提供可访问名称和原生 Tooltip。 |
| Input / Textarea / Select | `.mov-ws-input`、`.mov-ws-textarea` 和 `.mov-ws-select` 统一边框、圆角及字号。项目搜索使用带图标的 `.mov-ws-search`，排序和筛选使用原生 Select。 |
| Dropdown | 更多操作使用带展开状态的原生按钮和 `.mov-ws-dropdown`。支持 Tab、Escape、外部点击和失焦关闭。 |
| Dialog | 复用宿主弹窗。插件自有弹窗可使用 `.mov-ws-dialog` 表面样式，必须提供标题、关闭和焦点恢复。本阶段项目操作没有破坏性按钮。 |
| Tabs / NavigationItem | 页面导航沿用现有工作区的纵向项目及 `aria-current`。同页网格和列表使用可切换按钮组及 `aria-pressed`。 |
| SectionHeader | `.mov-ws-section-header` 保持标题和页面操作对齐，在较窄容器中换行。 |
| EmptyState / LoadingState | `.mov-ws-empty` 显示简短说明及创建、清除或重试操作，加载使用真实请求状态及 `role=status`。 |
| MediaPlaceholder | `.mov-ws-placeholder` 使用现有主题表面与线性视频图标。读取失败时仍保持相同媒体比例。 |
| StatusIndicator | `.mov-ws-status` 在圆点旁显示文字，类型和状态只根据真实保存字段显示。 |

悬停和选中使用表面或边框变化。键盘焦点沿用品牌描边，禁用入口使用原生 `disabled`。错误和空状态使用短文本说明。
