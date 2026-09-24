// Shared build helper: a plugin build.mjs only needs `buildPlugin(import.meta.url)`.
// It centralizes esbuild configuration, automatic JSX through this SDK, external React,
// TS/TSX/CSS loaders, and output syncing to web/public/plugins.

import { build, context } from "esbuild";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @param {string} metaUrl import.meta.url from the plugin's build.mjs
 * @param {{ name?: string, entry?: string, publicDir?: string, esbuild?: object, plugins?: import("esbuild").Plugin[] }} [overrides]
 */
export async function buildPlugin(metaUrl, overrides = {}) {
    const root = dirname(fileURLToPath(metaUrl));
    const name = overrides.name ?? basename(root); // Directory name becomes the output name, e.g. markdown → markdown.js.
    const distDir = join(root, "dist");
    // By default sync into web/public/plugins in the repository root.
    const publicDir = overrides.publicDir ?? join(root, "..", "..", "..", "web", "public", "plugins");
    const watch = process.argv.includes("--watch");
    const entry = overrides.entry ?? join(root, "src", "index.tsx");

    const syncToPublic = {
        name: "sync-to-public",
        setup(builder) {
            builder.onEnd(async (result) => {
                if (result.errors.length) return;
                await mkdir(publicDir, { recursive: true });
                await cp(join(distDir, `${name}.js`), join(publicDir, `${name}.js`));
                // Maintain local index.json so the canvas can auto-discover plugins during local development.
                const indexPath = join(publicDir, "index.json");
                let list = [];
                try {
                    const parsed = JSON.parse(await readFile(indexPath, "utf8"));
                    if (Array.isArray(parsed)) list = parsed;
                } catch {
                    // Create a new manifest when none exists.
                }
                const entry = `/plugins/${name}.js`;
                if (!list.includes(entry)) {
                    list.push(entry);
                    await writeFile(indexPath, JSON.stringify(list, null, 2) + "\n");
                }
                console.log(`[${name}] synced → web/public/plugins/${name}.js`);
            });
        },
    };

    const options = {
        entryPoints: [entry],
        outfile: join(distDir, `${name}.js`),
        bundle: true,
        format: "esm",
        platform: "browser",
        target: "es2020",
        // Automatic JSX delegates to this SDK's jsx-runtime, which uses host React.
        jsx: "automatic",
        jsxImportSource: "@infinite-canvas/plugin-sdk",
        loader: { ".js": "jsx", ".jsx": "jsx", ".ts": "ts", ".tsx": "tsx", ".css": "text" },
        // The host provides singleton React, so plugins do not bundle React; https:// dependencies are externalized by esbuild.
        external: ["react", "react-dom"],
        minify: !watch,
        plugins: [syncToPublic, ...(overrides.plugins ?? [])],
        ...overrides.esbuild,
    };

    if (watch) {
        const ctx = await context(options);
        await ctx.watch();
        console.log(`[${name}] watching src/ ...`);
    } else {
        await build(options);
        console.log(`[${name}] built → dist/${name}.js`);
    }
}
