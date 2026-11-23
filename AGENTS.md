# ClashConfig 前端约定

这些约定适用于 `src/client` 的页面、组件和样式。

## 组件选型

- 按钮、输入框、下拉框和弹窗优先复用 `src/client/components/ui` 内的 shadcn/ui 组件。日志级别等应用内下拉框使用 shadcn `Select`。页头工具和引导返回按钮使用标准 `ghost` 样式。
- React Bits 用于背景和交互反馈。背景选用 Cursor Grid，静态底纹采用组件自带的网格。引导选项使用 Pixel Card，主按钮描边使用 Star Border。DNS 分段控件和高级设置开关分别沿用 Rubber Segment 和 Squish Switch。
- 通过 shadcn CLI 从对应的 registry 引入新组件，保留 CLI 生成的文件名。

## 主题与样式

- 界面颜色必须来自 Catppuccin 主题变量，适用于文字、背景、边框、焦点状态和动效。优先使用 `bg-card`、`text-foreground`、`border-border` 等 Tailwind 语义类。
- 全局主题变量集中在 `src/client/index.css`。共享悬停和高亮配色成对调整 `accent` 与 `accent-foreground`，并检查浅色和深色模式下的对比。风险提示使用主题的 `warning` 色。
- 布局、间距和排版优先用 Tailwind 工具类。组件专属样式与对应组件放在同一目录，沿用现有字体设置。

## 文件命名与目录

- 手写 React 组件文件用 PascalCase，例如 `ConfigForm.tsx`。页面入口用 `XxxPage.tsx`，例如 `HomePage.tsx` 和 `SetupGuidePage.tsx`。页面目录和独立 CSS 文件用 kebab-case，例如 `setup-guide/` 和 `setup-guide-page.css`。
- 在 `src/client/pages/` 下按页面分目录，只放页面入口、页面专用组件、样式和页面流程定义。可独立于页面使用的工具逻辑（如订阅链接解析、生成及二维码处理）放在 `src/client/lib/`。
- 跨页复用组件放在 `src/client/components/`，shadcn 基础组件放在 `src/client/components/ui/`。
- 复杂界面按职责拆成面板。只在一个组件内使用的小型子组件可以留在同一文件。

## 界面风格

- 保持界面简洁。每个区域突出主要操作，辅助操作降低视觉权重。标题、说明和标签使用简短的中文。
- 引导页采用全屏居中布局、较大的短标题和必要的操作按钮。同组选项卡对齐标题和说明。首页和引导页的网格背景限定在上半屏。
- 悬停、选中和换页使用短动效。尊重 `prefers-reduced-motion`，减少动效时仍保持清晰的选中状态和键盘焦点。
