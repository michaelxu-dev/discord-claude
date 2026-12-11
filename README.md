# discord-claude

Discord bot that relays user prompts to Claude Code via the Claude Agent SDK and posts the response back.

## Setup

1. `npm install`
2. Fill `.env`:
   - `DISCORD_TOKEN` — already copied from `C:\Project\discord-bot\.env`.
   - `ANTHROPIC_API_KEY` — set your Anthropic key (required by the Agent SDK).
   - `BOT_PREFIX` — optional, defaults to `!claude`.
   - `CLAUDE_CWD` — working directory Claude will operate in. Defaults to the bot folder.
3. `npm start`

## Discord privileged intents

In the Discord Developer Portal, enable **Message Content Intent** for the bot. The bot also needs read/send permissions in the channel.

## Usage

In any channel the bot can see:

```
!claude read package.json and summarize it
!claude now list the dev dependencies
!claude reset
```

- Sessions are per-user and persist across messages until 60 minutes of inactivity.
- `!claude reset` clears your session so the next prompt starts fresh.
- Long responses are auto-split into 2000-char chunks.

## Notes

- Permissions are set to `bypassPermissions` so Claude can use tools without prompting. Only run this bot in a sandboxed working directory you are comfortable with.
- The session map is in-memory; restarting the bot clears all active sessions.
