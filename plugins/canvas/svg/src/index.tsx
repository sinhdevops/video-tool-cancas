// SVG node: edit and render SVG on a transparent background; use upstream text SVG source when local content is empty.
import { definePlugin, useEffect, useRef, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasNodeContentProps } from "@infinite-canvas/plugin-sdk";

function SvgContent({ ctx }: CanvasNodeContentProps) {
    const [editing, setEditing] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);

    const stored = ctx.node.metadata?.content as string | undefined;
    const upstream = ctx
        .getUpstream()
        .map((node) => node.metadata?.content)
        .find((text): text is string => typeof text === "string" && text.trim().startsWith("<svg"));
    const value = stored ?? "";
    const svg = value.trim() || upstream || "";

    // If local content is empty and upstream SVG exists, adopt the upstream source automatically.
    useEffect(() => {
        if (stored === undefined && upstream) ctx.updateMetadata({ content: upstream });
    }, [ctx, stored, upstream]);

    // Clicking outside exits editing. Use pointerdown capture because host preventDefault suppresses
    // compatibility mousedown events and capture runs before host stopPropagation.
    useEffect(() => {
        if (!editing) return;
        const onDocDown = (e: PointerEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) setEditing(false);
        };
        document.addEventListener("pointerdown", onDocDown, true);
        return () => document.removeEventListener("pointerdown", onDocDown, true);
    }, [editing]);

    // Stop propagation on controls to avoid starting node drag or double-click editing.
    const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

    const toggle = { position: "absolute", right: 8, top: 8, zIndex: 20, width: 32, height: 32, display: "grid", placeItems: "center", borderRadius: 8, border: `1px solid ${ctx.theme.node.stroke}`, background: `${ctx.theme.toolbar.panel}dd`, color: ctx.theme.node.text, cursor: "pointer" } as const;

    return (
        <div
            ref={rootRef}
            data-canvas-no-zoom
            style={{ position: "relative", height: "100%", width: "100%", display: "flex", flexDirection: "column", cursor: editing ? "text" : "move" }}
            onDoubleClick={(e) => {
                e.stopPropagation();
                setEditing(true);
            }}
        >
            <button type="button" style={toggle} onMouseDown={stop} onClick={() => setEditing((v) => !v)} title={editing ? "Preview" : "Edit source"}>
                {editing ? "👁" : "✎"}
            </button>
            {editing ? (
                <textarea
                    autoFocus
                    value={value}
                    placeholder="Paste SVG source, e.g. <svg …>…</svg>"
                    onChange={(e) => ctx.updateMetadata({ content: e.target.value })}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            e.stopPropagation();
                            setEditing(false);
                        }
                    }}
                    onMouseDown={stop}
                    onPointerDown={stop}
                    onWheel={stop}
                    style={{ height: "100%", width: "100%", resize: "none", background: ctx.theme.node.fill, borderRadius: 16, padding: 16, boxSizing: "border-box", fontFamily: "monospace", fontSize: 12, outline: "none", border: `1px solid ${ctx.theme.node.stroke}`, color: ctx.theme.node.text }}
                />
            ) : svg ? (
                // pointerEvents:none keeps the entire node draggable and lets double-click/drag hit the outer node.
                <div style={{ height: "100%", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 12, boxSizing: "border-box", pointerEvents: "none" }} dangerouslySetInnerHTML={{ __html: svg }} />
            ) : (
                <div style={{ height: "100%", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, boxSizing: "border-box", color: ctx.theme.node.placeholder, fontSize: 13, textAlign: "center", pointerEvents: "none" }}>Double-click to edit and paste SVG source</div>
            )}
        </div>
    );
}

export default definePlugin({
    id: "svg",
    name: "SVG Node",
    version: "1.1.0",
    description: "Render SVG vectors on a transparent background and accept SVG source from upstream text nodes",
    nodes: [
        {
            type: "svg:vector",
            title: "SVG",
            icon: "🔷",
            description: "Render SVG vector graphics",
            defaultSize: { width: 320, height: 320 },
            defaultMetadata: {},
            minimapColor: "#14b8a6",
            // Transparent background and border let vector graphics blend directly into the canvas.
            transparentBackground: true,
            Content: SvgContent,
        },
    ],
});
