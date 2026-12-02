# DeepSeek Harness 侧边对话

[English](README.md) · 简体中文

在主会话右侧继续追问。分支从最近完成的回合继承上下文，后续记录单独保存，右侧可以使用 Harness 原生模型菜单独立选模型。

## 安装

适配 **DeepSeek Harness 0.2.2-rc.5** 和 **0.2.3-alpha.3**。桌面应用自带运行时。单独使用 CLI 时，请按所用 Harness 版本的要求准备 Node.js，并在 PATH 中安装 pnpm。若同一配置已启用官方可选实验插件 `@deepseek-ai/dsh-client-ui-sidechat`，请先移除它。两个插件都注册了 `/side`。

```sh
dsh plugin --profile web add https://github.com/PengJunchen/dsh-sidecar-chat/releases/download/v0.1.1/dsh-sidecar-chat-0.1.1.tgz
dsh web
```

桌面可从原生插件管理器安装下载的压缩包，也可使用桌面应用自带的 CLI，把安装命令的 `--profile web` 改为 `--profile desktop`。已在官方 macOS 桌面 `0.2.2-rc.5` 验证插件加载及右栏入口，两版 Web 均完成集成测试。在 `0.2.2-rc.5` 中，侧边会话按普通分支保存，也可能出现在左侧会话历史。

## 使用

- 主会话完成一轮后，点标题旁的 **侧边对话**，或输入 `/side`。
- 在右边输入框下方打开模型菜单，为当前侧边会话选模型。
- 输入 `/side <问题>`，问题会成为右侧草稿，可以先核对内容和模型，再手动发送。
- 在已完成的回答中选中文字，右键选择 **在侧边对话中提问**，摘录会进入右侧草稿。
- 每次打开会创建独立分支。关闭右栏标签只关闭视图，原生会话仍保留。刷新会恢复已打开的标签。

## 实现

命令和按钮通过公开的 Harness Client 接口注册。分支使用原生 Session fork，右栏使用原生会话视图、模型目录和权限选择器。正在执行的主会话回合继续留在主会话。分支实际发送请求时，所选供应方可能收到继承的前文。工具和权限遵循当前 Harness 配置。

构建和验证见 [English README](README.md#develop)，原始代码来源见 [NOTICE.md](NOTICE.md)。
