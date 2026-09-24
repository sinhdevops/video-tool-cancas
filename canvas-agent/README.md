# Infinite Canvas Agent

The local Canvas Agent connects the canvas web app to Codex or Claude Code running on the user's computer. For local development, connect to `http://localhost:3333` directly; the hosted site is not required.

## Start

```bash
npm --prefix canvas-agent run dev
```

Use Debug mode when investigating connection, thread, Codex app-server, or tool-call issues:

```bash
npm --prefix canvas-agent run debug
```

Debug logs use terminal lines such as `[DEBUG][HH:mm:ss]` and are also written to `~/.infinite-canvas/logs/canvas-agent-YYYY-MM-DD.log`. Terminal output is colorized by level while file logs are plain text. Logs cover HTTP, SSE, threads, turns, Codex app-server activity, and tool calls. Tokens and image Data URLs are redacted automatically.

You can also build and run the agent directly from this repository:

```bash
cd canvas-agent
npm install
npm run build
node dist/index.js
```

Startup prints the local URL and connection token:

```txt
Local URL: http://127.0.0.1:17371
Connect token: xxxxxx
```

Open `Agent` in the top-right corner of the canvas and enter the URL and token.

The Codex app plugin reads the Local URL and Connect token from startup output and opens the canvas web address directly. Canvas Agent does not generate the canvas URL.

Canvas Agent listens on `127.0.0.1` by default. After a web page connects with the correct token for the first time, Canvas Agent records that page Origin. Other origins cannot reuse the same local Agent unless the user clears the `origins` entry in `~/.infinite-canvas/canvas-agent.json`.

## Local maintenance

This repository prioritizes local execution and does not depend on a published Canvas Agent package. The `@emsinhkay/canvas-agent` value in `package.json` is the package identity for this project.

## Codex MCP

To let terminal Codex manipulate the canvas directly, register Canvas Agent as a Codex MCP server.

Running `npm --prefix canvas-agent run dev` starts only the local Agent service. It does not install MCP or add tools to the Codex context. The `infinite-canvas` tools become available only after installing the Codex app plugin or manually running `codex mcp add`. Because the MCP exposes many tools, remove it when it is not needed.

Remove a plugin-installed integration:

```bash
codex plugin remove infinite-canvas
```

Remove a manually added MCP:

```bash
codex mcp remove infinite-canvas
```

### Codex app plugin

The repository includes a Codex app plugin at `plugins/infinite-canvas`. Add this repository as a local marketplace in Codex, then install the `Infinite Canvas` plugin. It registers the same `infinite-canvas` MCP and includes canvas-operation guidance.

Use an absolute repository path when adding the local marketplace so Codex can resolve it from any working directory:

```bash
cd /path/to/infinite-canvas
codex plugin marketplace add "$(pwd)"
codex plugin add infinite-canvas@infinite-canvas-local
```

The plugin starts MCP through the Canvas Agent in this repository:

```bash
npm --prefix canvas-agent run dev -- mcp
```

You can then ask Codex to “Open Infinite Canvas”. This local version uses the local frontend at `http://localhost:3333/` and the local Canvas Agent.

To add the MCP manually:

```bash
codex mcp add infinite-canvas -- npm --prefix canvas-agent run dev -- mcp
```

For repository development, you may instead point to the built agent. Replace the example with an absolute local path:

```bash
codex mcp add infinite-canvas -- node /path/to/infinite-canvas/canvas-agent/dist/index.js mcp
```

Canvas Agent is written in TypeScript. Its MCP protocol layer uses the official `@modelcontextprotocol/sdk`, and tool inputs are described with `zod`.

To allow this MCP automatically in terminal Codex, configure it in `~/.codex/config.toml`:

```toml
[mcp_servers.infinite-canvas]
command = "node"
args = ["/absolute/path/to/infinite-canvas/canvas-agent/dist/index.js", "mcp"]
default_tools_approval_mode = "approve"
```

Core tools include:

- `canvas_get_state`
- `canvas_get_selection`
- `canvas_export_snapshot`
- `canvas_apply_ops`
- `canvas_create_text_node`
- `canvas_create_image_prompt_flow`

Example `canvas_apply_ops` request:

```json
{
  "ops": [
    {
      "type": "add_node",
      "nodeType": "text",
      "title": "Title",
      "position": { "x": 0, "y": 0 },
      "metadata": { "content": "Text content" }
    }
  ]
}
```

## Sidebar Codex

The local panel sends prompts to Canvas Agent. Canvas Agent launches `codex app-server --stdio` through the official `@openai/codex` CLI and reuses a single Codex thread. Startup injects the `infinite-canvas` MCP configuration and automatically approves MCP access; actual canvas mutations still require confirmation in the web sidebar.

The sidebar renders structured events such as `thread.started`, `turn.started`, `item.*`, and `turn.completed`. Canvas Agent merges short response, reasoning-summary, and command-output deltas so the web app updates stable messages and presents task progress, plans, searches, file edits, and tool operations as a process timeline.

Images uploaded or pasted into the sidebar are sent to the local Canvas Agent, temporarily written to local files, and passed to app-server as `localImage` inputs. The frontend reports attachment sizes, and a single request body is limited to 30 MB.

## Claude Code

The Claude Code adapter remains in the codebase, but the current web sidebar exposes Codex only. When the Claude entry point is enabled later, Canvas Agent can run local `claude -p --output-format stream-json` and forward streaming JSON events to the sidebar.

To let Claude Code manipulate the canvas, add the same MCP. User scope is recommended so configuration works regardless of the directory from which Canvas Agent starts:

```bash
claude mcp add --scope user --transport stdio infinite-canvas -- npm --prefix canvas-agent run dev -- mcp
```

For repository development:

```bash
claude mcp add --scope user --transport stdio infinite-canvas -- node /path/to/infinite-canvas/canvas-agent/dist/index.js mcp
```

When Canvas Agent invokes Claude Code, it includes `--allowedTools mcp__infinite-canvas__*` by default. Canvas write operations still require confirmation from the web sidebar.
