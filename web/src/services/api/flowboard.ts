import { nanoid } from "nanoid";

import i18n from "@/i18n";
import { dataUrlToFile, readFileAsDataUrl } from "@/lib/image-utils";
import { assertLoopbackUrl } from "@/lib/network-policy";
import { imageToDataUrl } from "@/services/image-storage";
import type { AiConfig } from "@/stores/use-config-store";
import type { ReferenceImage } from "@/types/image";

const FLOWBOARD_BRIDGE_BOARD = "Infinite Canvas Bridge";
const flowText = (key: string, options?: Record<string, unknown>) => i18n.t(`flowboardErrors.${key}`, options);

type FlowboardHealth = { ok?: boolean; extension_connected?: boolean };
type FlowboardProject = { flow_project_id?: string | null; source?: string };
type FlowboardRequest = {
    id: number;
    status: "queued" | "running" | "done" | "failed" | "timeout" | "canceled";
    error?: string | null;
    result?: { media_ids?: Array<string | null>; media_entries?: Array<{ media_id?: string }>; partial_error?: string | null };
};
type FlowboardTaskReference = { endpoint: string; boardId: number; requestId: number };

export type FlowboardStatus = { connected: boolean; extensionConnected: boolean; projectId: string };
export type FlowboardVideoTaskState = { status: "pending" } | { status: "completed"; blob: Blob } | { status: "failed"; error: string };

export async function getFlowboardStatus(config: Pick<AiConfig, "flowboardUrl">): Promise<FlowboardStatus> {
    const endpoint = flowboardEndpoint(config.flowboardUrl);
    const [health, project] = await Promise.all([
        flowboardJson<FlowboardHealth>(endpoint, "/api/health"),
        flowboardJson<FlowboardProject>(endpoint, "/api/flow/projects/pinned"),
    ]);
    return { connected: Boolean(health.ok), extensionConnected: Boolean(health.extension_connected), projectId: project.flow_project_id || "" };
}

export async function setFlowboardProject(config: Pick<AiConfig, "flowboardUrl">, projectId: string) {
    const endpoint = flowboardEndpoint(config.flowboardUrl);
    return await flowboardJson<FlowboardProject>(endpoint, "/api/flow/projects/pinned", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ flow_project_id: projectId.trim() || null }),
    });
}

export async function requestFlowboardImageGeneration(config: AiConfig, prompt: string, options?: { signal?: AbortSignal }) {
    return await generateFlowboardImages(config, prompt, [], options?.signal);
}

export async function requestFlowboardImageEdit(config: AiConfig, prompt: string, references: ReferenceImage[], options?: { signal?: AbortSignal }) {
    if (!references.length) throw new Error(flowText("imageReferenceRequired"));
    return await generateFlowboardImages(config, prompt, references, options?.signal, true);
}

export async function createFlowboardVideoTask(config: AiConfig, prompt: string, references: ReferenceImage[], options?: { signal?: AbortSignal; videos?: unknown[]; audios?: unknown[] }) {
    if (options?.videos?.length || options?.audios?.length) throw new Error(flowText("videoUnsupportedReferences"));
    if (references.length > 1) throw new Error(flowText("videoOneImage"));
    const source = references[0];
    if (!source) throw new Error(flowText("videoReferenceRequired"));
    const { endpoint, boardId, projectId } = await ensureFlowboardProject(config);
    const uploaded = await uploadFlowboardImage(endpoint, projectId, source, options?.signal);
    const node = await createFlowboardNode(endpoint, boardId, "video", prompt, options?.signal);
    const request = await createFlowboardRequest(endpoint, node.id, "gen_video", {
        prompt,
        project_id: projectId,
        start_media_id: uploaded.media_id,
        aspect_ratio: flowVideoAspect(config.size),
        video_quality: "fast",
    }, options?.signal);
    return { id: JSON.stringify({ endpoint, boardId, requestId: request.id } satisfies FlowboardTaskReference), provider: "flowboard" as const, model: config.model || config.videoModel };
}

export async function pollFlowboardVideoTask(taskId: string, signal?: AbortSignal): Promise<FlowboardVideoTaskState> {
    const task = parseFlowboardTaskReference(taskId);
    if (!task) {
        return { status: "failed", error: flowText("taskInvalid") };
    }
    if (signal?.aborted) {
        await cancelFlowboardRequest(task.endpoint, task.requestId);
        throw new DOMException("Aborted", "AbortError");
    }
    let state: FlowboardRequest;
    try {
        state = await getFlowboardRequest(task.endpoint, task.requestId, signal);
    } catch (error) {
        if (signal?.aborted) await cancelFlowboardRequest(task.endpoint, task.requestId);
        throw error;
    }
    if (state.status === "queued" || state.status === "running") return { status: "pending" };
    if (state.status !== "done") return { status: "failed", error: formatFlowboardError(state.error || flowText("taskFailed", { status: state.status })) };
    const mediaId = flowboardMediaIds(state)[0];
    if (!mediaId) return { status: "failed", error: state.result?.partial_error || flowText("noVideo") };
    const blob = await flowboardBlob(task.endpoint, `/media/${encodeURIComponent(mediaId)}`, signal);
    return { status: "completed", blob };
}

