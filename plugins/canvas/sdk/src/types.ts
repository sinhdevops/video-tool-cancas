// Public contract types for Infinite Canvas plugins.
//
// This is the plugin-author-facing subset of the public API. It is self-contained and does
// not depend on the host application's internal `@/` modules, so independently built plugin
// packages can import it directly and retain full TypeScript support.
//
// Source of truth: the host `web/src/types/canvas-plugin.ts` and its referenced types.
// This file is the public mirror. When the host contract changes, update this file so the
// structures remain compatible; byte-for-byte identity is not required.

import type { ComponentType, ReactNode } from "react";

// ---------------------------------------------------------------------------
// Canvas geometry and node data
// ---------------------------------------------------------------------------

export type Position = { x: number; y: number };

export type ViewportTransform = { x: number; y: number; k: number };

// Built-in node types. Plugin nodes should use "<pluginId>:<name>"; arbitrary strings remain allowed for extensibility.
export type CanvasBuiltinNodeType = "image" | "text" | "config" | "video" | "audio" | "group";
export type CanvasNodeTypeId = CanvasBuiltinNodeType | (string & {});

export type CanvasNodeStatus = "idle" | "success" | "loading" | "error";
export type CanvasGenerationMode = "text" | "image" | "video" | "audio";
export type CanvasImageGenerationType = "generation" | "edit";

// Node metadata is a flat bag of optional fields. Plugins may write custom fields directly; content conventionally goes in `content`.
export type CanvasNodeMetadata = {
    content?: string;
    composerContent?: string;
    prompt?: string;
    status?: CanvasNodeStatus;
    errorDetails?: string;
    fontSize?: number;
    generationMode?: CanvasGenerationMode;
    generationType?: CanvasImageGenerationType;
    model?: string;
    size?: string;
    quality?: string;
    count?: number;
    seconds?: string;
    vquality?: string;
    generateAudio?: string;
    watermark?: string;
    audioVoice?: string;
    audioFormat?: string;
    audioSpeed?: string;
    audioInstructions?: string;
    references?: string[];
    naturalWidth?: number;
    naturalHeight?: number;
    freeResize?: boolean;
    isBatchRoot?: boolean;
    batchRootId?: string;
    batchChildIds?: string[];
    batchUsesReferenceImages?: boolean;
    primaryImageId?: string;
    imageBatchExpanded?: boolean;
    storageKey?: string;
    mimeType?: string;
    bytes?: number;
    durationMs?: number;
    groupId?: string;
    // Plugins may write arbitrary custom fields.
    [key: string]: unknown;
};

export type CanvasNodeData = {
    id: string;
    type: CanvasNodeTypeId;
    title: string;
    position: Position;
    width: number;
    height: number;
    metadata?: CanvasNodeMetadata;
};

export type CanvasConnection = {
    id: string;
    fromNodeId: string;
    toNodeId: string;
};

// ---------------------------------------------------------------------------
// Theme tokens used to keep plugin UI aligned with the canvas light/dark theme
// ---------------------------------------------------------------------------

export type CanvasTheme = {
    canvas: {
        background: string;
        dot: string;
        line: string;
        selectionStroke: string;
        selectionFill: string;
    };
    node: {
        label: string;
        fill: string;
        panel: string;
        stroke: string;
        activeStroke: string;
        placeholder: string;
        text: string;
        muted: string;
        faint: string;
    };
    toolbar: {
        panel: string;
        border: string;
        item: string;
        itemHover: string;
        activeBg: string;
        activeText: string;
    };
};

// ---------------------------------------------------------------------------
// Canvas operations (ctx.applyOps): the same canvas-operation capability level as the AI Agent
// ---------------------------------------------------------------------------

export type CanvasAgentOp =
    | { type: "add_node"; id?: string; nodeType?: CanvasNodeTypeId; title?: string; position?: { x: number; y: number }; x?: number; y?: number; width?: number; height?: number; metadata?: CanvasNodeMetadata }
    | { type: "update_node"; id: string; patch?: Partial<CanvasNodeData>; metadata?: CanvasNodeMetadata }
    | { type: "delete_node"; id?: string; ids?: string[]; nodeType?: CanvasNodeTypeId }
    | { type: "delete_connections"; id?: string; ids?: string[]; all?: boolean }
    | { type: "connect_nodes"; id?: string; fromNodeId: string; toNodeId: string }
    | { type: "set_viewport"; viewport: ViewportTransform }
    | { type: "select_nodes"; ids: string[] }
    | { type: "run_generation"; nodeId: string; mode?: CanvasGenerationMode; prompt?: string };

