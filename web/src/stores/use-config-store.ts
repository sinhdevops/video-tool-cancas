import { useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { nanoid } from "nanoid";

import i18n from "@/i18n";
import { assertAllowedOutboundUrl, assertLoopbackUrl, isAllowedOutboundUrl, isLoopbackUrl } from "@/lib/network-policy";
import { useAgentStore } from "@/stores/use-agent-store";

export type ApiCallFormat = "openai" | "gemini";
export type ModelCapability = "image" | "video" | "text" | "audio";
export type ReasoningEffort = "auto" | "low" | "medium" | "high" | "xhigh";
export type PromptSynthesisProvider = "codex" | "api";
export type ProviderConnectionStatus = "unchecked" | "connected" | "failed";
export type FlowboardConnectionStatus = { connected: boolean; extensionConnected: boolean; projectId: string };

export const FLOWBOARD_IMAGE_MODEL = "flowboard::nano-banana-pro";
export const FLOWBOARD_VIDEO_MODEL = "flowboard::veo-3.1-i2v";
export const CODEX_OAUTH_TEXT_MODEL = "codex::oauth";
export const CODEX_APP_IMAGE_MODEL = "codex::image-generation";

export type ChannelModel = {
    name: string;
    capability: ModelCapability;
    script?: string;
};

export type ModelChannel = {
    localPipeline?: boolean;
    id: string;
    name: string;
    baseUrl: string;
    apiKey: string;
    apiFormat: ApiCallFormat;
    models: ChannelModel[];
    connectionStatus?: ProviderConnectionStatus;
    connectionError?: string;
};

export type AiConfig = {
    additionalImageModels?: string[];
    localImageSize?: string;
    channelMode: "remote" | "local";
    baseUrl: string;
    apiKey: string;
    apiFormat: ApiCallFormat;
    channels: ModelChannel[];
    model: string;
    imageModel: string;
    videoModel: string;
    textModel: string;
    promptModel: string;
    promptProvider: PromptSynthesisProvider;
    flowboardUrl: string;
    flowboardProjectId: string;
    audioModel: string;
    audioVoice: string;
    audioFormat: string;
    audioSpeed: string;
    audioInstructions: string;
    videoSeconds: string;
    vquality: string;
    videoGenerateAudio: string;
    videoWatermark: string;
    videoMode: string;
    systemPrompt: string;
    reasoningEffort: ReasoningEffort;
    models: string[];
    quality: string;
    size: string;
    background: string;
    count: string;
    canvasImageCount: string;
    proxyEnabled: boolean;
    proxyUrl: string;
};

export type WebdavSyncConfig = {
    url: string;
    username: string;
    password: string;
    directory: string;
    lastSyncedAt: string;
};
export type ConfigTabKey = "channels" | "local-models" | "local-proxy" | "preferences" | "prompt-sources" | "webdav" | "local-storage";

export type ChannelCredentialsImportResult = {
    status: "created" | "updated" | "missing-base-url" | "invalid-base-url";
    channelName?: string;
};

export const CONFIG_STORE_KEY = "infinite-canvas:ai_config_store";
const CHANNEL_MODEL_SEPARATOR = "::";
const OPENAI_BASE_URL = "https://api.openai.com";
const LOCAL_CHATGPT2API_BASE_URL = "http://127.0.0.1:3001";
const LOCAL_CHATGPT2API_KEY = "infinite-canvas-local";
export const LOCAL_PROXY_COMMAND = "node canvas-proxy/index.js";
export const DEFAULT_LOCAL_PROXY_URL = "http://127.0.0.1:23210";

export const defaultConfig: AiConfig = {
    additionalImageModels: [],
    localImageSize: "768x768",
    channelMode: "local",
    baseUrl: LOCAL_CHATGPT2API_BASE_URL,
    apiKey: LOCAL_CHATGPT2API_KEY,
    apiFormat: "openai",
    channels: [
        {
            id: "default",
            name: i18n.t("config.channels.defaultName"),
            baseUrl: LOCAL_CHATGPT2API_BASE_URL,
            apiKey: LOCAL_CHATGPT2API_KEY,
            apiFormat: "openai",
            models: [
                { name: "gpt-image-2", capability: "image" },
                { name: "sora-2", capability: "video" },
                { name: "gpt-5-6-thinking", capability: "text" },
                { name: "gpt-4o-mini-tts", capability: "audio" },
            ],
        },
    ],
    model: "default::gpt-image-2",
    imageModel: "default::gpt-image-2",
    videoModel: "default::sora-2",
    textModel: "default::gpt-5-6-thinking",
    promptModel: "default::gpt-5-6-thinking",
    promptProvider: "codex",
    flowboardUrl: "http://127.0.0.1:8434",
    flowboardProjectId: "",
    audioModel: "default::gpt-4o-mini-tts",
    audioVoice: "alloy",
    audioFormat: "mp3",
    audioSpeed: "1",
    audioInstructions: "",
    videoSeconds: "6",
    vquality: "720",
    videoGenerateAudio: "true",
    videoWatermark: "false",
    videoMode: "frames",
    systemPrompt: "",
    reasoningEffort: "auto",
    models: ["default::gpt-image-2", "default::sora-2", "default::gpt-5-6-thinking", "default::gpt-4o-mini-tts"],
    quality: "auto",
    size: "1:1",
    background: "",
    count: "1",
    canvasImageCount: "3",
    proxyEnabled: false,
    proxyUrl: DEFAULT_LOCAL_PROXY_URL,
};

export const defaultWebdavSyncConfig: WebdavSyncConfig = {
    url: "",
    username: "",
    password: "",
    directory: "infinite-canvas",
    lastSyncedAt: "",
};

type ConfigStore = {
    config: AiConfig;
    webdav: WebdavSyncConfig;
    isConfigOpen: boolean;
    configTab: ConfigTabKey;
    shouldPromptContinue: boolean;
    flowboardStatus: FlowboardConnectionStatus | null;
    updateConfig: <K extends keyof AiConfig>(key: K, value: AiConfig[K]) => void;
    setProviderConnectionStatus: (channelId: string, connectionStatus: ProviderConnectionStatus, connectionError?: string) => void;
    setFlowboardStatus: (status: FlowboardConnectionStatus | null) => void;
    importChannelCredentials: (input: { baseUrl?: string | null; apiKey?: string | null }) => ChannelCredentialsImportResult;
    updateWebdavConfig: <K extends keyof WebdavSyncConfig>(key: K, value: WebdavSyncConfig[K]) => void;
    isAiConfigReady: (config: AiConfig, model: string) => boolean;
    openConfigDialog: (shouldPromptContinue?: boolean, tab?: ConfigTabKey) => void;
    setConfigDialogOpen: (isOpen: boolean) => void;
    clearPromptContinue: () => void;
};

const VIDEO_KEYWORDS = ["video", "sora", "veo", "kling", "wan", "hailuo"];

export function boolConfig(value: string, fallback: boolean) {
    return value ? value === "true" : fallback;
}
const AUDIO_KEYWORDS = ["audio", "tts", "speech", "voice", "music", "sound"];
const IMAGE_KEYWORDS = ["seedream", "gpt-image", "image", "dall-e", "dalle", "imagen", "flux", "sdxl", "stable-diffusion", "midjourney"];

/** Best-effort default capability for a freshly fetched model name; user can override in the channel editor. */
export function guessCapability(name: string): ModelCapability {
    const value = name.toLowerCase();
    if (VIDEO_KEYWORDS.some((keyword) => value.includes(keyword))) return "video";
    if (AUDIO_KEYWORDS.some((keyword) => value.includes(keyword))) return "audio";
    if (IMAGE_KEYWORDS.some((keyword) => value.includes(keyword))) return "image";
    return "text";
}

function findChannelModel(config: AiConfig, value: string): { channel: ModelChannel; model: ChannelModel } | null {
    const decoded = decodeChannelModel(value);
    const name = decoded?.model || value;
    const channel = decoded ? config.channels.find((item) => item.id === decoded.channelId) : config.channels.find((item) => item.models.some((model) => model.name === name));
    const model = channel?.models.find((item) => item.name === name);
    return channel && model ? { channel, model } : null;
}

export function modelCapabilityOf(config: AiConfig, value: string): ModelCapability | undefined {
    if (value === CODEX_OAUTH_TEXT_MODEL) return "text";
    if (value === CODEX_APP_IMAGE_MODEL) return "image";
    if (value === FLOWBOARD_IMAGE_MODEL) return "image";
    if (value === FLOWBOARD_VIDEO_MODEL) return "video";
    return findChannelModel(config, value)?.model.capability;
}

export function modelMatchesCapability(config: AiConfig, value: string, capability?: ModelCapability) {
    if (!capability) return true;
    return modelCapabilityOf(config, value) === capability;
}

export function isFlowboardModel(value: string) {
    return value === FLOWBOARD_IMAGE_MODEL || value === FLOWBOARD_VIDEO_MODEL;
}

export function isIntegratedImageModel(value: string) {
    return value === FLOWBOARD_IMAGE_MODEL || value === CODEX_APP_IMAGE_MODEL;
}

export function resolveModelForCapability(config: AiConfig, currentModel: string | undefined, capability: ModelCapability) {
    if (currentModel === "__local_unconfigured__") return currentModel;
    if (currentModel && decodeChannelModel(currentModel) && !findChannelModel(config, currentModel)) return currentModel;
    const defaultModel = capability === "image" ? config.imageModel : capability === "video" ? config.videoModel : capability === "audio" ? config.audioModel : config.textModel;
    const fallbackModel = capability === "image" ? defaultConfig.imageModel : capability === "video" ? defaultConfig.videoModel : capability === "audio" ? defaultConfig.audioModel : defaultConfig.textModel;
    if (currentModel && modelMatchesCapability(config, currentModel, capability)) return currentModel;
    if (capability === "image" && isLocalImageModel(config, defaultModel) && !modelMatchesCapability(config, defaultModel, capability)) return defaultModel;
    if (defaultModel && modelMatchesCapability(config, defaultModel, capability)) return defaultModel;
    return fallbackModel;
}

export function selectableModelsByCapability(config: AiConfig, capability?: ModelCapability) {
    const providerModels = config.channels
        .filter((channel) => channel.connectionStatus === "connected")
        .flatMap((channel) => channel.models.filter((model) => !capability || model.capability === capability).map((model) => encodeChannelModel(channel.id, model.name)));
    if (!capability) return providerModels;
    const flowboard = useConfigStore.getState().flowboardStatus;
    const flowboardReady = Boolean(flowboard?.connected && flowboard.extensionConnected && flowboard.projectId);
    const codexReady = useAgentStore.getState().connected;
    const integrationModels = [
        ...(flowboardReady && capability === "image" ? [FLOWBOARD_IMAGE_MODEL] : []),
        ...(flowboardReady && capability === "video" ? [FLOWBOARD_VIDEO_MODEL] : []),
        ...(codexReady && capability === "image" ? [CODEX_APP_IMAGE_MODEL] : []),
    ];
    return [...providerModels, ...integrationModels];
}

/** Custom model scripts are disabled in the local-only edition. */
export function resolveModelScript(config: AiConfig, value: string) {
    void config;
    void value;
    return "";
}

function isAiConfigReady(config: AiConfig, model: string) {
    if (model === CODEX_OAUTH_TEXT_MODEL || model === CODEX_APP_IMAGE_MODEL) return useAgentStore.getState().connected;
    if (model === FLOWBOARD_IMAGE_MODEL || model === FLOWBOARD_VIDEO_MODEL) {
        const status = useConfigStore.getState().flowboardStatus;
        return isLoopbackUrl(config.flowboardUrl) && Boolean(status?.connected && status.extensionConnected && status.projectId);
    }
    if (model === "__local_unconfigured__" || (decodeChannelModel(model) && !findChannelModel(config, model))) return false;
    const channel = resolveModelChannel(config, model);
    return Boolean(model.trim() && channel.connectionStatus === "connected" && channel.baseUrl.trim() && channel.apiKey.trim());
}

export const useConfigStore = create<ConfigStore>()(
    persist(
        (set, get): ConfigStore => ({
            config: defaultConfig,
            webdav: defaultWebdavSyncConfig,
            isConfigOpen: false,
            configTab: "channels",
            shouldPromptContinue: false,
            flowboardStatus: null,
            updateConfig: (key, value) =>
                set((state) => ({
                    ...(key === "flowboardUrl" || key === "flowboardProjectId" ? { flowboardStatus: null } : {}),
                    config: {
                        ...state.config,
                        [key]: value,
                    },
                })),
            setProviderConnectionStatus: (channelId, connectionStatus, connectionError) =>
                set((state) => ({
                    config: {
                        ...state.config,
                        channels: state.config.channels.map((channel) => channel.id === channelId ? { ...channel, connectionStatus, connectionError: connectionError || undefined } : channel),
                    },
                })),
            setFlowboardStatus: (flowboardStatus) => set({ flowboardStatus }),
            importChannelCredentials: (input) => {
                const currentConfig = get().config;
                const result = upsertChannelCredentials(currentConfig, input);
                if (result.config !== currentConfig) set({ config: result.config });
                return { status: result.status, channelName: result.channelName };
            },
            updateWebdavConfig: (key, value) =>
                set((state) => ({
                    webdav: {
                        ...state.webdav,
                        [key]: value,
                    },
                })),
            isAiConfigReady: (config, model) => isAiConfigReady(config, model),
            openConfigDialog: (shouldPromptContinue = false, configTab = "channels") => set({ isConfigOpen: true, shouldPromptContinue, configTab }),
            setConfigDialogOpen: (isConfigOpen) => set({ isConfigOpen }),
            clearPromptContinue: () => set({ shouldPromptContinue: false }),
        }),
        {
            name: CONFIG_STORE_KEY,
            partialize: (state) => ({
                config: {
                    ...state.config,
                    channels: state.config.channels.map(({ connectionStatus, connectionError: _error, ...channel }) => ({
                        ...channel,
                        connectionStatus: connectionStatus === "connected" ? "connected" : "unchecked",
                    })),
                },
                webdav: state.webdav,
            }),
            merge: (persisted, current) => {
                const persistedState = (persisted || {}) as Partial<ConfigStore>;
                const persistedConfig = (persistedState.config || {}) as Partial<AiConfig>;
                const persistedWebdav = (persistedState.webdav || {}) as Partial<WebdavSyncConfig>;
                const config = { ...defaultConfig, ...persistedConfig };
                if (persistedState.config && !Array.isArray(persistedConfig.channels)) config.channels = [];
                const channels = normalizeChannels(config).map((channel) =>
                    channel.id === "default" && normalizedBaseUrlKey(channel.baseUrl) === normalizedBaseUrlKey(OPENAI_BASE_URL) && !channel.apiKey.trim()
                        ? { ...channel, baseUrl: LOCAL_CHATGPT2API_BASE_URL, apiKey: LOCAL_CHATGPT2API_KEY }
                        : channel,
                );
                const models = modelOptionsFromChannels(channels);
                return {
                    ...current,
                    webdav: { ...defaultWebdavSyncConfig, ...persistedWebdav },
                    config: {
                        ...config,
                        channelMode: "local",
                        apiFormat: normalizeApiFormat(config.apiFormat),
                        channels,
                        models,
                        imageModel: normalizeModelOptionValue(config.imageModel || config.model, channels),
                        videoModel: normalizeModelOptionValue(config.videoModel, channels),
                        textModel: normalizeModelOptionValue(config.textModel || config.model, channels),
                        promptModel: normalizeModelOptionValue(config.promptModel || config.textModel || config.model, channels),
                        promptProvider: config.promptProvider === "api" ? "api" : "codex",
                        flowboardUrl: isLoopbackUrl(config.flowboardUrl || defaultConfig.flowboardUrl) ? config.flowboardUrl || defaultConfig.flowboardUrl : defaultConfig.flowboardUrl,
                        flowboardProjectId: typeof config.flowboardProjectId === "string" ? config.flowboardProjectId.trim() : "",
                        audioModel: normalizeModelOptionValue(config.audioModel || defaultConfig.audioModel, channels),
                        audioVoice: config.audioVoice || defaultConfig.audioVoice,
                        audioFormat: config.audioFormat || defaultConfig.audioFormat,
                        audioSpeed: config.audioSpeed || defaultConfig.audioSpeed,
                        audioInstructions: config.audioInstructions || "",
                        reasoningEffort: config.reasoningEffort || "auto",
                        videoSeconds: config.videoSeconds || "6",
                        vquality: config.vquality || "720",
                        videoGenerateAudio: config.videoGenerateAudio || "true",
                        videoWatermark: config.videoWatermark || "false",
                        videoMode: config.videoMode === "reference" ? "reference" : "frames",
                        canvasImageCount: config.canvasImageCount || "3",
                        proxyEnabled: Boolean(config.proxyEnabled),
                        proxyUrl: config.proxyUrl || DEFAULT_LOCAL_PROXY_URL,
                    },
                };
            },
        },
    ),
);

export function useEffectiveConfig() {
    const config = useConfigStore((state) => state.config);
    return useMemo(() => ({ ...config, channelMode: "local" as const }), [config]);
}

/** Normalize a mixed list of raw model names or model objects into deduped ChannelModel entries. */
export function normalizeChannelModels(models: Array<string | ChannelModel> | undefined): ChannelModel[] {
    const seen = new Set<string>();
    const result: ChannelModel[] = [];
    for (const item of models || []) {
        const name = (typeof item === "string" ? item : item?.name || "").trim();
        if (!name || seen.has(name)) continue;
        seen.add(name);
        const capability = typeof item === "string" ? guessCapability(name) : item.capability || guessCapability(name);
        result.push({ name, capability });
    }
    return result;
}

export function createModelChannel(channel?: Partial<ModelChannel>): ModelChannel {
    const apiFormat = normalizeApiFormat(channel?.apiFormat);
    const requestedBaseUrl = channel?.baseUrl?.trim() || defaultBaseUrlForApiFormat(apiFormat);
    return {
        localPipeline: Boolean(channel?.localPipeline),
        id: channel?.id?.trim() || nanoid(),
        name: channel?.name?.trim() || i18n.t("config.channels.newName"),
        baseUrl: isAllowedOutboundUrl(requestedBaseUrl) ? requestedBaseUrl : OPENAI_BASE_URL,
        apiKey: channel?.apiKey || "",
        apiFormat,
        models: normalizeChannelModels(channel?.models),
        connectionStatus: channel?.connectionStatus || "unchecked",
        connectionError: channel?.connectionError,
    };
}

export function upsertChannelCredentials(
    config: AiConfig,
    input: { baseUrl?: string | null; apiKey?: string | null },
): ChannelCredentialsImportResult & { config: AiConfig } {
    const rawBaseUrl = input.baseUrl?.trim() || "";
    if (!rawBaseUrl) return { status: "missing-base-url", config };
    if (!isHttpBaseUrl(rawBaseUrl) || !isAllowedOutboundUrl(rawBaseUrl)) return { status: "invalid-base-url", config };

    const baseUrl = normalizeImportedBaseUrl(rawBaseUrl);
    const apiKey = input.apiKey?.trim() || "";
    const matchingIndex = config.channels.findIndex((channel) => normalizedBaseUrlKey(channel.baseUrl) === normalizedBaseUrlKey(baseUrl));

    if (matchingIndex >= 0) {
        const existing = config.channels[matchingIndex];
        if (existing.baseUrl === baseUrl && (!apiKey || existing.apiKey === apiKey)) {
            return { status: "updated", channelName: existing.name, config };
        }
        const updated = { ...existing, baseUrl, ...(apiKey ? { apiKey } : {}), connectionStatus: "unchecked" as const, connectionError: undefined };
        const channels = config.channels.map((channel, index) => (index === matchingIndex ? updated : channel));
        return { status: "updated", channelName: existing.name, config: { ...config, channels } };
    }

    const channel = createModelChannel({
        name: importedChannelName(baseUrl),
        baseUrl,
        apiKey,
        apiFormat: "openai",
        models: [],
    });
    return { status: "created", channelName: channel.name, config: { ...config, channels: [...config.channels, channel] } };
}

function isHttpBaseUrl(baseUrl: string) {
    try {
        const url = new URL(baseUrl);
        return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
    } catch {
        return false;
    }
}

function normalizedBaseUrlKey(baseUrl: string) {
    try {
        return stripTrailingApiVersion(normalizeImportedBaseUrl(baseUrl));
    } catch {
        return stripTrailingApiVersion(baseUrl.trim().replace(/\/+$/, ""));
    }
}

function normalizeImportedBaseUrl(baseUrl: string) {
    const url = new URL(baseUrl.trim());
    url.hash = "";
    return url.toString().replace(/\/+$/, "");
}

function stripTrailingApiVersion(baseUrl: string) {
    return baseUrl.replace(/\/v1$/i, "");
}

function importedChannelName(baseUrl: string) {
    const hostname = new URL(baseUrl).hostname;
    return hostname.replace(/^(?:www|api)\./i, "") || i18n.t("config.channels.newName");
}

export function encodeChannelModel(channelId: string, model: string) {
    return `${channelId}${CHANNEL_MODEL_SEPARATOR}${model.trim()}`;
}

export function isChannelModelValue(value: string) {
    return value.includes(CHANNEL_MODEL_SEPARATOR);
}

export function decodeChannelModel(value: string) {
    const index = value.indexOf(CHANNEL_MODEL_SEPARATOR);
    if (index < 0) return null;
    return { channelId: value.slice(0, index), model: value.slice(index + CHANNEL_MODEL_SEPARATOR.length) };
}

export function modelOptionName(value: string) {
    return decodeChannelModel(value)?.model || value;
}

export function modelOptionLabel(config: AiConfig, value: string) {
    if (value === CODEX_OAUTH_TEXT_MODEL) return i18n.t("settingsPanels.model.codexOAuth");
    if (value === CODEX_APP_IMAGE_MODEL) return i18n.t("settingsPanels.model.codexImage");
    if (value === FLOWBOARD_IMAGE_MODEL) return i18n.t("settingsPanels.model.flowImage");
    if (value === FLOWBOARD_VIDEO_MODEL) return i18n.t("settingsPanels.model.flowVideo");
    const decoded = decodeChannelModel(value);
    if (!decoded) return value;
    const channel = config.channels.find((item) => item.id === decoded.channelId);
    return channel ? `${decoded.model} · ${channel.name}` : decoded.model;
}

export function modelOptionsFromChannels(channels: ModelChannel[]) {
    return uniqueModelOptions(channels.flatMap((channel) => channel.models.map((model) => encodeChannelModel(channel.id, model.name))));
}

export function normalizeModelOptionValue(value: string | undefined, channels: ModelChannel[]) {
    const model = (value || "").trim();
    if (!model) return "";
    const decoded = decodeChannelModel(model);
    if (decoded) {
        // Keep an explicit selection when its provider disappears; readiness checks report it.
        return model;
    }
    const channel = channels.find((item) => item.models.some((entry) => entry.name === model)) || channels[0];
    return channel && channel.models.some((item) => item.name === model) ? encodeChannelModel(channel.id, model) : model;
}

export function resolveModelChannel(config: AiConfig, value: string) {
    const decoded = decodeChannelModel(value);
    const model = decoded?.model || value;
    const matched = decoded ? config.channels.find((channel) => channel.id === decoded.channelId) : config.channels.find((channel) => channel.models.some((item) => item.name === model));
    return matched || config.channels[0] || createModelChannel({ id: "default", name: i18n.t("config.channels.defaultName"), baseUrl: config.baseUrl, apiKey: config.apiKey, apiFormat: config.apiFormat, models: config.models.map(modelOptionName).map((name) => ({ name, capability: guessCapability(name) })) });
}

export function resolveModelRequestConfig(config: AiConfig, value: string) {
    const channel = resolveModelChannel(config, value);
    return {
        ...config,
        model: modelOptionName(value || config.model),
        baseUrl: channel.baseUrl,
        apiKey: channel.apiKey,
        apiFormat: channel.apiFormat,
    };
}

export function isLocalImageModel(config: AiConfig, value: string) {
    const decoded = decodeChannelModel(value);
    return value === "__local_unconfigured__" || decoded?.channelId === "local-pipeline" || Boolean(config.channels.find((channel) => channel.id === decoded?.channelId)?.localPipeline);
}

/** Preserve missing selections so a removed model fails explicitly instead of using another provider. */
export function imageGenerationModels(config: AiConfig, primary: string) {
    return isLocalImageModel(config, primary) ? Array.from(new Set([primary, ...(config.additionalImageModels || [])])) : [primary];
}

function normalizeChannels(config: AiConfig) {
    const persistedChannels = Array.isArray(config.channels) ? config.channels : [];
    const channels = persistedChannels.map((channel, index) =>
        createModelChannel({
            ...channel,
            id: channel.id || (index === 0 ? "default" : `channel-${index + 1}`),
            name: channel.name || (index === 0 ? i18n.t("config.channels.defaultName") : i18n.t("config.channels.indexedName", { index: index + 1 })),
            models: normalizeChannelModels(channel.models),
        }),
    );
    if (!channels.length) {
        channels.push(
            createModelChannel({
                id: "default",
                name: i18n.t("config.channels.defaultName"),
                baseUrl: config.baseUrl || defaultConfig.baseUrl,
                apiKey: config.apiKey || "",
                apiFormat: config.apiFormat || defaultConfig.apiFormat,
                models: normalizeChannelModels([config.model, config.imageModel, config.videoModel, config.textModel, config.promptModel, config.audioModel].map(modelOptionName)),
            }),
        );
    }
    return channels;
}

export function defaultBaseUrlForApiFormat(_apiFormat: ApiCallFormat) {
    return OPENAI_BASE_URL;
}

function normalizeApiFormat(apiFormat: unknown): ApiCallFormat {
    return "openai";
}

function uniqueModelOptions(models: string[]) {
    return Array.from(new Set((models || []).map((model) => model.trim()).filter(Boolean)));
}

export function buildApiUrl(baseUrl: string, path: string) {
    const normalizedBaseUrl = baseUrl.trim().replace(/\/+$/, "");
    assertAllowedOutboundUrl(normalizedBaseUrl, "AI provider");
    const lowerBaseUrl = normalizedBaseUrl.toLowerCase();
    const apiBaseUrl = lowerBaseUrl.endsWith("/v1") ? normalizedBaseUrl : `${normalizedBaseUrl}/v1`;
    return withLocalProxy(`${apiBaseUrl}${path}`);
}

export function normalizeLocalProxyUrl(value: string) {
    const trimmed = value.trim().replace(/\/+$/, "");
    if (!trimmed) return "";
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
    return assertLoopbackUrl(normalized, "Local proxy");
}

/** Prefix an outgoing request with the local forwarding proxy so the browser is not blocked by CORS. */
export function withLocalProxy(url: string) {
    assertAllowedOutboundUrl(url);
    const { proxyEnabled, proxyUrl } = useConfigStore.getState().config;
    if (!proxyEnabled || !/^https?:\/\//i.test(url)) return url;
    const base = normalizeLocalProxyUrl(proxyUrl);
    if (!base || url.startsWith(`${base}/`)) return url;
    return `${base}/${url}`;
}
