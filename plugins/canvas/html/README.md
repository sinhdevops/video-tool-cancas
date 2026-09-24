# HTML Node Plugin

Infinite Canvas node plugin for rendering HTML in a sandboxed iframe. `{{input}}` in the source is replaced with content from upstream text nodes.

## Build

```bash
npm install
npm run build      # dist/html.js and web/public/plugins/html.js
npm run dev        # Watch mode
```

## Install

Open **Node Plugins** from the canvas menu and install `/plugins/html.js`, or use a hosted public URL.

See `plugins/canvas/README.md` for the plugin contract.
