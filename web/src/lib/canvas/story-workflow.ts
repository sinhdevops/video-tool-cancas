import i18n from "@/i18n";
import { fitNodeSize } from "@/lib/canvas/canvas-node-size";
import { CanvasNodeType, type CanvasConnection, type CanvasNodeData } from "@/types/canvas";
import type { StoryTask, StoryWorkflow } from "@/types/story-workflow";

export function storyDependencies(workflow: StoryWorkflow, task: StoryTask) {
    if (task.kind === "character") return [];
    const scene = workflow.plan?.scenes.find((item) => item.id === task.entityId);
    return (scene?.characterIds || []).map((id) => workflow.tasks.find((item) => item.kind === "character" && item.entityId === id)!);
}

export function storyPrompt(workflow: StoryWorkflow, task: StoryTask) {
    const entity = task.kind === "character" ? workflow.plan?.characters.find((item) => item.id === task.entityId) : workflow.plan?.scenes.find((item) => item.id === task.entityId);
    const cast = storyDependencies(workflow, task).map((reference, index) => {
        const character = workflow.plan!.characters.find((item) => item.id === reference.entityId)!;
        const supplied = workflow.characterReferences.find((item) => item.id === character.referenceId);
        return [`Reference image ${index + 1}: ${character.name} (${character.id}). ${character.description}`, supplied?.description ? `User-provided identity notes: ${supplied.description}` : ""].filter(Boolean).join(" ");
    });
    return [workflow.style, entity && "description" in entity ? entity.description : "", entity && "sourceText" in entity ? `Story excerpt (context only, do not render as text): ${entity.sourceText}` : "", entity?.prompt, ...cast, cast.length ? "Preserve each referenced character's identity. Only include the listed cast; follow the scene's action and composition." : task.kind === "scene" ? "This is an establishing scene with no visible characters." : ""].filter(Boolean).join("\n\n");
}

export function projectStoryGraph(workflow: StoryWorkflow, nodes: CanvasNodeData[], connections: CanvasConnection[]) {
    if (!workflow.plan) return { nodes, connections };
    const managed: CanvasNodeData[] = [];
    const links: CanvasConnection[] = [];
    const existingNodes = new Map(nodes.map((node) => [node.id, node]));
    const sourceId = `${workflow.id}:source`;
    const add = (node: CanvasNodeData) => {
        const existing = existingNodes.get(node.id);
        managed.push({ ...node, position: existing?.position || node.position, metadata: { ...node.metadata, groupId: existing?.metadata?.groupId, ...(node.metadata?.storageKey && node.metadata.storageKey === existing?.metadata?.storageKey && existing.metadata.content ? { content: existing.metadata.content } : {}) } });
    };
    const link = (fromNodeId: string, toNodeId: string) => links.push({ id: `${fromNodeId}->${toNodeId}`, fromNodeId, toNodeId });
    add({ id: sourceId, type: CanvasNodeType.Text, title: workflow.plan.title, position: workflow.origin, width: 320, height: 240, metadata: { content: workflow.source, storyWorkflowId: workflow.id } });
    workflow.tasks.forEach((task) => {
        const isCharacter = task.kind === "character";
        const entities = isCharacter ? workflow.plan!.characters : workflow.plan!.scenes;
        const index = entities.findIndex((item) => item.id === task.entityId);
        const entity = entities[index];
        const title = "name" in entity ? entity.name : `${entity.order}. ${entity.title}`;
        const inputId = `${task.id}:prompt`;
        const x = workflow.origin.x + (isCharacter ? 420 : 1260);
        const y = workflow.origin.y + index * 420;
        const metadata = { storyWorkflowId: workflow.id, model: workflow.settings.imageModel };
        const sceneDetails = "order" in entity ? { storySceneNumber: entity.order, durationMs: entity.durationSeconds * 1000, storyDialogue: entity.dialogue } : {};
        add({ id: inputId, type: CanvasNodeType.Text, title, position: { x, y }, width: 300, height: 260, metadata: { ...metadata, ...sceneDetails, content: storyPrompt(workflow, task) } });
        const image = task.image;
        add({ id: task.id, type: CanvasNodeType.Image, title, position: { x: x + 350, y }, ...(image ? fitNodeSize(image.width, image.height, 320, 320) : { width: 320, height: 320 }),
            metadata: { ...metadata, content: image?.url, storageKey: image?.storageKey, naturalWidth: image?.width, naturalHeight: image?.height, bytes: image?.bytes, mimeType: image?.mimeType,
                ...sceneDetails,
                status: task.status === "succeeded" ? "success" : task.status === "running" ? "loading" : task.status === "failed" || task.status === "blocked" ? "error" : "idle",
                errorDetails: task.error || (task.status === "blocked" ? i18n.t("story.blockedHint") : undefined), prompt: storyPrompt(workflow, task), count: 1,
            } });
        link(sourceId, inputId);
        link(inputId, task.id);
        storyDependencies(workflow, task).forEach((reference) => link(reference.id, inputId));
    });
    const owned = new Set(managed.map((item) => item.id));
    const nextNodes = [...nodes.filter((item) => !owned.has(item.id)), ...managed];
    const existingPairs = new Set(links.map((item) => `${item.fromNodeId}->${item.toNodeId}`));
    // Incoming workflow edges are derived from the validated cast, not manual wiring.
    const nextConnections = [...connections.filter((item) => !owned.has(item.toNodeId) && !existingPairs.has(`${item.fromNodeId}->${item.toNodeId}`)), ...links];
    return { nodes: nextNodes, connections: nextConnections };
}
