// Central build for official plugins: build all plugins and generate the manifest in one process.
// Plugin directories do not install dependencies independently; SDK dependencies resolve from this directory's node_modules.
// CI (publish-plugins.yml) force-pushes dist/ to the plugins-dist branch, which the frontend loads through jsDelivr.
// For local verification, run `npm install && npm run build`, then copy/serve the output from a loopback-only local path.
import { build } from "esbuild";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = join(root, "dist");
const nodeModules = join(root, "node_modules");

// Official plugin registry. Add new official plugins here.
// Versions come from each plugin's package.json as the single source of truth and should remain
// aligned with definePlugin({ version }) in source so manifest and bundle versions do not drift.
const OFFICIAL = [
    { id: "markdown", dir: "markdown", name: "Markdown Node", description: "Edit and render Markdown on the canvas", icon: "📝" },
    { id: "svg", dir: "svg", name: "SVG Node", description: "Render SVG on a transparent background and accept SVG source from upstream text nodes", icon: "🔷" },
    { id: "html", dir: "html", name: "HTML Node", description: "Render HTML in a sandboxed iframe with {{input}} injection from upstream text", icon: "🌐" },
    { id: "panorama", dir: "panorama", name: "3D Panorama Node", description: "View 360° equirectangular panoramas and consume upstream image nodes", icon: "🧭" },
    { id: "sticky-note", dir: "sticky-note", name: "Sticky Note Node", description: "A draggable sticky note with custom colors and double-click editing", icon: "📌" },
];

// Read package.json version as the manifest's single source of truth.
async function readPluginVersion(dir) {
    const pkg = JSON.parse(await readFile(join(root, "..", dir, "package.json"), "utf8"));
    if (!pkg.version) throw new Error(`Plugin ${dir} package.json is missing version`);
    return pkg.version;
}

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

for (const plugin of OFFICIAL) {
    await build({
        entryPoints: [join(root, "..", plugin.dir, "src", "index.tsx")],
        outfile: join(outDir, `${plugin.id}.js`),
        bundle: true,
        format: "esm",
        platform: "browser",
        target: "es2020",
        // Automatic JSX uses the SDK jsx-runtime, which delegates to host React; React stays external.
        jsx: "automatic",
        jsxImportSource: "@infinite-canvas/plugin-sdk",
        loader: { ".ts": "ts", ".tsx": "tsx", ".css": "text" },
        external: ["react", "react-dom"],
        minify: true,
        nodePaths: [nodeModules],
    });
    console.log(`built ${plugin.id}.js`);
}

const manifest = {
    // Manifest schema version. `entry` is a bundle filename relative to this manifest and is resolved by the frontend.
    version: 1,
    plugins: await Promise.all(
        OFFICIAL.map(async (plugin) => ({
            id: plugin.id,
            name: plugin.name,
            version: await readPluginVersion(plugin.dir),
            description: plugin.description,
            icon: plugin.icon,
            entry: `${plugin.id}.js`,
        })),
    ),
};
await writeFile(join(outDir, "official-plugins.json"), JSON.stringify(manifest, null, 4) + "\n");
console.log(`wrote official-plugins.json (${OFFICIAL.length} plugins) → dist/`);