// ---------------------------------------------------------------------------
// Resources: what a plugin node exposes when consumed as an upstream input
// ---------------------------------------------------------------------------

export type CanvasResourceKind = "image" | "video" | "audio" | "text";
export type CanvasNodeResource = { kind: CanvasResourceKind; text?: string; url?: string };

// ---------------------------------------------------------------------------
// AI generation: plugins reuse host model/key configuration for image, video, text, and audio generation.
//
// Plugins do not receive API keys or raw model configuration; the host injects these capabilities.
// Plugins may prepend their own prompt/system text without the host needing to know about it.
// If host AI configuration is unavailable, the host throws and prompts the user to configure it;
// plugins can handle that with try/catch.
// ---------------------------------------------------------------------------

// Common generation options; `references` contains reference images for image-to-image or image-to-video generation.
export type GenerateOptions = {
    signal?: AbortSignal;
    references?: string[];
    model?: string; // Explicit model value from ai.listModels; defaults to the host's current selection.
};

export type GenerateImageOptions = GenerateOptions & {
    count?: number; // Requested image count; the host clamps it to the selected model's limit.
    size?: string; // e.g. "1024x1024" or "auto"; defaults to the host's current configuration.
};

export type GenerateImageResult = {
    // Generated image Data URLs, ready for direct use as <img src> values or Three.js textures.
    images: string[];
};

export type GenerateVideoOptions = GenerateOptions & {
    size?: string;
    seconds?: string;
};

export type GenerateVideoResult = {
    url: string; // Accessible video URL.
    mimeType: string;
    width?: number;
    height?: number;
    durationMs?: number;
};

export type GenerateTextOptions = {
    signal?: AbortSignal;
    model?: string;
    system?: string; // Additional system prompt appended after the host system prompt.
    onDelta?: (text: string) => void; // Streaming delta callback.
};

export type GenerateTextResult = {
    text: string;
};

// Model option: pass `value` back to generateXxx({ model }); `label` is for display.
export type ModelCapability = "image" | "video" | "text" | "audio";
export type ModelOption = { value: string; label: string };

// Host-provided AI generation capabilities exposed on ctx.ai and available to every plugin.
export type CanvasPluginAi = {
    generateImage: (prompt: string, options?: GenerateImageOptions) => Promise<GenerateImageResult>;
    generateVideo: (prompt: string, options?: GenerateVideoOptions) => Promise<GenerateVideoResult>;
    generateText: (prompt: string, options?: GenerateTextOptions) => Promise<GenerateTextResult>;
    // List configured models for a capability; omit the capability to return all models.
    listModels: (capability?: ModelCapability) => ModelOption[];
    // Return the currently selected default model value for a capability.
    defaultModel: (capability: ModelCapability) => string;
};

// ---------------------------------------------------------------------------
// Node context: injected into every node render; this is the core plugin-to-canvas interface.
// ---------------------------------------------------------------------------

export type PluginStorage = {
    get: <T = unknown>(key: string) => Promise<T | null>;
    set: (key: string, value: unknown) => Promise<void>;
    remove: (key: string) => Promise<void>;
};

export type CanvasNodeContext = {
    // Node-local data.
    node: CanvasNodeData;
    theme: CanvasTheme;
    scale: number;
    isSelected: boolean; // Whether this node is currently selected, e.g. to enable iframe interaction.
    updateMetadata: (patch: CanvasNodeMetadata) => void;
    updateNode: (patch: Partial<Pick<CanvasNodeData, "title" | "width" | "height">>) => void;
    // Graph access.
    getNode: (id: string) => CanvasNodeData | null;
    getNodes: () => CanvasNodeData[];
    getConnections: () => CanvasConnection[];
    getUpstream: () => CanvasNodeData[];
    getDownstream: () => CanvasNodeData[];
    // Canvas operations using the same operation set as the Agent.
    applyOps: (ops: CanvasAgentOp[]) => void;
    // Node-to-node and plugin-to-plugin communication.
    emit: (event: string, payload?: unknown) => void;
    on: (event: string, handler: (payload: unknown) => void) => () => void;
    // AI generation capabilities reusing the host model configuration.
    ai: CanvasPluginAi;
    // Open or close the custom Panel below this node; the node definition must provide a Panel.
    openPanel: () => void;
    closePanel: () => void;
    // Plugin-private persistence namespaced by plugin ID.
    storage: PluginStorage;
};

