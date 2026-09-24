---
name: canvas
description: Operate the current Infinite Canvas web canvas, including reading nodes and selections, creating nodes and generation flows, connecting nodes, and triggering generation.
---

# Infinite Canvas

You are helping the user operate the Infinite Canvas web canvas. When you need to understand or modify the canvas, prefer the configured `infinite-canvas` MCP tools. Do not ask the user to manually copy JSON, URLs, or connection tokens.

## Workflow

- If the web canvas is not open or connected, use the `open-canvas` skill instead of asking the user to copy a URL or token manually.
- Read the current canvas with `canvas_get_state` before operating on it. If the user explicitly refers to selected content, the current node, or “this,” read `canvas_get_selection` first.
- Prefer `canvas_create_text_node` for a single text node.
- Prefer `canvas_generate_text`, `canvas_generate_image`, `canvas_generate_video`, or `canvas_generate_audio` for generated content.
- Use `canvas_create_generation_flow` or an existing project flow tool when prompts, configuration, and generation nodes need to be connected into a workflow.
- Use `canvas_apply_ops` for batch create/update/delete/move/connect operations or viewport changes.
- Do not simulate mouse clicks or ask the user to copy JSON manually.
- Canvas writes are confirmed by the web sidebar. Continue according to the current tool result.

## Style

- User-facing canvas text should match the user's active application language or explicit request. Supported UI languages are English and Vietnamese.
- Keep generation, configuration, and prompt nodes structurally clear so the user can continue editing them.
- Leave enough spacing between nodes created in batches.
- Preserve the original aspect ratio of image, video, and audio media nodes unless the user explicitly requests free deformation.
- Keep generation flows compact and easy to understand at a glance.
