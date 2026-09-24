---
name: open-canvas
description: Open the local Infinite Canvas and connect it automatically to the local Canvas Agent. Use when the user asks to open, start, enter, or use Infinite Canvas.
---

# Open Infinite Canvas

This local version uses the local project by default.

## Start the local frontend

Open a terminal at the repository root:

~~~bash
cd web
bun install
bun run dev
~~~

Frontend address:

~~~text
http://localhost:3333
~~~

## Start the local Canvas Agent

Open another terminal at the repository root:

~~~bash
npm --prefix canvas-agent install
npm --prefix canvas-agent run dev
~~~

Read `Local URL` and `Connect token` from the output, then open:

~~~text
http://localhost:3333/canvas?mode=new#agentUrl=<Local URL>&agentToken=<Connect token>
~~~

## MCP

The plugin uses Canvas Agent from the current repository:

~~~bash
npm --prefix canvas-agent run dev -- mcp
~~~

`mode=new` is the default. Use `mode=recent` or `mode=choose` only when the user explicitly requests it.
