// HTML node rendered in a sandboxed iframe. {{input}} is replaced with upstream text-node content.
// Preview interaction is managed by the host so dragging anywhere on the node can move it.
// Edit/Preview and Interaction controls live in the floating toolbar; state is stored in metadata.
import { definePlugin, useMemo, useRef, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasNodeContentProps } from "@infinite-canvas/plugin-sdk";

// Editor line height/font size must match the line-number gutter exactly.
const EDITOR_FONT = 12;
const EDITOR_LINE = 20;

function HtmlEditor({ ctx, value }: { ctx: CanvasNodeContentProps["ctx"]; value: string }) {
    const gutterRef = useRef<HTMLDivElement>(null);
    // Count lines from newlines, with a minimum of one; recompute when value changes.
    const lineCount = useMemo(() => Math.max(1, value.split("\n").length), [value]);
    const [scrollTop, setScrollTop] = useState(0);

    const codeStyle = { fontFamily: "monospace", fontSize: EDITOR_FONT, lineHeight: `${EDITOR_LINE}px`, boxSizing: "border-box" } as const;

    return (
        <div data-canvas-no-zoom style={{ height: "100%", width: "100%", display: "flex", overflow: "hidden", borderRadius: 16, background: ctx.theme.node.fill }} onMouseDown={(e) => e.stopPropagation()}>
            {/* Line-number gutter follows textarea scroll and is not independently scrollable. */}
            <div
                ref={gutterRef}
                aria-hidden
                style={{
                    ...codeStyle,
                    flex: "0 0 auto",
                    padding: "16px 8px 16px 12px",
                    textAlign: "right",
                    color: ctx.theme.node.placeholder,
                    background: `${ctx.theme.toolbar.panel}66`,
                    borderRight: `1px solid ${ctx.theme.node.stroke}`,
                    overflow: "hidden",
                    userSelect: "none",
                    whiteSpace: "pre",
                }}
            >
                {/* Negative margin shifts the whole gutter with scrollTop to stay aligned with the textarea. */}
                <div style={{ transform: `translateY(${-scrollTop}px)` }}>
                    {Array.from({ length: lineCount }, (_, i) => (
                        <div key={i}>{i + 1}</div>
                    ))}
                </div>
            </div>
            <textarea
                autoFocus
                value={value}
                placeholder="<div>Hello, {{input}}</div>"
                spellCheck={false}
                wrap="off"
                onChange={(e) => ctx.updateMetadata({ content: e.target.value })}
                onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
                onMouseDown={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                style={{ ...codeStyle, flex: "1 1 auto", minWidth: 0, height: "100%", resize: "none", background: "transparent", padding: "16px 16px 16px 12px", outline: "none", border: "none", color: ctx.theme.node.text, whiteSpace: "pre", overflow: "auto" }}
            />
        </div>
    );
}

function HtmlContent({ ctx }: CanvasNodeContentProps) {
    const value = ctx.node.metadata?.content || "";
    const editing = Boolean(ctx.node.metadata?.editing);
    const upstreamText = useMemo(
        () =>
            ctx
                .getUpstream()
                .map((node) => node.metadata?.content)
                .filter(Boolean)
                .join("\n"),
        [ctx],
    );
    const html = value.replace(/\{\{\s*input\s*\}\}/g, upstreamText);

    if (editing) {
        return <HtmlEditor ctx={ctx} value={value} />;
    }

    if (!value) {
        return (
            <div style={{ height: "100%", width: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, color: ctx.theme.node.placeholder }}>
                <span style={{ fontSize: 26 }}>{"</>"}</span>
                <span style={{ fontSize: 13 }}>Select the node and click ✎ Edit HTML in the toolbar</span>
            </div>
        );
    }

    // Preview iframe interaction is controlled by the host Interaction ⇄ Move toggle.
    // data-canvas-no-zoom keeps scrolling inside the page instead of zooming the canvas.
    return (
        <div data-canvas-no-zoom style={{ position: "relative", height: "100%", width: "100%" }}>
            <iframe
                title="html-preview"
                sandbox="allow-scripts allow-forms"
                srcDoc={html}
                style={{ height: "100%", width: "100%", border: 0, borderRadius: 16, background: "#fff", display: "block" }}
            />
        </div>
    );
}

export default definePlugin({
    id: "html",
    name: "HTML Node",
    version: "1.2.0",
    description: "Render HTML in a sandboxed iframe with {{input}} injection from upstream text",
    nodes: [
        {
            type: "html:render",
            title: "HTML",
            icon: "🌐",
            description: "Render sandboxed HTML",
            defaultSize: { width: 420, height: 320 },
            defaultMetadata: { content: "" },
            minimapColor: "#ec4899",
            hidePanel: true, // Display-only node: do not open the lower image-generation panel.
            // The host provides Interaction ⇄ Move; editing forces interaction and hides the toggle.
            interactionToggle: true,
            forceInteractive: (node) => Boolean(node.metadata?.editing),
            Content: HtmlContent,
            // Keep only the Edit/Preview toggle; the host injects interaction/move behavior.
            toolbar: (ctx) => {
                const editing = Boolean(ctx.node.metadata?.editing);
                return [
                    {
                        id: "html-toggle-edit",
                        title: editing ? "Preview rendered result" : "Edit HTML source",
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
