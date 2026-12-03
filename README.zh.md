# DeepSeek Harness 侧边对话

[English](README.md) · 简体中文

在主会话右侧另开一场对话。侧边会话有自己的记录、草稿和模型。发送消息时，侧边模型会收到关联主会话的一小段近期内容。

![主会话规划邻里换书活动，侧边对话生成志愿者清单，两个会话分别使用不同模型](docs/images/linked-chat.png)

*截图来自 Harness Web，使用虚构会话和两个本地演示模型。*

## 安装

已在 **DeepSeek Harness 0.2.2-rc.5** 和 **0.2.3-alpha.3** 测试。如果同一配置已经启用了官方实验插件 `@deepseek-ai/dsh-client-ui-sidechat`，请先移除它，以免 `/side` 命令冲突。

**桌面端。** 从 [GitHub Releases](https://github.com/PengJunchen/dsh-sidecar-chat/releases/tag/v0.3.3) 下载安装包，在原生插件管理器中添加。也可以使用桌面客户端自带的 CLI，把下方命令的 `--profile web` 换成 `--profile desktop`。

**Web 端。** 按当前 Harness 版本的要求准备 Node.js，并确保 PATH 中有 pnpm。

```sh
dsh plugin --profile web add https://github.com/PengJunchen/dsh-sidecar-chat/releases/download/v0.3.3/dsh-sidecar-chat-0.3.3.tgz
dsh web
```

## 跟着试一次

1. 在主会话发送「为 20 位邻居规划一场两小时的换书活动」。
2. 点主会话标题旁的 **侧边对话**，用右侧输入框下方的模型菜单为侧边会话选模型。
3. 在右侧问「需要提前告诉志愿者什么？」侧边模型会结合主会话里的活动方案给出清单。
4. 点 **带回草稿**，清单会追加到主会话输入框。检查正文后，再点主会话的发送按钮。

![主会话输入框中的原草稿和从侧边会话带回的清单，仍处于未发送状态](docs/images/draft-to-main.png)

### 其他用法

- **带问题打开。** 在主会话输入 `/side <问题>`，问题会成为右侧草稿。只输入 `/side` 会开启空白侧边会话。
- **引用主会话。** 点 **引用主会话** 加入近期摘录，或选中主会话答复里的文字，右键选择 **在侧边对话中提问**。摘录都可在右侧编辑。
- **引用其他会话。** 在右侧输入 `@`，选中具体会话后发送。
- **独立保留记录。** 每次新开侧边对话都会有自己的标签和聊天记录。关闭标签后记录仍在 Harness 中，刷新可恢复打开的标签。

## 实现

界面使用 Harness 原生控件和公开扩展接口。侧栏保存主、侧会话 ID。发送侧边消息时，Host 只读取同一工作区中关联的主会话，通过运行时上下文提供有长度上限的可见文本。启用原生会话事件工具时，侧栏可以读取自己及关联主会话的事件。侧栏工具拦截全量检索、无关会话事件和对已知 Harness 会话存储路径的直接访问。普通工作区工具沿用 Harness 权限。旧版独立标签重新打开时会恢复关联。

构建和验证见 [English README](README.md#develop)，原始代码来源见 [NOTICE.md](NOTICE.md)。
