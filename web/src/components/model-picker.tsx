import { useEffect, useId, useMemo, useState } from "react";
import { Cpu } from "lucide-react";
import { Button, Segmented, Select as AntSelect } from "antd";
import { useTranslation } from "react-i18next";

import i18n from "@/i18n";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { CODEX_APP_IMAGE_MODEL, FLOWBOARD_IMAGE_MODEL, isIntegratedImageModel, isLocalImageModel, modelOptionLabel, modelOptionName, normalizeModelOptionValue, selectableModelsByCapability, useConfigStore, type AiConfig, type ModelCapability } from "@/stores/use-config-store";
import { useAgentStore } from "@/stores/use-agent-store";

type ModelPickerProps = {
    additionalModels?: string[];
    onAdditionalModelsChange?: (models: string[]) => void;
    config: AiConfig;
    value?: string;
    onChange: (model: string) => void;
    capability?: ModelCapability;
    className?: string;
    fullWidth?: boolean;
    placeholder?: string;
    onMissingConfig?: () => void;
};

export function ModelPicker({ config, value, onChange, capability, className, fullWidth = false, placeholder, onMissingConfig, additionalModels = [], onAdditionalModelsChange }: ModelPickerProps) {
    const { t } = useTranslation();
    const pickerId = useId();
    const [open, setOpen] = useState(false);
    const agentConnected = useAgentStore((state) => state.connected);
    const flowboardStatus = useConfigStore((state) => state.flowboardStatus);
    const options = useMemo(() => Array.from(new Set([...(config.channelMode === "local" && !capability ? [value] : []), ...selectableModelsByCapability(config, capability)].filter((model): model is string => Boolean(model)))), [agentConnected, capability, config, flowboardStatus, value]);
    const current = normalizeModelOptionValue(value, config.channels);
    const pickerPlaceholder = placeholder || t("settingsPanels.model.select");
    const local = isLocalImageModel(config, current);
    const flow = current === FLOWBOARD_IMAGE_MODEL;
    const codex = current === CODEX_APP_IMAGE_MODEL;
    const source = codex ? "codex" : flow ? "flow" : local ? "local" : "provider";

    useEffect(() => {
        const closeOtherPicker = (event: Event) => {
            if ((event as CustomEvent<string>).detail !== pickerId) setOpen(false);
        };
        window.addEventListener("model-picker-open", closeOtherPicker);
        return () => window.removeEventListener("model-picker-open", closeOtherPicker);
    }, [pickerId]);

    if (capability === "image") {
        const sourceOptions = options.filter((model) => source === "flow" ? model === FLOWBOARD_IMAGE_MODEL : source === "codex" ? model === CODEX_APP_IMAGE_MODEL : source === "provider" ? !isLocalImageModel(config, model) && !isIntegratedImageModel(model) : isLocalImageModel(config, model));
        const hasProviderModels = options.some((model) => !isLocalImageModel(config, model) && !isIntegratedImageModel(model));
        const hasFlow = options.includes(FLOWBOARD_IMAGE_MODEL);
        const multi = source === "local" && Boolean(onAdditionalModelsChange);
        const selected = [current, ...additionalModels].filter((model) => sourceOptions.includes(model));
        const missingSelection = Boolean(current && current !== "__local_unconfigured__" && !sourceOptions.includes(current));
        const openSettings = () => {
            if (onMissingConfig) onMissingConfig();
            else useConfigStore.getState().openConfigDialog(false, "channels");
        };
        return <div className={cn("flex min-w-0 flex-wrap items-center gap-2", fullWidth && "w-full")} onPointerDown={(event) => event.stopPropagation()}>
            <Segmented size="small" aria-label={t("localModels.source")} value={source} options={[{ label: t("localModels.provider"), value: "provider", disabled: !hasProviderModels }, { label: t("localModels.local"), value: "local" }, { label: t("localModels.codexApp"), value: "codex", disabled: !agentConnected }, { label: t("localModels.flow"), value: "flow", disabled: !hasFlow }]} onChange={(next) => {
                const nextSource = next as "local" | "provider" | "flow" | "codex";
                onAdditionalModelsChange?.([]);
                if (nextSource === "flow") return onChange(FLOWBOARD_IMAGE_MODEL);
                if (nextSource === "codex") return onChange(CODEX_APP_IMAGE_MODEL);
                const first = options.find((model) => nextSource === "local" ? isLocalImageModel(config, model) : !isLocalImageModel(config, model) && !isIntegratedImageModel(model));
                onChange(first || (nextSource === "local" ? "__local_unconfigured__" : ""));
            }} />
            <AntSelect className={cn("min-w-40 max-w-full", fullWidth && "flex-1", className)} aria-label={pickerPlaceholder} placeholder={pickerPlaceholder} mode={multi ? "multiple" : undefined} value={multi ? selected : (sourceOptions.includes(current) ? current : undefined)} showSearch optionFilterProp="label" styles={{ popup: { root: { zIndex: 1200 } } }} popupRender={(menu) => <div data-canvas-no-zoom onPointerDown={(event) => event.stopPropagation()} onMouseDown={(event) => event.stopPropagation()}>{menu}</div>} open={open} onOpenChange={(nextOpen) => {
                if (nextOpen) window.dispatchEvent(new CustomEvent("model-picker-open", { detail: pickerId }));
                setOpen(nextOpen);
            }} options={sourceOptions.map((model) => ({ value: model, label: modelOptionLabel(config, model) }))} onChange={(next: string | string[]) => {
                const models = Array.isArray(next) ? next : [next];
                onChange(models[0] || (source === "local" ? "__local_unconfigured__" : ""));
                onAdditionalModelsChange?.(models.slice(1));
            }} />
            {source === "local" && !sourceOptions.length && <Button size="small" onClick={() => useConfigStore.getState().openConfigDialog(false, "local-models")}>{t("localModels.add")}</Button>}
            {source === "flow" && <div className="flex w-full flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{t(hasFlow ? "config.preferences.flowboardModelHint" : "config.preferences.flowboardCheckBeforeUse")}</span><Button size="small" type="text" onClick={() => useConfigStore.getState().openConfigDialog(false, "preferences")}>{t("config.preferences.flowboardManage")}</Button></div>}
            {source === "codex" && <div className="flex w-full flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{t(agentConnected ? "config.preferences.codexImageModelHint" : "config.preferences.canvasAgentRequired")}</span><Button size="small" type="text" onClick={() => useAgentStore.getState().openPanel()}>{t("config.preferences.openCanvasAgent")}</Button></div>}
            {source === "provider" && (!sourceOptions.length || missingSelection) && <div className="flex w-full flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{!sourceOptions.length ? t("config.preferences.providerCheckBeforeUse") : t("localModels.unavailableSelection", { model: modelOptionLabel(config, current) })}</span>
                <Button size="small" type="text" onClick={openSettings}>{t("story.manageModels")}</Button>
            </div>}
            {source === "local" && <span className="text-xs text-muted-foreground">{config.localImageSize || "768x768"} · {t("localModels.sequential")}</span>}
            {multi && <span className="w-full text-xs text-muted-foreground">{t("localModels.multiHint")}</span>}
        </div>;
    }

    const availableCurrent = options.includes(current) ? current : "";
    return (
        <Select
            open={open}
            value={availableCurrent}
            onOpenChange={(nextOpen) => {
                if (nextOpen && !options.length && config.channelMode === "local") onMissingConfig?.();
                if (nextOpen) window.dispatchEvent(new CustomEvent("model-picker-open", { detail: pickerId }));
                setOpen(nextOpen);
            }}
            onValueChange={onChange}
        >
            <SelectTrigger
                className={cn(
                    "canvas-composer-model-picker h-8 w-fit max-w-full gap-2 rounded-full border border-input bg-transparent px-3 text-sm font-normal shadow-sm transition-colors",
                    fullWidth ? "w-full min-w-0 justify-start" : "min-w-[9rem] justify-start",
                    "data-[state=open]:border-ring data-[state=open]:ring-2 data-[state=open]:ring-ring/20",
                    className,
                )}
                onMouseDown={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
                title={availableCurrent ? modelOptionLabel(config, availableCurrent) : pickerPlaceholder}
            >
                <ModelIcon model={availableCurrent} />
                <span className="canvas-model-picker-text min-w-0 flex-1 truncate text-left">{availableCurrent ? modelOptionLabel(config, availableCurrent) : pickerPlaceholder}</span>
            </SelectTrigger>
            <SelectContent
                data-canvas-no-zoom
                className="z-[1200] w-80 max-w-[calc(100vw-24px)] rounded-xl border border-border/70 bg-popover p-1 shadow-xl"
                position="popper"
                align="start"
                side="bottom"
                sideOffset={6}
                onPointerDown={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.stopPropagation()}
            >
                {options.length ? (
                    options.map((model) => (
                        <SelectItem key={model} value={model} textValue={modelOptionLabel(config, model)}>
                            <ModelLabel config={config} model={model} />
                        </SelectItem>
                    ))
                ) : (
                    <SelectItem value="__empty__" disabled>
                        {emptyModelLabel(config, capability)}
                    </SelectItem>
                )}
            </SelectContent>
        </Select>
    );
}

function emptyModelLabel(config: AiConfig, capability?: ModelCapability) {
    const label = capability ? i18n.t(`settingsPanels.model.capabilities.${capability}`) : "";
    if (capability && config.models.length) return i18n.t("settingsPanels.model.assign", { capability: label });
    return config.models.length ? i18n.t("settingsPanels.model.noMatch", { capability: label }) : i18n.t("settingsPanels.model.addFirst");
}

function ModelLabel({ config, model }: { config: AiConfig; model: string }) {
    return (
        <span className="flex min-w-0 items-center gap-2">
            <ModelIcon model={model} />
            <span className="truncate">{modelOptionLabel(config, model)}</span>
        </span>
    );
}

function ModelIcon({ model }: { model: string }) {
    const icon = resolveModelIcon(modelOptionName(model));
    return icon ? <img src={icon} alt="" className="size-4 shrink-0 dark:invert" /> : <Cpu className="size-4 shrink-0 opacity-70" />;
}

function resolveModelIcon(model: string) {
    const name = model.toLowerCase();
    if (["gpt", "openai", "sora", "dall-e", "whisper", "tts"].some((token) => name.includes(token))) return "/icons/openai.svg";
    return "";
}