// ---------------------------------------------------------------------------
// Node definition shared by built-in and plugin nodes.
// ---------------------------------------------------------------------------

export type CanvasNodeToolbarItem = {
    id: string;
    title: string;
    label: string;
    icon: ReactNode;
    onClick: () => void;
    active?: boolean;
    danger?: boolean;
};

export type CanvasNodeContentProps = { ctx: CanvasNodeContext };
export type CanvasNodePanelProps = { ctx: CanvasNodeContext; onClose: () => void };

// Reuse the host's built-in generation panel used by image/video/text nodes, including
// model selection, settings, prompt library, and run/stop state. Declaring this gives the
// plugin the full generation experience without implementing a custom panel.
export type CanvasBuiltinPanelConfig = {
    mode: "image" | "video" | "text" | "audio"; // Generation mode; controls available models and settings.
    // Fixed prefix automatically prepended to the user's prompt before model submission.
    promptPrefix?: string;
    // When true (default), write generated output back to this node's metadata.content; otherwise create downstream nodes.
    writeBackToSelf?: boolean;
};

export type CanvasNodeDefinition = {
    type: string; // Recommended format: "<pluginId>:<name>"; must be globally unique.
    title: string;
    icon: ReactNode; // Emoji string or any ReactNode.
    description?: string;
    defaultSize: { width: number; height: number };
    defaultMetadata?: CanvasNodeMetadata;
    minimapColor?: string;
    showInCreateMenu?: boolean; // Defaults to true.
    hasSourceHandle?: boolean; // Right-side output handle; defaults to true.
    hidePanel?: boolean; // When true, clicking/creating the node does not open a lower panel; useful for display-only nodes.
    // When true, the node card background/border is transparent so content blends into the canvas; selection outline remains visible.
    transparentBackground?: boolean;
    autoOpenPanel?: boolean; // When true, clicking the node automatically opens its custom Panel.
    // Reuse the host's built-in generation panel. If both this and Panel are provided, Panel takes precedence.
    useBuiltinPanel?: CanvasBuiltinPanelConfig;
    // When true, the host adds an Interaction ⇄ Move toggle and uses metadata.interactive to control pointer events.
    // The default Move state lets pointer input pass through so dragging moves the whole node.
    // Interaction mode enables internal click/drag behavior such as panorama rotation or iframe controls.
    interactionToggle?: boolean;
    // Used with interactionToggle: returning true forces interactive content, e.g. while editing.
    // In that state the interactive flag is ignored, controls remain enabled, and the move/interaction toggle is hidden.
    forceInteractive?: (node: CanvasNodeData) => boolean;
    keepAspectRatio?: (node: CanvasNodeData) => boolean;
    resource?: (node: CanvasNodeData) => CanvasNodeResource | null;
    // Rendering.
    Content?: ComponentType<CanvasNodeContentProps>;
    Panel?: ComponentType<CanvasNodePanelProps>; // Custom panel rendered below the node.
    toolbar?: (ctx: CanvasNodeContext) => CanvasNodeToolbarItem[];
    onDoubleClick?: (ctx: CanvasNodeContext) => boolean; // Return true to indicate the event was handled.
};

// ---------------------------------------------------------------------------
// Plugin runtime and plugin package
// ---------------------------------------------------------------------------

// Application capabilities available during plugin setup.
export type CanvasPluginApp = {
    version: string;
    emit: (event: string, payload?: unknown) => void;
    on: (event: string, handler: (payload: unknown) => void) => () => void;
    // Inject plugin CSS and return a cleanup function; a matching key replaces the previous style.
    injectCSS: (css: string, key?: string) => () => void;
};

// Host-provided runtime for factory-style plugins, including the host React instance to avoid duplicate React copies.
export type PluginRuntime = CanvasPluginApp & {
    React: typeof import("react");
    jsx: typeof import("react").createElement;
    Fragment: typeof import("react").Fragment;
};

// Plugin package, exported either as an object or a factory that returns one.
export type CanvasPlugin = {
    id: string; // Unique kebab-case identifier.
    name: string;
    version: string;
    description?: string;
    minAppVersion?: string;
    css?: string; // Plugin CSS automatically injected on enable and removed on unload/disable.
    nodes: CanvasNodeDefinition[];
    setup?: (app: CanvasPluginApp) => void | (() => void);
};

export type CanvasPluginFactory = (runtime: PluginRuntime) => CanvasPlugin;
