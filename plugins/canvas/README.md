# Infinite Canvas Node Plugins

Extend the canvas with custom node types. Each plugin lives in an independent directory, is written in TypeScript, and owns its `package.json`, `build.mjs`, `src/index.tsx`, and `dist/` output. Plugins can be built, published, and upgraded independently.

The built-in canvas contains text, image, video, audio, generation-config, and group nodes. Additional nodes such as Markdown, SVG, HTML, 3D Panorama, and Sticky Note are implemented as plugins.

Plugin authors focus on node UI and behavior. Types, JSX integration, host React access, and build tooling are provided by [`@infinite-canvas/plugin-sdk`](./sdk/README.md). Plugin output remains ESM compatible with the existing host loader, with React provided by the host.

## Directory layout

```
plugins/canvas/
  sdk/            # Plugin SDK: types, automatic JSX runtime, build helper
  template/       # Starter template for new plugins
  markdown/       # One independent directory per plugin
    package.json
    build.mjs     # Calls buildPlugin; output name follows the directory name
    tsconfig.json
    src/index.tsx # Plugin source, normally definePlugin(...)
    README.md
  svg/ html/ panorama/ sticky-note/ ...
```

## Quick start

```bash
cp -r plugins/canvas/template plugins/canvas/my-plugin
cd plugins/canvas/my-plugin
# Update package.json name and the id / nodes[].type values in src/index.tsx
npm install
npm run dev        # Watch build and sync to web/public/plugins/my-plugin.js
npm run typecheck  # tsc --noEmit
```

The output filename follows the plugin directory name, so rename the copied directory to your plugin name.

## Build, publish, and upgrade

```bash
cd plugins/canvas/<name>
npm install
npm run build   # -> dist/<name>.js and web/public/plugins/<name>.js
npm run dev     # Watch, rebuild, and sync automatically
```

Plugin output is loaded only from the app's own origin or a loopback development server. Put local plugin files under `web/public/plugins/` or serve them from `localhost`/`127.0.0.1` during development.

## Official plugin registry

This local version reads only `web/public/plugins/official-plugins.json`. It starts empty and does not access a remote registry. Local development plugins are auto-discovered from `web/public/plugins/`.

## Local development

`npm run dev` watches the plugin and syncs output to `web/public/plugins/<name>.js`. There are two ways to use the plugin in the canvas.

**Auto-discovery (recommended).** At startup, the canvas scans `web/public/plugins/` and adds discovered plugins to the Node Plugins manager. They are disabled by default. Enable the plugin with its switch. The file is fetched again when enabled, so refreshing after a watch rebuild loads the latest version.

**`VITE_DEV_PLUGINS`.** Add comma-separated plugin URLs to `web/.env.local`. These plugins are re-fetched and activated on every page refresh without cache, persistence, or an enable switch.

```env
VITE_DEV_PLUGINS=/plugins/markdown.js,/plugins/svg.js
```

Then start the web app with `npm run dev`. The normal loop is: edit `src/index.tsx` -> watch rebuilds -> refresh the canvas.

## Writing a plugin with the SDK

Export `definePlugin({...})` directly. Automatic JSX means plugins normally do not need to unpack React from the runtime.

```tsx
import { definePlugin, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasNodeContentProps } from "@infinite-canvas/plugin-sdk";

function Content({ ctx }: CanvasNodeContentProps) {
    const [count, setCount] = useState(0);
    return (
        <button
            onMouseDown={(event) => event.stopPropagation()}
            onClick={() => setCount((value) => value + 1)}
            style={{ color: ctx.theme.node.text }}
        >
            {ctx.node.title}: {count}
        </button>
    );
}

export default definePlugin({
    id: "my-plugin",
    name: "My Plugin",
    version: "1.0.0",
    css: "…",
    nodes: [],
    setup(app) {
        return () => {};
    },
});
```

SDK hooks such as `useState`, `useEffect`, `useMemo`, and `useRef` delegate to host React at runtime while using `@types/react` for typing. See [`sdk/README.md`](./sdk/README.md) for the SDK contract.

### CanvasNodeDefinition

```ts
{
    type: string;                 // Recommended: "<pluginId>:<name>", globally unique
    title: string;                // Create-menu/default title
    icon: ReactNode;              // Emoji string or any ReactNode
    description?: string;
    defaultSize: { width, height };
    defaultMetadata?: object;     // Initial node metadata; text conventionally uses content
    minimapColor?: string;
    showInCreateMenu?: boolean;   // Defaults to true
    hasSourceHandle?: boolean;    // Right-side output connection, defaults to true
    keepAspectRatio?: (node) => boolean;
    resource?: (node) => { kind: "text"|"image"|"video"|"audio", text?, url? } | null;
    Content: ({ ctx }) => ReactNode;
    Panel?: ({ ctx, onClose }) => ReactNode;
    toolbar?: (ctx) => Array<{ id, title, label, icon, onClick, danger? }>;
    onDoubleClick?: (ctx) => boolean;
}
```

### ctx: node/canvas interaction

`Content`, `Panel`, and `toolbar` receive a `CanvasNodeContext` named `ctx`.

| Capability | Description |
| --- | --- |
| `ctx.node` | Current node data, including `metadata.content` |
| `ctx.theme` / `ctx.scale` | Current theme tokens and canvas scale |
| `ctx.updateMetadata(patch)` | Update this node's metadata |
| `ctx.updateNode(patch)` | Update title, width, or height |
| `ctx.getNode(id)` / `ctx.getNodes()` / `ctx.getConnections()` | Read the canvas graph |
| `ctx.getUpstream()` / `ctx.getDownstream()` | Read connected upstream/downstream nodes |
| `ctx.applyOps(ops)` | Add/update/delete/connect/select nodes or trigger generation |
| `ctx.emit(event, payload)` / `ctx.on(event, handler)` | Communicate between nodes/plugins |
| `ctx.storage` | Plugin-private persistence namespaced by plugin ID |
| `ctx.ai` | Host-provided AI generation using the user's configured models |

Built-in metadata fields such as `content`, `status`, and `model` are typed. Plugin-specific metadata is read as `unknown` and should be narrowed or asserted as needed.

### Canvas operations

```ts
ctx.applyOps([
    { type: "add_node", id?, nodeType, title?, x?, y?, width?, height?, metadata? },
    { type: "update_node", id, patch?, metadata? },
    { type: "delete_node", id? | ids? },
    { type: "connect_nodes", fromNodeId, toNodeId },
    { type: "delete_connections", id? | ids? | all? },
    { type: "select_nodes", ids },
    { type: "set_viewport", viewport },
    { type: "run_generation", nodeId, mode?, prompt? },
]);
```

## Heavy dependencies and assets

- **Dependencies** required at runtime must be bundled with the plugin or provided locally. Do not import runtime code from CDNs or other external URLs.
- **CSS** can be imported as text with `import css from "./styles.css"` and assigned to the plugin `css` field for automatic injection and cleanup. Declare `*.css` in `src/env.d.ts`.
- **HTML** plugins can render source through a sandboxed iframe `srcDoc`. See `html/`.

## Compatibility

The loader still accepts either a factory default export `(runtime) => CanvasPlugin` using `runtime.React`, or a plain plugin object. Existing JavaScript plugins can continue to work. New plugins can use automatic JSX and the simpler object form.

## Security and interaction notes

Plugin code executes directly inside the canvas page and can access browser-local application data. Review plugins before publishing and install only plugins from trusted sources.

For interactive controls, stop `mousedown` propagation to avoid triggering node drag. For scrollable regions, stop wheel propagation and use `data-canvas-no-zoom` so canvas zoom does not intercept scrolling.
