// Plugin template: copy this directory, change id/name/type, then implement your node.
// This demo node edits text, follows the theme, reads upstream nodes, and creates derived nodes via canvas operations.
import { definePlugin, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasNodeContentProps } from "@infinite-canvas/plugin-sdk";

function TemplateContent({ ctx }: CanvasNodeContentProps) {
    const [editing, setEditing] = useState(false);
    const content = ctx.node.metadata?.content || "";

    // Read text content from connected upstream nodes to demonstrate ctx.getUpstream.
    const upstreamText = ctx
        .getUpstream()
        .map((node) => node.metadata?.content)
        .filter(Boolean)
        .join("\n");

    // Create and connect a derived text node to demonstrate ctx.applyOps.
    const spawnBelow = () => {
        const id = `template-${ctx.node.id}-${ctx.getNodes().length}`;
        ctx.applyOps([
            { type: "add_node", id, nodeType: "text", title: "Derived node", x: ctx.node.position.x, y: ctx.node.position.y + ctx.node.height + 40, metadata: { content, status: "success" } },
            { type: "connect_nodes", fromNodeId: ctx.node.id, toNodeId: id },
        ]);
    };

    const btn = { padding: "4px 10px", borderRadius: 8, border: `1px solid ${ctx.theme.node.stroke}`, background: ctx.theme.toolbar.panel, color: ctx.theme.node.text, cursor: "pointer", fontSize: 12 } as const;

    return (
        // data-canvas-no-zoom + stopPropagation keep controls from triggering canvas drag/zoom.
        <div data-canvas-no-zoom onMouseDown={(e) => e.stopPropagation()} style={{ height: "100%", width: "100%", display: "flex", flexDirection: "column", gap: 8, padding: 12, boxSizing: "border-box", color: ctx.theme.node.text }}>
            <div style={{ display: "flex", gap: 6 }}>
                <button type="button" style={btn} onClick={() => setEditing((v) => !v)}>
                    {editing ? "Done" : "Edit"}
                </button>
                <button type="button" style={btn} onClick={spawnBelow}>
                    Derive text
                </button>
            </div>
            {editing ? (
                <textarea autoFocus value={content} placeholder="Enter content…" onChange={(e) => ctx.updateMetadata({ content: e.target.value })} onWheel={(e) => e.stopPropagation()} style={{ flex: 1, resize: "none", border: "none", outline: "none", background: "transparent", color: ctx.theme.node.text, fontSize: 14, lineHeight: 1.5 }} />
            ) : (
                <div onWheel={(e) => e.stopPropagation()} style={{ flex: 1, overflow: "auto", whiteSpace: "pre-wrap", fontSize: 14, lineHeight: 1.5 }}>
                    {content || upstreamText || <span style={{ color: ctx.theme.node.placeholder }}>Click Edit to enter text, or connect an upstream text node</span>}
                </div>
            )}
        </div>
    );
}

export default definePlugin({
    id: "template", // Change to your unique kebab-case ID.
    name: "Template Node",
    version: "1.0.0",
    description: "Starter plugin template: customize this node.",
    nodes: [
        {
            type: "template:node", // Recommended format: "<id>:<name>"; globally unique.
            title: "Template",
            icon: "✨",
            description: "Starter example node",
            defaultSize: { width: 280, height: 200 },
            defaultMetadata: { content: "" },
            minimapColor: "#8b5cf6",
            // Expose text when consumed as an upstream input; remove this if the node should not provide a resource.
            resource: (node) => ({ kind: "text", text: node.metadata?.content }),
            Content: TemplateContent,
        },
    ],
});
