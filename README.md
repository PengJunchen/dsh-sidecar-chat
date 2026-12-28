# Sidecar Chat for DeepSeek Harness

English · [简体中文](README.zh.md)

Open a second conversation beside your main chat. The side chat has its own transcript, drafts, and model. It receives a short excerpt from the linked main chat when you send a message.

![DeepSeek Harness showing a book swap plan in the main chat and a volunteer checklist in the side chat, with different models selected](docs/images/linked-chat.png)

*Captured in Harness Web with fictional conversations and two local demo models.*

## Install

Sidecar Chat declares support for DeepSeek Harness `>=0.2.0`, including 0.4.0-rc.1. If DeepSeek's optional `@deepseek-ai/dsh-client-ui-sidechat` is enabled in the same profile, remove it first to avoid a `/side` command conflict.

**Desktop.** Download [dsh-sidecar-chat-0.4.2.tgz](https://github.com/PengJunchen/dsh-sidecar-chat/releases/download/v0.4.2/dsh-sidecar-chat-0.4.2.tgz) and select it in **Plugins → Add plugin**. If upgrading, replace the older package and restart Harness. With the bundled CLI, replace `--profile web` below with `--profile desktop`.

**Web.** Use the Node.js version required by your Harness release and make pnpm available on your PATH.

```sh
dsh plugin --profile web add https://github.com/PengJunchen/dsh-sidecar-chat/releases/download/v0.4.2/dsh-sidecar-chat-0.4.2.tgz
dsh web
```

## Try it

1. In the main chat, send “Plan a two-hour neighborhood book swap for 20 people.”
2. Click **Side chat** in the main chat header. Use the model picker in the right-hand composer to choose a model for this side chat.
3. In the side chat, ask “What should we tell volunteers?” The linked plan gives the side model enough context to draft a checklist.
4. Click **Draft to main** to append the checklist to the main composer. Review it there and use **Send** when ready.

![Unsent main draft combining the user's existing text with an excerpt returned from Sidecar](docs/images/draft-to-main.png)

### Send by asking in the side chat

Ask “Send the volunteer checklist to the linked main chat.” The client confirms when Harness accepts the note. If the main chat is busy, Harness queues a new turn and processes it with that chat’s own model. “Summarize the checklist” replies in the side chat. Use **Draft to main** to review and edit before sending.

This requires a direct request from the local owner in a side chat with a parent link stored when it was created. If an older tab uses the legacy link, open a new side chat from its main chat. Keep the side chat open until the receipt appears. After a disconnect, check the main chat or its queue before asking again.

### Other ways to work

- **Open with a draft.** Enter `/side <question>` in the main chat. A bare `/side` opens an empty side chat.
- **Bring text into the side chat.** Use **Quote main** for a recent excerpt, or select text in a main reply and right-click **Ask in side chat**. Both add editable text to the side composer.
- **Reference another conversation.** Type `@` in the side composer and choose the conversation to include when you send the message.
- **Keep chats separate.** Each new side chat gets its own tab and transcript. Closing a tab leaves its transcript in Harness. Open tabs return after a reload.

## Behavior

The sidebar keeps the main and side session IDs. On each side turn, the host reads only the linked main session in the same workspace and supplies a limited excerpt through Harness runtime context. Native session-event tools, when enabled, can target the side chat and its linked main chat. The side tool guard blocks broad history queries and direct access to known Harness session storage paths. Workspace tools retain their Harness permissions. Older independent tabs restore their link from the sidebar address when reopened. Original fork-only tabs retain their stored records.

The UI uses Harness primitives and the public command, text-interaction, conversation, and right-sidebar extension points. See [upstream attribution](NOTICE.md).

## Develop

```sh
npm ci
npm run check
npm pack
```

Install the generated tarball in an isolated Web profile to test the shipped build. See [integration verification](test/README.md).
