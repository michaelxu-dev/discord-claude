# discord-claude

**Talk to Claude Code from Discord. A small bot that relays your messages to a real
Claude Code agent through the Claude Agent SDK and posts its answers back.**

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![node](https://img.shields.io/badge/node-18%2B-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![discord.js](https://img.shields.io/badge/discord.js-v14-5865F2.svg?logo=discord&logoColor=white)](https://discord.js.org/)
[![Claude Agent SDK](https://img.shields.io/badge/Claude-Agent%20SDK-D97757.svg)](https://docs.claude.com/en/api/agent-sdk/overview)

This is not a chat-completion wrapper. Each message runs a full Claude Code agent with
tool access (read and edit files, run commands, call MCP servers) in a working directory
you choose. Conversations are kept per user, so follow-ups pick up where you left off.

```
you     !claude read package.json and summarize it
claude  It's a Node.js project named discord-claude with three dependencies...
you     !claude now add a "dev" script that runs it with --watch
claude  Done. I added "dev": "node --watch index.js" to the scripts section.
you     !claude reset
claude  Session cleared.
```

## Features

- **Real agent, real tools**: every prompt goes through `query()` from
  `@anthropic-ai/claude-agent-sdk`, with Claude Code's full toolset in `CLAUDE_CWD`.
- **Per-user sessions**: each Discord user gets their own Claude session, resumed by
  `session_id` and expired after 60 minutes of inactivity.
- **Prefix where it matters**: `!claude <prompt>` in servers; no prefix needed in DMs
  or in channels you list in `NO_PREFIX_CHANNEL_IDS`.
- **Works with an API key or your Claude subscription**: set
  `USE_CLAUDE_SUBSCRIPTION=1` to use your logged-in Claude Code CLI instead of
  `ANTHROPIC_API_KEY`.
- **Discord-friendly output**: long replies are split at line breaks into chunks under
  Discord's 2000-character limit, a typing indicator stays up while Claude works,
  and `@mentions` in replies are never pinged.
- **MCP ready**: an HTTP MCP server is attached from `D3_APD_MCP_URL`, so the agent
  can use your own tools.

## Quick start

Requires **Node.js 18+** and a Discord bot application.

```bash
git clone https://github.com/michaelxu-dev/discord-claude && cd discord-claude
npm install
cp .env.example .env   # then fill in the values below
npm start
```

In the [Discord Developer Portal](https://discord.com/developers/applications), turn on
**Message Content Intent** for the bot, and invite it with permission to read and send
messages in the channels you want to use.

## Configuration

All settings live in `.env`:

| Variable | Required | Default | Description |
|---|---|---|---|
| `DISCORD_TOKEN` | yes | | Bot token from the Developer Portal. |
| `ANTHROPIC_API_KEY` | one of these two | | Anthropic API key used by the Agent SDK. |
| `USE_CLAUDE_SUBSCRIPTION` | one of these two | | Set to `1` to ignore the API key and use your Claude Code CLI login (run `claude` once to sign in). |
| `BOT_PREFIX` | no | `!claude` | Command prefix in server channels. |
| `CLAUDE_CWD` | no | bot folder | Working directory the agent operates in. |
| `NO_PREFIX_CHANNEL_IDS` | no | | Comma-separated channel IDs where every message goes to Claude. |
| `D3_APD_MCP_URL` | no | `http://localhost:8000/mcp` | HTTP MCP server made available to the agent. |

## Usage

| Where | Send | What happens |
|---|---|---|
| Server channel | `!claude <prompt>` | Runs the prompt in your session. |
| DM or no-prefix channel | `<prompt>` | Same, without the prefix. |
| Anywhere | `!claude reset` | Clears your session; the next prompt starts fresh. |
| Anywhere | `!claude` | Shows usage help. |

## How it works

```
Discord message ──> prefix / DM / channel check ──> query({ prompt, options })
                                                     │  cwd: CLAUDE_CWD
                                                     │  resume: your session_id
                                                     │  mcpServers: d3-apd
                                                     ▼
Discord reply  <── split into ≤1990-char chunks <── last assistant text
```

The whole bot is one file, [`index.js`](index.js). Sessions are kept in an in-memory
`Map` keyed by Discord user ID, so restarting the bot clears them.

## Security

The agent runs with `permissionMode: "bypassPermissions"`: it uses tools **without
asking for approval**. Anyone who can message the bot can make it read, write and run
things inside `CLAUDE_CWD` with the bot's own OS permissions.

- Point `CLAUDE_CWD` at a sandbox or a disposable project, never your home folder.
- Run the bot only in private servers or channels where you trust every member.
- Never commit `.env`. It is already in `.gitignore`.

## License

[MIT](LICENSE) © 2026 Michael Xu
