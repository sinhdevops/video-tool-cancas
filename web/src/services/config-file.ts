import { saveAs } from "file-saver";

import i18n from "@/i18n";
import { createModelChannel, defaultConfig, defaultWebdavSyncConfig, modelOptionsFromChannels, normalizeModelOptionValue, useConfigStore, type AiConfig, type WebdavSyncConfig } from "@/stores/use-config-store";
import { isAllowedOutboundUrl, isLoopbackUrl } from "@/lib/network-policy";
import { usePromptSourceStore, type PromptSourceSchedule } from "@/stores/use-prompt-source-store";
import type { PromptSource } from "@/services/api/prompt-source-presets";

type AppConfigFile = {
    app: "infinite-canvas";
    version: 1;
    exportedAt: string;
    config: AiConfig;
    webdav: WebdavSyncConfig;
    promptSources: {
        sources: PromptSource[];
        schedule: PromptSourceSchedule;
    };
};

export function exportAppConfig() {
    const { config, webdav } = useConfigStore.getState();
    const { sources, schedule } = usePromptSourceStore.getState();
    const exportConfig = {
        ...config,
        channels: config.channels.map(({ connectionStatus: _status, connectionError: _error, ...channel }) => channel),
    };
    const data: AppConfigFile = { app: "infinite-canvas", version: 1, exportedAt: new Date().toISOString(), config: exportConfig, webdav, promptSources: { sources, schedule } };
    saveAs(new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" }), "infinite-canvas-config.json");
}

export async function importAppConfig(file: File) {
    let data: AppConfigFile;
    try {
        data = JSON.parse(await file.text()) as AppConfigFile;
    } catch {
        throw new Error(i18n.t("config.invalidFile"));
    }
    if (data.app !== "infinite-canvas" || data.version !== 1 || !data.config || !data.webdav || !data.promptSources) throw new Error(i18n.t("config.invalidFile"));
    const channels = (data.config.channels || []).map((channel) => createModelChannel({ ...channel, connectionStatus: "unchecked", connectionError: undefined })).filter((channel) => isAllowedOutboundUrl(channel.baseUrl));
    const safeChannels = channels.length ? channels : defaultConfig.channels;
    const config = { ...defaultConfig, ...data.config, apiFormat: "openai" as const, channels: safeChannels, models: modelOptionsFromChannels(safeChannels) };
    config.imageModel = normalizeModelOptionValue(config.imageModel, safeChannels) || defaultConfig.imageModel;
    config.videoModel = normalizeModelOptionValue(config.videoModel, safeChannels) || defaultConfig.videoModel;
    config.textModel = normalizeModelOptionValue(config.textModel, safeChannels) || defaultConfig.textModel;
    config.promptModel = normalizeModelOptionValue(config.promptModel || config.textModel, safeChannels) || defaultConfig.textModel;
    config.audioModel = normalizeModelOptionValue(config.audioModel, safeChannels) || defaultConfig.audioModel;
    config.promptProvider = config.promptProvider === "api" ? "api" : "codex";
    config.flowboardUrl = isLoopbackUrl(config.flowboardUrl || defaultConfig.flowboardUrl) ? config.flowboardUrl || defaultConfig.flowboardUrl : defaultConfig.flowboardUrl;
    config.flowboardProjectId = typeof config.flowboardProjectId === "string" ? config.flowboardProjectId.trim() : "";
    const webdav = data.webdav?.url && isLoopbackUrl(data.webdav.url) ? data.webdav : defaultWebdavSyncConfig;
    useConfigStore.setState({ config, webdav });
    usePromptSourceStore.setState({ sources: data.promptSources.sources.filter((source) => isLoopbackUrl(source.url)), schedule: { intervalMinutes: 0, lastFetchedAt: "" } });
}
