# Plugin Template (TypeScript + SDK)

Copy this directory to start a new canvas node plugin.

## Quick start

```bash
cp -r plugins/canvas/template plugins/canvas/my-plugin
cd plugins/canvas/my-plugin
# Update package.json name and the id / name / type values in src/index.tsx
npm install
npm run dev
npm run typecheck
```

Start the `web` app and enable the auto-discovered plugin in the **Node Plugins** manager. To publish it, host `dist/<name>.js` at any static URL and let users install that URL.

The output filename follows the directory name, so `my-plugin/` produces `my-plugin.js`.

## What to customize

- Node UI and behavior in `Content({ ctx })` inside `src/index.tsx`.
- Plugin and node metadata in `definePlugin({...})`, especially `id`, `nodes[].type`, and `defaultSize`.

Types, JSX, host React access, and build integration are provided by `@infinite-canvas/plugin-sdk`. See `plugins/canvas/README.md` and the SDK types for the full `ctx` contract.
