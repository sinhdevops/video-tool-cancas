/** Function type used by the Agent to broadcast events to the web client. */
export type AgentEmit = (type: string, payload: unknown) => void;

/** Attachment uploaded with the current Agent message. */
export type AgentAttachment = { id?: string; name?: string; type?: string; size?: number; width?: number; height?: number; dataUrl?: string };

/** Attachment information required to display a user message in history. */
export type AgentAttachmentDisplay = { id: string; name: string; type?: string; size?: number; width?: number; height?: number; url: string };

/** Canvas asset referenced by a user message. */
export type AgentCanvasReference = { nodeId: string; label: string; title: string; kind: "image" | "video" | "audio" | "text"; previewUrl?: string; text?: string };

/** Codex Skill invoked by a user message. */
export type AgentSkillReference = { name: string; path: string; displayName?: string };

/** User-message display metadata stored independently from native Codex thread history. */
export type AgentMessageMetadata = { attachments?: AgentAttachmentDisplay[]; canvasReferences?: AgentCanvasReference[]; skill?: AgentSkillReference };

/** Codex file, command, and network permission mode. */
export type AgentPermissionMode = "request" | "automatic" | "full";

