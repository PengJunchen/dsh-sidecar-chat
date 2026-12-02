# Sidecar Chat for DeepSeek Harness

English · [简体中文](README.zh.md)

Sidecar Chat opens a conversation beside the main chat. It opens a fresh session with an independent transcript and the native Harness model picker.

## Install

This release supports DeepSeek Harness **0.2.2-rc.5** and **0.2.3-alpha.3**. Desktop supplies its own runtime. For a standalone CLI, use the Node.js version required by the selected Harness release and install pnpm on your PATH. If you enabled DeepSeek's optional `@deepseek-ai/dsh-client-ui-sidechat` in the same profile, remove it first because both extensions register `/side`.

```sh
dsh plugin --profile web add https://github.com/PengJunchen/dsh-sidecar-chat/releases/download/v0.3.2/dsh-sidecar-chat-0.3.2.tgz
dsh web
```

For the desktop app, install the tarball through the native plugin manager or use the Desktop-installed CLI with `--profile desktop`. The plugin has been verified to load and open the sidebar on the official macOS desktop **0.2.2-rc.5**. The Web integration covers both versions.

## Use

- Click **Side chat** in its header or enter `/side`.
- Use the model menu in the right-hand composer to select the model for that side session.
- Enter `/side <question>` to stage an editable draft on the right. You can review the prompt and choose the model before pressing Send.
- When you send a side message, the model receives a short, recent excerpt from that tab's linked main chat as background.
- Select text in a completed assistant response, open its context menu, and choose **Ask in side chat**. The excerpt opens in the side draft.
- **Quote main chat** stages the most recent completed main turn as a bounded excerpt in the side composer. **Draft back to main** stages the latest side answer in the main composer. Existing drafts are preserved, and sending uses the normal Send button.
- To read a different session, type `@`, select that session in the composer, and send the reference. Each selection grants context for that chat only.
- Opening another side chat creates another tab. Closing a tab closes the view. The session remains in Harness storage and open tabs return after reload.

## Behavior

The bundle creates an empty Harness Session. The sidebar stores the main and side session IDs. On a side turn, the Host observes only the linked main session in the same workspace and supplies bounded visible text through Harness runtime context. The side transcript remains independent. Native event tools, when enabled, can target the side chat and its linked main chat. The side tool guard blocks broad history queries and direct access to known Harness session storage paths. Workspace shell commands retain their normal permissions. Use the native `@` picker to reference another session. Older independent tabs restore their link from the sidebar address when reopened. Original fork-only tabs retain their stored records.

The UI uses the public command, text-interaction, conversation, and right-sidebar extension points. The Host entry applies the history check only to identified side agents. The linked main chat and other ordinary Harness sessions retain their configuration. See [upstream attribution](NOTICE.md).

## Develop

```sh
npm ci
npm run check
npm pack
```

Install the generated tarball in an isolated Web profile to test the shipped build. See [integration verification](test/README.md).
