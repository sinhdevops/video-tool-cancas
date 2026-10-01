import { useEffect, useMemo, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import { nanoid } from "nanoid";
import i18n from "@/i18n";
import { analyzeStory, parseStoryPlan } from "@/services/api/story-analysis";
import { requestEdit, requestGeneration } from "@/services/api/image";
import { getImageBlob, imageToDataUrl, resolveImageUrl, uploadImage } from "@/services/image-storage";
import { flushCanvasStore, readSavedCanvasProject, useCanvasStore } from "@/stores/canvas/use-canvas-store";
import { isLocalImageModel, modelMatchesCapability, useConfigStore, useEffectiveConfig } from "@/stores/use-config-store";
import { projectStoryGraph, storyDependencies, storyPrompt } from "@/lib/canvas/story-workflow";
import type { CanvasConnection, CanvasNodeData } from "@/types/canvas";
import type { ProjectCharacterReference, StoryPlan, StoryWorkflow } from "@/types/story-workflow";
import type { ReferenceImage } from "@/types/image";

type Options = {
    projectId: string;
    nodesRef: RefObject<CanvasNodeData[]>;
    connectionsRef: RefObject<CanvasConnection[]>;
    setNodes: Dispatch<SetStateAction<CanvasNodeData[]>>;
    setConnections: Dispatch<SetStateAction<CanvasConnection[]>>;
};

async function restoreTaskImages(workflow: StoryWorkflow) {
    const characterReferences = workflow.characterReferences || [];
    for (const task of workflow.tasks) {
        if (task.status === "running") { task.status = "failed"; task.error = i18n.t("story.interrupted"); }
        const character = task.kind === "character" ? workflow.plan?.characters.find((item) => item.id === task.entityId) : undefined;
        const suppliedReference = character?.referenceId ? characterReferences.find((item) => item.id === character.referenceId) : undefined;
        const image = task.image || suppliedReference?.image;
        if (image?.storageKey && await getImageBlob(image.storageKey)) {
            task.image = image;
            task.image.url = await resolveImageUrl(image.storageKey, image.url);
            if (suppliedReference && image.storageKey === suppliedReference.image.storageKey) {
                task.status = "succeeded";
                task.imageOrigin = "provided";
                task.error = undefined;
            }
        } else {
            task.image = undefined;
            if (task.status === "succeeded") { task.status = "failed"; task.error = i18n.t("story.missingImage"); }
        }
    }
}

export function useStoryWorkflow({ projectId, nodesRef, connectionsRef, setNodes, setConnections }: Options) {
    const workflow = useCanvasStore((state) => state.projects.find((item) => item.id === projectId)?.storyWorkflow);
    const characterReferences = useCanvasStore((state) => state.projects.find((item) => item.id === projectId)?.characterReferences || []);
    const config = useEffectiveConfig();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const session = useMemo(() => ({ active: true, controller: null as AbortController | null }), [projectId]);
    useEffect(() => {
        session.active = true;
        setBusy(false);
        setError("");
        return () => { session.active = false; session.controller?.abort(); };
    }, [session]);

    async function save(next: StoryWorkflow) {
        const project = useCanvasStore.getState().openProject(projectId);
        if (!project) throw new Error(i18n.t("story.projectMissing"));
        const graph = projectStoryGraph(next, session.active ? nodesRef.current : project.nodes, session.active ? connectionsRef.current : project.connections);
        if (session.active) {
            nodesRef.current = graph.nodes;
            connectionsRef.current = graph.connections;
            setNodes(graph.nodes);
            setConnections(graph.connections);
        }
        useCanvasStore.getState().updateProject(projectId, { ...graph, storyWorkflow: structuredClone(next) });
        await flushCanvasStore();
    }

    async function execute(initial: StoryWorkflow, analyze = false) {
        if (session.controller) return;
        setError("");
        if (!navigator.locks) { setError(i18n.t("story.lockUnavailable")); return; }
        const controller = new AbortController();
        session.controller = controller;
        setBusy(true);
        const current = structuredClone(initial);
        current.characterReferences ||= [];
        try {
            if (current.plan) parseStoryPlan(JSON.stringify(current.plan), current.source, false, current.characterReferences, false);
            await navigator.locks.request("infinite-canvas:story-workflow", { ifAvailable: true }, async (lock) => {
                if (!lock) throw new Error(i18n.t("story.busyElsewhere"));
                const saved = await readSavedCanvasProject(projectId);
                if (saved?.storyWorkflow && JSON.stringify(saved.storyWorkflow) !== JSON.stringify(workflow)) throw new Error(i18n.t("story.stale"));
                const settings = { ...config, ...current.settings, model: current.settings.imageModel, count: "1", additionalImageModels: [], systemPrompt: "" };
                const ready = useConfigStore.getState().isAiConfigReady;
                if (isLocalImageModel(settings, settings.imageModel) || !modelMatchesCapability(settings, settings.imageModel, "image") || !ready(settings, settings.imageModel) || (analyze && (!modelMatchesCapability(settings, settings.textModel, "text") || !ready(settings, settings.textModel)))) throw new Error(i18n.t("story.configure"));
                try {
                    controller.signal.throwIfAborted();
                    current.error = undefined;
                    if (analyze) {
                        current.characterReferences = await Promise.all(current.characterReferences.map(async (reference) => {
                            const blob = reference.image.storageKey ? await getImageBlob(reference.image.storageKey) : null;
                            if (!blob) throw new Error(i18n.t("story.missingImage"));
                            return { ...reference, image: { ...reference.image, url: await resolveImageUrl(reference.image.storageKey, reference.image.url) } };
                        }));
                        current.status = "analyzing";
                        await save(current);
                        current.rawPlan = await analyzeStory(settings, current.source, current.style, current.characterReferences, controller.signal);
                        controller.signal.throwIfAborted();
                        current.plan = parseStoryPlan(current.rawPlan, current.source, true, current.characterReferences);
                        current.tasks = [
                            ...current.plan.characters.map((item) => {
                                const reference = current.characterReferences.find((candidate) => candidate.id === item.referenceId);
                                return { id: `${current.id}:character:${item.id}`, entityId: item.id, kind: "character" as const, status: reference ? "succeeded" as const : "pending" as const, ...(reference ? { image: reference.image, imageOrigin: "provided" as const } : {}) };
                            }),
                            ...current.plan.scenes.map((item) => ({ id: `${current.id}:scene:${item.id}`, entityId: item.id, kind: "scene" as const, status: "pending" as const })),
                        ];
                        current.status = "review";
                        await save(current);
                        return;
                    }
                    if (!current.plan) throw new Error(i18n.t("story.invalidPlan"));
                    if (current.status === "review") return;
                    current.plan = parseStoryPlan(JSON.stringify(current.plan), current.source, false, current.characterReferences, false);
                    const expected = [...current.plan.characters.map((item) => ({ kind: "character", id: item.id })), ...current.plan.scenes.map((item) => ({ kind: "scene", id: item.id }))];
                    if (current.tasks.length !== expected.length || expected.some((item, index) => current.tasks[index].entityId !== item.id || current.tasks[index].kind !== item.kind || current.tasks[index].id !== `${current.id}:${item.kind}:${item.id}`)) throw new Error(i18n.t("story.invalidPlan"));
                    // Reloaded in-flight requests are uncertain and require an explicit retry.
                    await restoreTaskImages(current);
                    current.status = "running";
                    await save(current);
                    for (const task of current.tasks) {
                        controller.signal.throwIfAborted();
                        if (task.status !== "pending" && task.status !== "blocked") continue;
                        const dependencies = storyDependencies(current, task);
                        if (dependencies.some((item) => item.status !== "succeeded" || !item.image)) {
                            task.status = "blocked";
                            await save(current);
                            continue;
                        }
                        task.status = "running";
                        task.error = undefined;
                        await save(current);
                        try {
                            const references: ReferenceImage[] = [];
                            for (const dependency of dependencies) {
                                const image = dependency.image!;
                                const character = current.plan.characters.find((item) => item.id === dependency.entityId)!;
                                references.push({ id: dependency.id, name: character.name, type: image.mimeType, storageKey: image.storageKey, dataUrl: await imageToDataUrl(image, { signal: controller.signal }) });
                            }
                            controller.signal.throwIfAborted();
                            const prompt = storyPrompt(current, task);
                            const result = references.length ? await requestEdit(settings, prompt, references, { signal: controller.signal }) : await requestGeneration(settings, prompt, { signal: controller.signal });
                            if (!result[0]) throw new Error(i18n.t("story.noImage"));
                            const image = await uploadImage(result[0].dataUrl, { signal: controller.signal });
                            if (!image.storageKey) throw new Error(i18n.t("story.missingImage"));
                            task.image = image;
                            task.imageOrigin = "generated";
                            task.status = "succeeded";
                        } catch (cause) {
                            task.status = "failed";
                            task.error = controller.signal.aborted ? i18n.t("story.interrupted") : cause instanceof Error ? cause.message : String(cause);
                        }
                        // Persistence failures stop the run; never advance on an unsaved reference.
                        await save(current);
                    }
                    controller.signal.throwIfAborted();
                    current.status = current.tasks.every((task) => task.status === "succeeded") ? "completed" : "attention";
                    await save(current);
                } catch (cause) {
                    const detail = controller.signal.aborted ? i18n.t("story.interrupted") : cause instanceof Error ? cause.message : String(cause);
                    current.status = controller.signal.aborted ? "paused" : "attention";
                    current.error = detail;
                    current.tasks.forEach((task) => { if (task.status === "running") { task.status = "failed"; task.error = detail; } });
                    try { await save(current); } catch { /* Keep the in-memory checkpoint and expose the persistence error. */ }
                    throw cause;
                }
            });
        } catch (cause) {
            const detail = controller.signal.aborted ? i18n.t("story.interrupted") : cause instanceof Error ? cause.message : String(cause);
            if (session.active) setError(detail);
        } finally {
            session.controller = null;
            if (session.active) setBusy(false);
        }
    }

    function start(source: string, style: string, textModel: string, imageModel: string) {
        if (!source.trim() || workflow || session.controller) return;
        const project = useCanvasStore.getState().openProject(projectId);
        const characterReferences: ProjectCharacterReference[] = project?.characterReferences || [];
        const x = nodesRef.current.reduce((right, node) => Math.max(right, node.position.x + node.width), -100) + 100;
        return execute({ id: nanoid(), source: source.trim(), style: style.trim(), characterReferences, tasks: [], status: "analyzing", origin: { x, y: 0 }, settings: { textModel, imageModel, size: config.size, quality: config.quality, background: config.background, reasoningEffort: config.reasoningEffort } }, true);
    }

    function resume() {
        if (workflow && workflow.status !== "review") return execute(workflow, !workflow.plan);
    }

    function approvePlan(plan: StoryPlan, style = workflow?.style || "") {
        if (!workflow || workflow.status !== "review" || session.controller) return;
        try {
            const references = workflow.characterReferences || [];
            const validated = parseStoryPlan(JSON.stringify(plan), workflow.source, true, references, false);
            const tasks = [
                ...validated.characters.map((character) => {
                    const reference = references.find((candidate) => candidate.id === character.referenceId);
                    const existing = workflow.tasks.find((task) => task.kind === "character" && task.entityId === character.id);
                    return reference
                        ? { id: `${workflow.id}:character:${character.id}`, entityId: character.id, kind: "character" as const, status: "succeeded" as const, image: reference.image, imageOrigin: "provided" as const }
                        : { id: `${workflow.id}:character:${character.id}`, entityId: character.id, kind: "character" as const, status: "pending" as const, ...(existing?.image && existing.imageOrigin === "generated" ? { image: existing.image, imageOrigin: existing.imageOrigin } : {}) };
                }),
                ...validated.scenes.map((scene) => ({ id: `${workflow.id}:scene:${scene.id}`, entityId: scene.id, kind: "scene" as const, status: "pending" as const })),
            ];
            void execute({ ...workflow, plan: validated, style, tasks, status: "paused" });
        } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    }

    function retry(taskId: string, prompt: string, description?: string, characterIds?: string[]) {
        if (!workflow?.plan || session.controller) return;
        const next = structuredClone(workflow);
        if (!next.plan) return;
        const task = next.tasks.find((item) => item.id === taskId);
        if (!task) return;
        const entity = task.kind === "character" ? next.plan.characters.find((item) => item.id === task.entityId) : next.plan.scenes.find((item) => item.id === task.entityId);
        if (!entity) return;
        entity.prompt = prompt.trim() || entity.prompt;
        if ("description" in entity && description?.trim()) entity.description = description.trim();
        if ("characterIds" in entity && characterIds) entity.characterIds = characterIds;
        task.status = "pending";
        task.error = undefined;
        // Regenerating a character invalidates every dependent scene, including successful ones.
        next.tasks.filter((item) => storyDependencies(next, item).some((dependency) => dependency.id === task.id)).forEach((item) => { item.status = "pending"; item.error = undefined; });
        return execute(next);
    }

    async function acceptPlan(raw: string) {
        if (!workflow || workflow.plan || session.controller) return;
        try {
            const references = workflow.characterReferences || [];
            const plan = parseStoryPlan(raw, workflow.source, true, references);
            const next = { ...workflow, plan, rawPlan: raw, status: "review" as const, tasks: [
                ...plan.characters.map((item) => {
                    const reference = references.find((candidate) => candidate.id === item.referenceId);
                    return { id: `${workflow.id}:character:${item.id}`, entityId: item.id, kind: "character" as const, status: reference ? "succeeded" as const : "pending" as const, ...(reference ? { image: reference.image, imageOrigin: "provided" as const } : {}) };
                }),
                ...plan.scenes.map((item) => ({ id: `${workflow.id}:scene:${item.id}`, entityId: item.id, kind: "scene" as const, status: "pending" as const })),
            ] };
            await save(next);
        } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
    }

    async function restoreGraph() {
        if (!workflow?.plan || session.controller) return;
        const controller = new AbortController();
        session.controller = controller;
        setBusy(true);
        setError("");
        try {
            if (!navigator.locks) throw new Error(i18n.t("story.lockUnavailable"));
            await navigator.locks.request("infinite-canvas:story-workflow", { ifAvailable: true }, async (lock) => {
                if (!lock) throw new Error(i18n.t("story.busyElsewhere"));
                const saved = await readSavedCanvasProject(projectId);
                if (saved?.storyWorkflow && JSON.stringify(saved.storyWorkflow) !== JSON.stringify(workflow)) throw new Error(i18n.t("story.stale"));
                const next = structuredClone(workflow);
                await restoreTaskImages(next);
                next.status = next.tasks.every((task) => task.status === "succeeded") ? "completed" : next.tasks.some((task) => task.status === "failed") ? "attention" : "paused";
                controller.signal.throwIfAborted();
                await save(next);
            });
        } catch (cause) {
            if (session.active) setError(cause instanceof Error ? cause.message : String(cause));
        } finally {
            session.controller = null;
            if (session.active) setBusy(false);
        }
    }

    return { workflow, characterReferences, busy, error, config, start, resume, approvePlan, retry, acceptPlan, restoreGraph, pause: () => session.controller?.abort() };
}
