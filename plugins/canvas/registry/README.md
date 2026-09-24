# Official Plugin Registry Build

This directory contains build tooling only; generated artifacts are not committed. The local emsinhkay version uses a local empty registry by default and does not automatically contact a remote CDN. If you want to publish your own registry, use this build to generate plugin bundles and `official-plugins.json`.

```
registry/
  package.json
  build.mjs
  dist/           # Generated output, gitignored
```

`dist/` and `node_modules/` are ignored by Git. The `main` branch contains source and build scripts only.

## Optional publishing flow

If the repository publishing workflow is enabled:

1. Run `npm install && npm run build` to create each `<id>.js` bundle plus `official-plugins.json` in `dist/`.
2. Publish `dist/` to the orphan `plugins-dist` branch.

The frontend reads the local registry by default:

```
/plugins/official-plugins.json
```

The local-only edition does not accept a remote plugin registry. Copy the generated registry and plugin files into the app's local `web/public/plugins/` directory instead.

## Add or update an official plugin

Keep the plugin registered in the `OFFICIAL` list in `build.mjs`. Add a new entry there for a new plugin. The next release-tag build or manual `workflow_dispatch` rebuilds and publishes the registry.

## Local registry verification

```bash
cd plugins/canvas/registry
npm install
npm run build
# Copy dist/ into web/public/plugins/ or serve it from a loopback-only development server.
```
