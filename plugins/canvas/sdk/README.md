# @infinite-canvas/plugin-sdk

TypeScript SDK for Infinite Canvas node plugins. Plugin authors focus on node UI and behavior while the SDK provides types, JSX integration, runtime bridging, and shared build tooling. Output remains ESM compatible with the host loader and uses the host's React instance.

## What it provides

| Capability | Description |
| --- | --- |
| Complete types | `CanvasPlugin`, `CanvasNodeDefinition`, `CanvasNodeContext`, `CanvasAgentOp`, `CanvasTheme`, `CanvasNodeData`, and related contracts |
| `definePlugin(...)` | Type-checks plugin objects or factories; the object form does not require unpacking React from the runtime |
| Automatic JSX | `jsxImportSource` points to this package and forwards JSX to host React without bundling another React copy |
| Typed hooks | `useState`, `useEffect`, `useMemo`, `useRef`, and related hooks delegate to host React |
| `buildPlugin(...)` | Shared esbuild configuration so a plugin `build.mjs` can stay minimal |

## Minimal plugin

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
    nodes: [
        {
            type: "my-plugin:node",
            title: "Example",
            icon: "✨",
            defaultSize: { width: 240, height: 160 },
            Content,
        },
    ],
});
```

```js
import { buildPlugin } from "@infinite-canvas/plugin-sdk/build";
await buildPlugin(import.meta.url);
```

`npm run build` writes `dist/<directory-name>.js` and syncs the same bundle to `web/public/plugins/`.

## Package integration

Example plugin `package.json`:

```json
{
    "type": "module",
    "scripts": {
        "build": "node build.mjs",
        "dev": "node build.mjs --watch",
        "typecheck": "tsc --noEmit"
    },
    "devDependencies": {
        "@infinite-canvas/plugin-sdk": "file:../sdk",
        "@types/react": "19.1.12",
        "typescript": "^5"
    }
}
```

Important `tsconfig.json` settings are `"jsx": "react-jsx"`, `"jsxImportSource": "@infinite-canvas/plugin-sdk"`, and `"moduleResolution": "bundler"`.

## Design constraints

- **Single React instance:** JSX and hooks lazily read `globalThis.InfiniteCanvasRuntime.React`, which the host injects before plugin execution. React remains external.
- **Runtime dependencies:** bundle them with the plugin or provide them locally. External CDN imports are disabled by the local-only network policy.
- **Type source:** `src/types.ts` mirrors the public contract from `web/src/types/canvas-plugin.ts`. Keep the two structures aligned when the host contract changes.