export async function cancelFlowboardVideoTask(taskId: string) {
    const task = parseFlowboardTaskReference(taskId);
    if (task) await cancelFlowboardRequest(task.endpoint, task.requestId);
}

async function generateFlowboardImages(config: AiConfig, prompt: string, references: ReferenceImage[], signal?: AbortSignal, edit = false) {
    const { endpoint, boardId, projectId } = await ensureFlowboardProject(config);
    const uploaded = await Promise.all(references.map((reference) => uploadFlowboardImage(endpoint, projectId, reference, signal)));
    const count = Math.max(1, Math.min(15, Math.floor(Math.abs(Number(config.count)) || 1)));
    const images: Array<{ id: string; dataUrl: string }> = [];
    let remaining = count;
    while (remaining > 0) {
        const variantCount = edit ? 1 : Math.min(4, remaining);
        const node = await createFlowboardNode(endpoint, boardId, "image", prompt, signal);
        const request = await createFlowboardRequest(endpoint, node.id, edit ? "edit_image" : "gen_image", {
            prompt,
            project_id: projectId,
            aspect_ratio: flowImageAspect(config.size),
            image_model: "GEM_PIX_2",
            variant_count: variantCount,
            ...(edit ? { source_media_id: uploaded[0]?.media_id, ref_media_ids: uploaded.slice(1).map((item) => item.media_id) } : { ref_media_ids: uploaded.map((item) => item.media_id) }),
        }, signal);
        const result = await waitForFlowboardRequest(endpoint, request.id, signal);
        const ids = flowboardMediaIds(result);
        if (!ids.length) throw new Error(result.error || result.result?.partial_error || flowText("noImage"));
        const batch = await Promise.all(ids.map(async (mediaId) => {
            const blob = await flowboardBlob(endpoint, `/media/${encodeURIComponent(mediaId)}`, signal);
            const file = new File([blob], `${mediaId}.png`, { type: blob.type || "image/png" });
            return { id: nanoid(), dataUrl: await readFileAsDataUrl(file) };
        }));
        images.push(...batch);
        remaining -= edit ? 1 : variantCount;
    }
    return images;
}

async function ensureFlowboardProject(config: AiConfig) {
    const endpoint = flowboardEndpoint(config.flowboardUrl);
    if (config.flowboardProjectId.trim()) {
        await flowboardJson(endpoint, "/api/flow/projects/pinned", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ flow_project_id: config.flowboardProjectId.trim() }),
        });
    }
    const boards = await flowboardJson<Array<{ id: number; name: string }>>(endpoint, "/api/boards");
    let board = boards.find((item) => item.name === FLOWBOARD_BRIDGE_BOARD);
    if (!board) board = await flowboardJson(endpoint, "/api/boards", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: FLOWBOARD_BRIDGE_BOARD }) });
    if (!board?.id) throw new Error(flowText("boardCreateFailed"));
    const project = await flowboardJson<FlowboardProject>(endpoint, `/api/boards/${board.id}/project`, { method: "POST" });
    if (!project.flow_project_id) throw new Error(flowText("projectMissing"));
    return { endpoint, boardId: board.id, projectId: project.flow_project_id };
}

async function uploadFlowboardImage(endpoint: string, projectId: string, reference: ReferenceImage, signal?: AbortSignal) {
    const dataUrl = await imageToDataUrl(reference);
    const file = dataUrlToFile({ ...reference, dataUrl });
    const body = new FormData();
    body.set("project_id", projectId);
    body.set("file", file);
    return await flowboardJson<{ media_id: string }>(endpoint, "/api/upload", { method: "POST", body, signal });
}

async function createFlowboardNode(endpoint: string, boardId: number, type: "image" | "video", prompt: string, signal?: AbortSignal) {
    return await flowboardJson<{ id: number }>(endpoint, "/api/nodes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ board_id: boardId, type, data: { prompt } }),
        signal,
    });
}

async function createFlowboardRequest(endpoint: string, nodeId: number, type: string, params: Record<string, unknown>, signal?: AbortSignal) {
    return await flowboardJson<{ id: number }>(endpoint, "/api/requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ node_id: nodeId, type, params }),
        signal,
    });
}

