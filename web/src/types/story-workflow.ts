import type { AiConfig } from "@/stores/use-config-store";
import type { UploadedImage } from "@/services/image-storage";

export type StoryCharacter = { id: string; name: string; aliases: string[]; role: string; description: string; prompt: string; referenceId?: string | null };
export type StoryDialogueLine = { speakerId: string; text: string };
export type StoryScene = { id: string; order: number; title: string; sourceText: string; characterIds: string[]; durationSeconds: number; dialogue: StoryDialogueLine[]; prompt: string };
export type StoryPlan = { title: string; characters: StoryCharacter[]; scenes: StoryScene[] };
export type ProjectCharacterReference = { id: string; name: string; role: "main" | "supporting"; description: string; image: UploadedImage };
export type StoryTask = {
    id: string;
    kind: "character" | "scene";
    entityId: string;
    status: "pending" | "running" | "succeeded" | "failed" | "blocked" | "interrupted";
    imageOrigin?: "provided" | "generated";
    image?: UploadedImage;
    error?: string;
};
export type StoryWorkflow = {
    id: string;
    source: string;
    style: string;
    status: "analyzing" | "review" | "running" | "paused" | "completed" | "attention";
    settings: Pick<AiConfig, "textModel" | "imageModel" | "size" | "quality" | "background" | "reasoningEffort">;
    characterReferences: ProjectCharacterReference[];
    plan?: StoryPlan;
    rawPlan?: string;
    error?: string;
    tasks: StoryTask[];
    origin: { x: number; y: number };
};
