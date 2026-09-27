import type { AiConfig } from "@/stores/use-config-store";
import type { UploadedImage } from "@/services/image-storage";

export type StoryCharacter = { id: string; name: string; aliases: string[]; role: string; description: string; prompt: string };
export type StoryScene = { id: string; title: string; sourceText: string; characterIds: string[]; prompt: string };
export type StoryPlan = { title: string; characters: StoryCharacter[]; scenes: StoryScene[] };
export type StoryTask = {
    id: string;
    kind: "character" | "scene";
    entityId: string;
    status: "pending" | "running" | "succeeded" | "failed" | "blocked";
    image?: UploadedImage;
    error?: string;
};
export type StoryWorkflow = {
    id: string;
    source: string;
    style: string;
    status: "analyzing" | "running" | "paused" | "completed" | "attention";
    settings: Pick<AiConfig, "textModel" | "imageModel" | "size" | "quality" | "background" | "reasoningEffort">;
    plan?: StoryPlan;
    rawPlan?: string;
    error?: string;
    tasks: StoryTask[];
    origin: { x: number; y: number };
};