async function waitForFlowboardRequest(endpoint: string, requestId: number, signal?: AbortSignal) {
    while (true) {
        if (signal?.aborted) {
            await flowboardJson(endpoint, `/api/requests/${requestId}/cancel`, { method: "POST" }).catch(() => undefined);
            throw new DOMException("Aborted", "AbortError");
        }
        let request: FlowboardRequest;
        try {
            request = await getFlowboardRequest(endpoint, requestId, signal);
        } catch (error) {
            if (signal?.aborted) await cancelFlowboardRequest(endpoint, requestId);
            throw error;
        }
        if (request.status === "done") return request;
        if (request.status === "failed" || request.status === "timeout" || request.status === "canceled") throw new Error(formatFlowboardError(request.error || request.result?.partial_error || `Google Flow request ${request.status}.`));
        try {
            await delay(1200, signal);
        } catch (error) {
            if (signal?.aborted) await cancelFlowboardRequest(endpoint, requestId);
            throw error;
        }
    }
}

function formatFlowboardError(error: string) {
    return error.includes("NO_INJECTION_RESULT") ? flowText("noInjectionResult") : error;
}

async function cancelFlowboardRequest(endpoint: string, requestId: number) {
    await flowboardJson(endpoint, `/api/requests/${requestId}/cancel`, { method: "POST" }).catch(() => undefined);
}

function parseFlowboardTaskReference(taskId: string) {
    try {
        const value = JSON.parse(taskId) as Partial<FlowboardTaskReference>;
        if (!Number.isInteger(value.boardId) || !Number.isInteger(value.requestId) || typeof value.endpoint !== "string" || !value.endpoint.trim()) return null;
        return { endpoint: flowboardEndpoint(value.endpoint), boardId: value.boardId as number, requestId: value.requestId as number };
    } catch {
        return null;
    }
}

async function getFlowboardRequest(endpoint: string, requestId: number, signal?: AbortSignal) {
    return await flowboardJson<FlowboardRequest>(endpoint, `/api/requests/${requestId}`, { signal });
}

function flowboardMediaIds(request: FlowboardRequest) {
    const ids = request.result?.media_ids?.filter((id): id is string => Boolean(id)) || [];
    return ids.length ? ids : (request.result?.media_entries || []).map((entry) => entry.media_id).filter((id): id is string => Boolean(id));
}

async function flowboardBlob(endpoint: string, path: string, signal?: AbortSignal) {
    const response = await fetch(`${endpoint}${path}`, { signal });
    if (!response.ok) throw new Error(flowText("mediaDownloadFailed", { status: response.status }));
    return await response.blob();
}

async function flowboardJson<T = unknown>(endpoint: string, path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${endpoint}${path}`, init);
    const data = await response.json().catch(() => ({})) as T & { detail?: unknown; error?: string };
    if (!response.ok) {
        const detailValue = data.detail;
        const detail = typeof detailValue === "string" ? detailValue : detailValue && typeof detailValue === "object" ? String((detailValue as Record<string, unknown>).message || (detailValue as Record<string, unknown>).error || "") : data.error || "";
        throw new Error(detail || flowText("agentRequestFailed", { status: response.status }));
    }
    return data;
}

function flowboardEndpoint(value: string) {
    return assertLoopbackUrl((value || "http://127.0.0.1:8434").trim().replace(/\/$/, ""), "Flowboard Agent");
}

function flowImageAspect(value: string) {
    const ratio = aspectNumber(value);
    if (ratio >= 0.9 && ratio <= 1.1) return "IMAGE_ASPECT_RATIO_SQUARE";
    return ratio > 1 ? "IMAGE_ASPECT_RATIO_LANDSCAPE" : "IMAGE_ASPECT_RATIO_PORTRAIT";
}

function flowVideoAspect(value: string) {
    return aspectNumber(value) < 1 ? "VIDEO_ASPECT_RATIO_PORTRAIT" : "VIDEO_ASPECT_RATIO_LANDSCAPE";
}

function aspectNumber(value: string) {
    const ratio = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(value.trim());
    if (ratio) return Number(ratio[1]) / Number(ratio[2]);
    const dimensions = /^(\d+)x(\d+)$/i.exec(value.trim());
    if (dimensions) return Number(dimensions[1]) / Number(dimensions[2]);
    return 1;
}

function delay(ms: number, signal?: AbortSignal) {
    if (signal?.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
    return new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
            signal?.removeEventListener("abort", abort);
            resolve();
        }, ms);
        const abort = () => {
            clearTimeout(timer);
            signal?.removeEventListener("abort", abort);
            reject(new DOMException("Aborted", "AbortError"));
        };
        signal?.addEventListener("abort", abort, { once: true });
    });
}
