# Sidecar Chat for DeepSeek Harness

English · [简体中文](README.zh.md)

Sidecar Chat opens a conversation beside the main chat. It branches from the latest completed turn, keeps a separate transcript, and uses Harness's native model picker for the child conversation.

## Install

This release supports DeepSeek Harness **0.2.3-alpha.3**, the current public preview at release. For this version use Node.js 24.22.3 or 26.13.1 and later, and install pnpm on your PATH. If you enabled DeepSeek's optional `@deepseek-ai/dsh-client-ui-sidechat` in the same profile, remove it first because both extensions register `/side`.

```sh
dsh plugin --profile web add https://github.com/PengJunchen/dsh-sidecar-chat/releases/download/v0.1.0/dsh-sidecar-chat-0.1.0.tgz
dsh web
```

For the desktop app, use the matching Harness version and add the bundle to the `desktop` profile, then reopen that profile. The browser integration is verified against the public npm Web runtime. See [the release](https://github.com/PengJunchen/dsh-sidecar-chat/releases/tag/v0.1.0) for the tested scope.

## Use

- After the main conversation has completed a turn, click **Side chat** in its header or enter `/side`.
- Use the model menu in the right-hand composer to select the model for that side session.
- Enter `/side <question>` to stage an editable draft on the right. You can review the prompt and choose the model before pressing Send.
- Select text in a completed assistant response, open its context menu, and choose **Ask in side chat**. The excerpt opens in the side draft.
- Opening another side chat creates another tab. Closing a tab closes the view. The session remains in Harness storage and open tabs return after reload.

## Behavior

The bundle uses Harness's ordinary Session fork. An in-progress parent turn stays in the main chat. Draft text and new turns are written to the child only. The right-hand composer uses the child's native model catalog, permission selector, and request controls. It follows the active Harness profile's tool and permission policy. When you send a prompt, inherited conversation context may be included in the request to the provider selected for that side chat.

The UI uses the public command, text-interaction, conversation, and right-sidebar extension points. This is a client-side plugin with an inert host entry. See [upstream attribution](NOTICE.md).

## Develop

```sh
npm ci
npm run check
npm pack
```

Install the generated tarball in an isolated Web profile to test the shipped build. See [integration verification](test/README.md).
