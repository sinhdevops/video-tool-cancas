# 3D Panorama Node Plugin

Infinite Canvas node plugin for viewing draggable 360° equirectangular panoramas. It can automatically consume an upstream image node. Three.js loads on demand from a CDN and is not included in the plugin bundle.

## Build

```bash
npm install
npm run build      # dist/panorama.js and web/public/plugins/panorama.js
npm run dev        # Watch mode
```

## Install

Open **Node Plugins** from the canvas menu and install `/plugins/panorama.js`, or use a hosted public URL. Connect a panorama image node upstream to display it.

See `plugins/canvas/README.md` for the plugin contract.
