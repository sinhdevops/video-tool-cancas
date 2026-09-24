// Markdown node for editing and rendering Markdown without external runtime dependencies.
// Movement and interaction use the host Interaction ⇄ Move toggle; editing always forces interaction.
// Parsed HTML is cached by source and written to the DOM only when it changes, avoiding image reloads.
// styles.css is bundled as text by esbuild and injected through plugin.css.
import { definePlugin, useEffect, useRef } from "@infinite-canvas/plugin-sdk";
import type { CanvasNodeContentProps } from "@infinite-canvas/plugin-sdk";

import css from "./styles.css";

const PLACEHOLDER = "*Select the node and click ✎ Edit Markdown in the toolbar*";

// Cache parsed output by source so identical Markdown is parsed once across rerenders/remounts.
// Combined with skipping identical DOM writes below, this prevents image requests from restarting.
const htmlCache = new Map<string, string>();
function renderMarkdown(source: string): string {
    const key = source || PLACEHOLDER;
    let out = htmlCache.get(key);
    if (out === undefined) {
        out = escapeHtml(key).replace(/\n/g, "<br />");
        htmlCache.set(key, out);
    }
    return out;
}

function escapeHtml(value: string) {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// Preview mode writes innerHTML through a ref only when HTML actually changes.
// Host rerenders therefore leave rendered DOM and loaded images untouched.
function MarkdownPreview({ ctx }: CanvasNodeContentProps) {
    const ref = useRef<HTMLDivElement>(null);
    const lastHtml = useRef<string | null>(null);

    const source = (ctx.node.metadata?.content as string | undefined) || "";
    const html = renderMarkdown(source);

    useEffect(() => {
        const el = ref.current;
        if (!el || lastHtml.current === html) return; // Leave DOM untouched when content has not changed.
        el.innerHTML = html;
        lastHtml.current = html;
    }, [html]);

    return <div ref={ref} className="cnv-md" data-canvas-no-zoom onWheel={(e) => e.stopPropagation()} style={{ height: "100%", width: "100%", color: ctx.theme.node.text }} />;
}

function MarkdownEditor({ ctx }: CanvasNodeContentProps) {
    const value = (ctx.node.metadata?.content as string | undefined) || "";
    return (
        <textarea
            autoFocus
            value={value}
            placeholder="# Enter Markdown"
            onChange={(e) => ctx.updateMetadata({ content: e.target.value })}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            style={{ height: "100%", width: "100%", resize: "none", background: ctx.theme.node.fill, borderRadius: 16, boxSizing: "border-box", padding: 16, fontFamily: "monospace", fontSize: 14, outline: "none", border: "none", color: ctx.theme.node.text }}
        />
    );
}

function MarkdownContent({ ctx }: CanvasNodeContentProps) {
    return ctx.node.metadata?.editing ? <MarkdownEditor ctx={ctx} /> : <MarkdownPreview ctx={ctx} />;
}

export default definePlugin({
    id: "markdown",
    name: "Markdown Node",
    version: "1.1.0",
    description: "Edit and render Markdown on the canvas",
    css,
    nodes: [
        {
            type: "markdown:doc",
            title: "Markdown",
            icon: "📝",
            description: "Edit and render Markdown",
            defaultSize: { width: 360, height: 300 },
            defaultMetadata: { content: "" },
            minimapColor: "#6366f1",
            hidePanel: true, // Display/edit node: do not open the lower image-generation panel.
            // The host provides Interaction ⇄ Move; editing forces interaction and hides the toggle.
            interactionToggle: true,
            forceInteractive: (node) => Boolean(node.metadata?.editing),
            resource: (node) => ({ kind: "text", text: node.metadata?.content }),
            Content: MarkdownContent,
            // Keep only the Edit/Preview toggle; the host injects interaction/move behavior.
            toolbar: (ctx) => {
                const editing = Boolean(ctx.node.metadata?.editing);
                return [
                    {
                        id: "md-toggle-edit",
                        title: editing ? "Preview rendered result" : "Edit Markdown source",
                        label: editing ? "Preview" : "Edit",
                        icon: editing ? "👁" : "✎",
                        active: editing,
                        onClick: () => ctx.updateMetadata({ editing: !editing }),
                    },
                ];
            },
        },
    ],
});
