# DeepSeek Harness 侧边对话

[English](README.md) · 简体中文

在主会话右侧继续追问。分支从最近完成的回合继承上下文，后续记录单独保存，右侧可以使用 Harness 原生模型菜单独立选模型。

## 安装

适配 **DeepSeek Harness 0.2.3-alpha.3**。运行此版本需要 Node.js 24.22.3 或 26.13.1 及以上版本，并在 PATH 中安装 pnpm。若同一配置已启用官方可选实验插件 `@deepseek-ai/dsh-client-ui-sidechat`，请先移除它。两个插件都注册了 `/side`。

```sh
dsh plugin --profile web add https://github.com/PengJunchen/dsh-sidecar-chat/releases/download/v0.1.0/dsh-sidecar-chat-0.1.0.tgz
dsh web
```

桌面使用对应版本，把插件添加到 `desktop` 配置后重启。已验证的运行环境是官方 npm Web 版，具体验证范围见[发布记录](https://github.com/PengJunchen/dsh-sidecar-chat/releases/tag/v0.1.0)。

## 使用

- 主会话完成一轮后，点标题旁的 **侧边对话**，或输入 `/side`。
- 在右边输入框下方打开模型菜单，为当前侧边会话选模型。
- 输入 `/side <问题>`，问题会成为右侧草稿，可以先核对内容和模型，再手动发送。
- 在已完成的回答中选中文字，右键选择 **在侧边对话中提问**，摘录会进入右侧草稿。
- 每次打开会创建独立分支。关闭右栏标签只关闭视图，原生会话仍保留。刷新会恢复已打开的标签。

## 实现

命令和按钮通过公开的 Harness Client 接口注册。分支使用原生 Session fork，右栏使用原生会话视图、模型目录和权限选择器。正在执行的主会话回合继续留在主会话。分支实际发送请求时，所选供应方可能收到继承的前文。工具和权限遵循当前 Harness 配置。

构建和验证见 [English README](README.md#develop)，原始代码来源见 [NOTICE.md](NOTICE.md)。
