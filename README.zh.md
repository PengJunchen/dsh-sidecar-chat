# DeepSeek Harness 侧边对话

[English](README.md) · 简体中文

在主会话右侧新建一条空会话。记录和模型独立，需要时从主会话引用内容，也可以把侧边结论带回去。

## 安装

适配 **DeepSeek Harness 0.2.2-rc.5** 和 **0.2.3-alpha.3**。桌面应用自带运行时。单独使用 CLI 时，请按所用 Harness 版本的要求准备 Node.js，并在 PATH 中安装 pnpm。若同一配置已启用官方可选实验插件 `@deepseek-ai/dsh-client-ui-sidechat`，请先移除它。两个插件都注册了 `/side`。

```sh
dsh plugin --profile web add https://github.com/PengJunchen/dsh-sidecar-chat/releases/download/v0.3.0/dsh-sidecar-chat-0.3.0.tgz
dsh web
```

桌面可从原生插件管理器安装下载的压缩包，也可使用桌面应用自带的 CLI，把安装命令的 `--profile web` 改为 `--profile desktop`。已在官方 macOS 桌面 `0.2.2-rc.5` 验证插件加载及右栏入口，两版 Web 均完成集成测试。

## 使用

- 点标题旁的 **侧边对话**，或输入 `/side`。
- 在右边输入框下方打开模型菜单，为当前侧边会话选模型。
- 输入 `/side <问题>`，问题会成为右侧草稿，可以先核对内容和模型，再手动发送。
- 在已完成的回答中选中文字，右键选择 **在侧边对话中提问**，摘录会进入右侧草稿。
- 「引用主会话」将最近完成的一轮摘录到右侧草稿。「带回主会话草稿」把侧边最新答复附到主会话草稿。已有草稿保留，确认后使用对应会话的发送按钮。
- 如需读其他会话，在右侧输入 `@`，选中具体会话并发送。每次选择只引入所选会话。
- 每次打开会创建独立会话。关闭右栏标签只关闭视图，原生会话仍保留。刷新会恢复已打开的标签。

## 实现

命令和按钮通过公开的 Harness Client 接口注册。插件通过原生 Session API 新建空会话，侧栏只保存两个会话 ID。按需引用时，只提取可见文本。引用和回传先进入可编辑草稿，点击发送后才进入模型请求。托管侧边会话不向模型提供会话搜索、命令执行等工作区工具。主会话的工具权限照常生效。显式的 `@` 引用由 Harness 校验权限。旧会话记录仍保存，旧标签会提示开启新的侧边对话。

构建和验证见 [English README](README.md#develop)，原始代码来源见 [NOTICE.md](NOTICE.md)。
