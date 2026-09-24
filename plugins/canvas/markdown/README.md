# Markdown Node Plugin

Infinite Canvas node plugin for editing and rendering Markdown.

## Build

```bash
npm install
npm run build      # dist/markdown.js and web/public/plugins/markdown.js
npm run dev        # Watch and rebuild automatically
```

## Install

Open **Node Plugins** from the canvas menu and install `/plugins/markdown.js`, or use the hosted public URL for the bundle.

## Local development

Run `npm run dev`, add `VITE_DEV_PLUGINS=/plugins/markdown.js` to `web/.env.local`, and start the web app. Changes to `src/index.tsx` are rebuilt automatically and become available after refresh.

See `plugins/canvas/README.md` for the plugin contract.

This plugin also demonstrates standalone CSS: `src/styles.css` is loaded as text by esbuild and injected/removed through the plugin `css` field.
