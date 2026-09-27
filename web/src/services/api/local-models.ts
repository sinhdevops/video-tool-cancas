import { assertLoopbackUrl } from "@/lib/network-policy";

export type LocalModelInfo = { id: string; name: string; installed: boolean; steps: number; supportsEdit: boolean; vramNote: string };
export type LocalModelStatus = { data: LocalModelInfo[]; comfyReady: boolean; busy: boolean; devices: Array<{ name: string; vram_total: number; vram_free: number }> };

export async function fetchLocalModels(baseUrl: string, token: string, signal?: AbortSignal): Promise<LocalModelStatus> {
    const url = new URL(assertLoopbackUrl(baseUrl.trim(), "Local model pipeline"));
    if (url.username || url.password || url.search || url.hash) throw new Error("Invalid local pipeline URL.");
    const response = await fetch(`${url.toString().replace(/\/$/, "").replace(/\/v1$/, "")}/v1/models`, { headers: { Authorization: `Bearer ${token.trim()}` }, signal });
    if (!response.ok) throw new Error(response.status === 401 ? "Invalid local pipeline token." : `Local pipeline returned HTTP ${response.status}.`);
    const result = await response.json();
    if (!Array.isArray(result.data) || typeof result.comfyReady !== "boolean" || !Array.isArray(result.devices) || result.data.some((model: LocalModelInfo) => !model || typeof model.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(model.id) || typeof model.name !== "string" || typeof model.installed !== "boolean")) throw new Error("This endpoint is not an Infinite Canvas local model pipeline.");
    return result;
}
