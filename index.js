const { Client, GatewayIntentBits, Events, Partials, ChannelType } = require("discord.js");
const { query } = require("@anthropic-ai/claude-agent-sdk");
require("dotenv").config();

if (process.env.USE_CLAUDE_SUBSCRIPTION === "1") {
  delete process.env.ANTHROPIC_API_KEY;
}

const PREFIX = process.env.BOT_PREFIX || "!claude";
const WORKING_DIR = process.env.CLAUDE_CWD || __dirname;
const MAX_DISCORD_LEN = 1990;
const SESSION_IDLE_MS = 60 * 60 * 1000;
const NO_PREFIX_CHANNEL_IDS = new Set(
  (process.env.NO_PREFIX_CHANNEL_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

const sessions = new Map();

function getSession(userId) {
  const s = sessions.get(userId);
  if (!s) return null;
  if (Date.now() - s.lastUsed > SESSION_IDLE_MS) {
    sessions.delete(userId);
    return null;
  }
  return s;
}

function setSession(userId, sessionId) {
  sessions.set(userId, { sessionId, lastUsed: Date.now() });
}

function clearSession(userId) {
  return sessions.delete(userId);
}

function splitForDiscord(text) {
  const chunks = [];
  let remaining = text;
  while (remaining.length > MAX_DISCORD_LEN) {
    let cut = remaining.lastIndexOf("\n", MAX_DISCORD_LEN);
    if (cut < MAX_DISCORD_LEN / 2) cut = MAX_DISCORD_LEN;
    chunks.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }
  if (remaining.length) chunks.push(remaining);
  return chunks;
}

async function sendLong(channel, text) {
  const body = text && text.trim().length ? text : "_(no response)_";
  for (const chunk of splitForDiscord(body)) {
    await channel.send({ content: chunk, allowedMentions: { parse: [] } });
  }
}

async function runClaude(prompt, userId) {
  const existing = getSession(userId);
  const stderrBuf = [];
  const options = {
    cwd: WORKING_DIR,
    permissionMode: "bypassPermissions",
    allowDangerouslySkipPermissions: true,
    mcpServers: {
      "d3-apd": {
        type: "http",
        url: process.env.D3_APD_MCP_URL || "http://localhost:8000/mcp",
      },
    },
    stderr: (line) => {
      stderrBuf.push(line);
      console.error("[claude stderr]", line);
    },
  };
  if (existing) options.resume = existing.sessionId;

  let assistantText = "";
  let sessionId = existing?.sessionId || "";
  let resultError = null;

  let stream;
  try {
    stream = query({ prompt, options });
  } catch (e) {
    const tail = stderrBuf.join("").slice(-1500);
    throw new Error(`${e.message}${tail ? `\n[stderr]\n${tail}` : ""}`);
  }

  try {
  for await (const message of stream) {
    if (message.type === "assistant") {
      const text = message.message.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n");
      if (text) assistantText = text;
      if (message.session_id) sessionId = message.session_id;
    } else if (message.type === "result") {
      if (message.session_id) sessionId = message.session_id;
      if (message.is_error) resultError = message.result || "Unknown error";
    }
  }
  } catch (e) {
    const tail = stderrBuf.join("").slice(-1500);
    throw new Error(`${e.message}${tail ? `\n[stderr]\n${tail}` : ""}`);
  }

  if (sessionId) setSession(userId, sessionId);
  if (resultError && !assistantText) throw new Error(resultError);
  return { text: assistantText, sessionId };
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.User],
});

client.once(Events.ClientReady, () => {
  console.log(`Logged in as ${client.user.tag}`);
  console.log(`Prefix: ${PREFIX}   cwd: ${WORKING_DIR}`);
  console.log(
    `No-prefix channels: ${NO_PREFIX_CHANNEL_IDS.size ? [...NO_PREFIX_CHANNEL_IDS].join(", ") : "(none)"}`,
  );
});

client.on(Events.MessageCreate, async (message) => {
  if (message.partial) {
    try { await message.fetch(); } catch (e) { console.warn("fetch partial failed:", e.message); return; }
  }
  if (message.author.bot) return;
  const content = (message.content || "").trim();
  console.log(`[msg] channelType=${message.channel?.type} from=${message.author.tag} content=${JSON.stringify(content)}`);
  if (!content) return;

  const isDM = message.channel.type === ChannelType.DM;
  const isNoPrefixChannel = NO_PREFIX_CHANNEL_IDS.has(message.channel.id);
  const prefixOptional = isDM || isNoPrefixChannel;
  const hasPrefix = content.startsWith(PREFIX);

  if (!prefixOptional && !hasPrefix) return;

  const rest = hasPrefix ? content.slice(PREFIX.length).trim() : content;

  if (rest === "reset" || rest === "!reset") {
    const hadSession = clearSession(message.author.id);
    await message.reply(hadSession ? "Session cleared." : "No session to clear.");
    return;
  }

  if (!rest) {
    await message.reply(
      `Usage: \`${PREFIX} <your prompt>\`  |  \`${PREFIX} reset\` to start over.  (In DMs, no prefix needed.)`,
    );
    return;
  }

  const typing = message.channel.sendTyping().catch(() => {});
  const keepalive = setInterval(
    () => message.channel.sendTyping().catch(() => {}),
    8000,
  );

  try {
    const { text } = await runClaude(rest, message.author.id);
    await sendLong(message.channel, text);
  } catch (err) {
    console.error("Claude error:", err);
    await sendLong(
      message.channel,
      `Error from Claude Code: ${err.message || String(err)}`,
    );
  } finally {
    clearInterval(keepalive);
    await typing;
  }
});

if (!process.env.DISCORD_TOKEN) {
  console.error("DISCORD_TOKEN missing. Set it in .env");
  process.exit(1);
}
if (process.env.USE_CLAUDE_SUBSCRIPTION === "1") {
  console.log("Using Claude Code subscription auth (OAuth login).");
} else if (!process.env.ANTHROPIC_API_KEY) {
  console.warn(
    "ANTHROPIC_API_KEY not set. Set USE_CLAUDE_SUBSCRIPTION=1 to use your Claude Code CLI login instead.",
  );
}

client.login(process.env.DISCORD_TOKEN);
