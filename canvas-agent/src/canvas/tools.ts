import { toolInputSchemas, toolNames, type ToolName } from "./schemas.js";
import type { CanvasNode, CanvasSnapshot } from "./types.js";

/** Check whether the supplied name is a registered canvas tool. */
export function isToolName(name: unknown): name is ToolName {
    return typeof name === "string" && toolNames.includes(name as ToolName);
}

/** Validate and parse call arguments by tool name. */
export function parseToolInput(name: ToolName, input: unknown) {
    return toolInputSchemas[name].parse(input ?? {});
}

/** Compact the canvas snapshot to avoid returning excessively long node content to the Agent. */
export function compactCanvasState(state: CanvasSnapshot | null) {
    if (!state) throw new Error("No canvas is currently connected");
    return { ...state, nodes: (state.nodes || []).map(compactNode) };
}

/** Compact metadata content for a single canvas node. */
export function compactNode(node: CanvasNode) {
    const metadata = { ...(node.metadata || {}) };
    if (typeof metadata.content === "string" && metadata.content.length > 240) metadata.content = `${metadata.content.slice(0, 120)}...`;
    return { id: node.id, type: node.type, title: node.title, position: node.position, width: node.width, height: node.height, metadata };
}

/** Calculate the default horizontal position for a new node to the right of the current canvas. */
export function nextCanvasX(state: CanvasSnapshot | null) {
    const nodes = state?.nodes || [];
    return nodes.length ? Math.max(...nodes.map((node) => node.position.x + node.width)) + 80 : 0;
}

