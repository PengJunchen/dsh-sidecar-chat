# Sidecar Chat for DeepSeek Harness

English · [简体中文](README.zh.md)

Sidecar Chat opens a conversation beside the main chat. It opens a fresh session with an independent transcript and the native Harness model picker.

## Install

This release supports DeepSeek Harness **0.2.2-rc.5** and **0.2.3-alpha.3**. Desktop supplies its own runtime. For a standalone CLI, use the Node.js version required by the selected Harness release and install pnpm on your PATH. If you enabled DeepSeek's optional `@deepseek-ai/dsh-client-ui-sidechat` in the same profile, remove it first because both extensions register `/side`.

```sh
dsh plugin --profile web add https://github.com/PengJunchen/dsh-sidecar-chat/releases/download/v0.2.0/dsh-sidecar-chat-0.2.0.tgz
dsh web
```

For the desktop app, install the tarball through the native plugin manager or use the Desktop-installed CLI with `--profile desktop`. The plugin has been verified to load and open the sidebar on the official macOS desktop **0.2.2-rc.5**. The Web integration covers both versions.

## Use

- Click **Side chat** in its header or enter `/side`.
- Use the model menu in the right-hand composer to select the model for that side session.
- Enter `/side <question>` to stage an editable draft on the right. You can review the prompt and choose the model before pressing Send.
- Select text in a completed assistant response, open its context menu, and choose **Ask in side chat**. The excerpt opens in the side draft.
- **Quote main chat** stages the most recent completed main turn as a bounded excerpt in the side composer. **Draft back to main** stages the latest side answer in the main composer. Existing drafts are preserved, and sending uses the normal Send button.
- Opening another side chat creates another tab. Closing a tab closes the view. The session remains in Harness storage and open tabs return after reload.

## Behavior

The bundle creates an empty Harness Session. The sidebar stores only the main and side session IDs. It reads visible text from the linked main session only when explicitly asked to quote. The right-hand composer follows the active Harness profile's tool and permission policy. Excerpts enter a model request when the user sends the draft. Previously created fork tabs retain their records and show a notice before the old transcript is opened.

The UI uses the public command, text-interaction, conversation, and right-sidebar extension points. This is a client-side plugin with an inert host entry. See [upstream attribution](NOTICE.md).

## Develop

```sh
npm ci
npm run check
npm pack
```

Install the generated tarball in an isolated Web profile to test the shipped build. See [integration verification](test/README.md).
