// Sticky-note node: a display-only note that can be dragged, double-clicked to edit, and recolored.
// It does not expose a resource or create derived nodes.
import { definePlugin, useEffect, useRef, useState } from "@infinite-canvas/plugin-sdk";
import type { CanvasNodeContentProps } from "@infinite-canvas/plugin-sdk";

// Preset note colors plus a custom color picker.
const PRESET_COLORS = ["#fde68a", "#fca5a5", "#fdba74", "#a7f3d0", "#bfdbfe", "#ddd6fe", "#f9a8d4", "#e7e5e4"];
const DEFAULT_COLOR = PRESET_COLORS[0];

function StickyNoteContent({ ctx }: CanvasNodeContentProps) {
    const [editing, setEditing] = useState(false);
    const [paletteOpen, setPaletteOpen] = useState(false);
    // Local preview color while picking; rerender locally instead of writing every change to the host store.
    const [draftColor, setDraftColor] = useState<string | null>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const commitTimerRef = useRef<number | null>(null);

    // pluginColor is a plugin-defined metadata field and is read as unknown.
    const committedColor = (ctx.node.metadata?.pluginColor as string | undefined) || DEFAULT_COLOR;
    const color = draftColor ?? committedColor;
    const content = (ctx.node.metadata?.content as string | undefined) || "";

    // Clicking outside the note exits editing and closes the palette.
    // Listen during pointerdown capture because the host calls preventDefault on pointerdown,
    // which suppresses compatibility mousedown events. Capture also runs before host stopPropagation.
    useEffect(() => {
        if (!editing && !paletteOpen) return;
        const onDocDown = (e: PointerEvent) => {
            if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
                setEditing(false);
                setPaletteOpen(false);
            }
        };
        document.addEventListener("pointerdown", onDocDown, true);
        return () => document.removeEventListener("pointerdown", onDocDown, true);
    }, [editing, paletteOpen]);

    const pickColor = (next: string) => ctx.updateMetadata({ pluginColor: next });

    // Native color pickers emit frequent changes while dragging. Repeated updateMetadata calls
    // would rebuild host state, rerender the canvas, and persist every step, so preview locally
    // and throttle commits to the host.
    const previewColor = (next: string) => {
        setDraftColor(next);
        if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
        commitTimerRef.current = window.setTimeout(() => {
            commitTimerRef.current = null;
            pickColor(next);
        }, 150);
    };

    // Immediate commit for preset selection or picker close; clear any pending throttled update.
    const commitColor = (next: string) => {
        if (commitTimerRef.current) {
            clearTimeout(commitTimerRef.current);
            commitTimerRef.current = null;
        }
        setDraftColor(next);
        pickColor(next);
    };

    useEffect(() => () => {
        if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
    }, []);

    // When the committed host color changes, clear the local preview and trust store state.
    // During picker dragging committedColor stays stable, so draftColor remains visible.
    useEffect(() => {
        setDraftColor(null);
    }, [committedColor]);

    // Stop propagation on controls to avoid starting node drag or double-click editing.
    const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();

    return (
        <div
            ref={rootRef}
            data-canvas-no-zoom
            style={{ position: "relative", height: "100%", width: "100%", display: "flex", flexDirection: "column", background: color, borderRadius: 16, padding: 14, boxSizing: "border-box", cursor: editing ? "text" : "move", boxShadow: "inset 0 1px 0 rgba(255,255,255,.45)" }}
            onDoubleClick={(e) => {
                e.stopPropagation();
                setEditing(true);
            }}
        >
            {/* Top-right color dot opens preset and custom color controls. */}
            <div style={{ position: "absolute", top: 8, right: 8, zIndex: 5 }} onMouseDown={stop} onDoubleClick={stop}>
                <button
                    type="button"
                    title="Choose color"
                    onClick={() => setPaletteOpen((v) => !v)}
                    style={{ width: 22, height: 22, borderRadius: "50%", border: "2px solid rgba(0,0,0,.25)", background: color, cursor: "pointer", padding: 0, boxShadow: "0 1px 3px rgba(0,0,0,.2)" }}
                />
                {paletteOpen ? (
                    <div style={{ position: "absolute", top: 28, right: 0, display: "grid", gridTemplateColumns: "repeat(4, 20px)", gap: 6, padding: 8, borderRadius: 12, background: "#fff", boxShadow: "0 8px 24px rgba(0,0,0,.18)" }}>
                        {PRESET_COLORS.map((c) => (
                            <button
                                key={c}
                                type="button"
                                title={c}
                                onClick={() => {
                                    commitColor(c);
                                    setPaletteOpen(false);
                                }}
                                style={{ width: 20, height: 20, borderRadius: "50%", border: c === color ? "2px solid #1c1917" : "2px solid rgba(0,0,0,.12)", background: c, cursor: "pointer", padding: 0 }}
                            />
                        ))}
                        {/* Custom color: preview locally while dragging, throttle commits, and commit immediately on blur. */}
                        <label title="Custom color" style={{ position: "relative", width: 20, height: 20, borderRadius: "50%", cursor: "pointer", background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)", border: "2px solid rgba(0,0,0,.12)", boxSizing: "border-box" }}>
                            <input type="color" value={color} onChange={(e) => previewColor(e.target.value)} onBlur={(e) => commitColor(e.target.value)} style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", height: "100%", border: "none", padding: 0, cursor: "pointer" }} />
                        </label>
                    </div>
                ) : null}
            </div>

            {/* Content area: double-click to edit; otherwise drag anywhere to move the node. */}
            {editing ? (
                <textarea
                    autoFocus
                    value={content}
                    placeholder="Enter note text… (click elsewhere or press Esc to finish)"
                    onChange={(e) => ctx.updateMetadata({ content: e.target.value })}
                    onBlur={() => setEditing(false)}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            e.stopPropagation();
                            setEditing(false);
                        }
                    }}
                    onMouseDown={stop}
                    onPointerDown={stop}
                    onWheel={stop}
                    style={{ flex: 1, width: "100%", resize: "none", border: "none", outline: "none", background: "transparent", color: "#1c1917", fontSize: 15, lineHeight: 1.5, fontFamily: "inherit" }}
                />
            ) : (
                <div style={{ flex: 1, whiteSpace: "pre-wrap", overflow: "hidden", color: content ? "#1c1917" : "rgba(28,25,23,.45)", fontSize: 15, lineHeight: 1.5, userSelect: "none", paddingRight: 22 }}>{content || "Double-click to edit note"}</div>
            )}
        </div>
    );
}

export default definePlugin({
    id: "sticky-note",
    name: "Sticky Note Node",
    version: "1.1.0",
    description: "A draggable sticky note with custom colors and double-click editing",
    nodes: [
        {
            type: "sticky-note:note",
            title: "Sticky Note",
            icon: "📌",
            description: "Colored sticky note",
            defaultSize: { width: 240, height: 200 },
            defaultMetadata: { content: "", pluginColor: DEFAULT_COLOR },
            minimapColor: "#f59e0b",
            // Display-only note: do not open the lower generation panel.
            hidePanel: true,
            Content: StickyNoteContent,
        },
    ],
});
