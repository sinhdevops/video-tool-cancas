import type { CanvasPlugin, CanvasPluginFactory, PluginRuntime } from "./types";

// Identity helper that gives plugin objects or factories complete typing, completion, and validation.
// With automatic JSX, plugins normally use the object form without reading runtime directly:
//
//   export default definePlugin({ id, name, version, nodes: [...] })
//
// Factory form remains supported when runtime.version, emit, on, or related APIs are needed:
//
//   export default definePlugin((runtime) => ({ ... }))

export function definePlugin(plugin: CanvasPlugin): CanvasPlugin;
export function definePlugin(factory: CanvasPluginFactory): CanvasPluginFactory;
export function definePlugin(input: CanvasPlugin | CanvasPluginFactory): CanvasPlugin | CanvasPluginFactory {
    return input;
}

export type { PluginRuntime };
