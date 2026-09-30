import { useEffect, useRef, useState } from "react";
import { Alert, App, Button, Checkbox, Form, Input, Tag, Typography } from "antd";
import { Cpu, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { fetchLocalModels, type LocalModelStatus } from "@/services/api/local-models";
import { createModelChannel, modelOptionsFromChannels, useConfigStore } from "@/stores/use-config-store";

export function ConfigLocalModels() {
    const { t } = useTranslation();
    const { message } = App.useApp();
    const config = useConfigStore((state) => state.config);
    const channel = config.channels.find((item) => item.localPipeline);
    const [address, setAddress] = useState(channel?.baseUrl || "http://127.0.0.1:8189");
    const [token, setToken] = useState(channel?.apiKey || "");
    const [status, setStatus] = useState<LocalModelStatus | null>(null);
    const [selected, setSelected] = useState<string[]>(channel?.models.map((model) => model.name) || []);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const controller = useRef<AbortController | null>(null);
    const updateConfig = useConfigStore((state) => state.updateConfig);
    const setProviderConnectionStatus = useConfigStore((state) => state.setProviderConnectionStatus);
    useEffect(() => () => controller.current?.abort(), []);

    const invalidate = () => {
        controller.current?.abort();
        setLoading(false);
        setStatus(null);
        setError("");
    };
    const check = async () => {
        controller.current?.abort();
        const next = new AbortController();
        controller.current = next;
        setLoading(true);
        setError("");
        setStatus(null);
        try {
            const result = await fetchLocalModels(address, token, next.signal);
            if (next.signal.aborted) return;
            setStatus(result);
            const savedChannel = useConfigStore.getState().config.channels.find((item) => item.localPipeline);
            if (savedChannel) setProviderConnectionStatus(savedChannel.id, result.comfyReady ? "connected" : "failed", result.comfyReady ? undefined : t("localModels.comfyOffline"));
            setSelected((current) => current.filter((id) => result.data.some((model) => model.id === id && model.installed)));
        } catch (cause) {
            if (!next.signal.aborted) {
                const savedChannel = useConfigStore.getState().config.channels.find((item) => item.localPipeline);
                if (savedChannel) setProviderConnectionStatus(savedChannel.id, "failed", cause instanceof Error ? cause.message : "");
                setError(`${t("localModels.connectionFailed")} ${cause instanceof Error ? cause.message : ""}`);
            }
        } finally {
            if (!next.signal.aborted) setLoading(false);
        }
    };
    const save = () => {
        if (!status?.comfyReady || !selected.length) return;
        const nextChannel = createModelChannel({ id: channel?.id || "local-pipeline", name: t("localModels.title"), baseUrl: address.trim(), apiKey: token.trim(), apiFormat: "openai", localPipeline: true, connectionStatus: "connected", models: selected.map((name) => ({ name, capability: "image" })) });
        // Read current state at save time so another settings panel cannot be overwritten.
        const current = useConfigStore.getState().config;
        const channels = [...current.channels.filter((item) => item.id !== nextChannel.id), nextChannel];
        useConfigStore.setState({ config: { ...current, channels, models: modelOptionsFromChannels(channels) } });
        message.success(t("localModels.saved"));
    };

    return (
        <div className="space-y-5">
            <div className="flex items-start gap-3">
                <Cpu className="mt-1 size-5 shrink-0" />
                <div><Typography.Title level={5}>{t("localModels.title")}</Typography.Title><Typography.Text type="secondary">{t("localModels.description")}</Typography.Text></div>
            </div>
            <Alert type="info" showIcon title={t("localModels.memory")} description={t("localModels.memoryHint")} />
            <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-border p-4">
                    <Typography.Text strong>{t("localModels.install")}</Typography.Text>
                    <p className="text-sm text-muted-foreground">{t("localModels.installHint")}</p>
                    {[".\\model-ai\\setup.ps1", ".\\model-ai\\download.ps1", ".\\model-ai\\start.ps1"].map((command) => <div key={command}><Typography.Text code copyable>{command}</Typography.Text></div>)}
                    <p className="text-sm text-muted-foreground">{t("localModels.comfyHint")}</p>
                </div>
                <Form layout="vertical" requiredMark={false}>
                    <Form.Item label={t("localModels.address")}><Input value={address} onChange={(event) => { invalidate(); setAddress(event.target.value); }} /></Form.Item>
                    <Form.Item label={t("localModels.token")}><Input.Password autoComplete="off" value={token} onChange={(event) => { invalidate(); setToken(event.target.value); }} /></Form.Item>
                    <Button icon={<RefreshCw size={16} />} loading={loading} onClick={() => void check()} disabled={!address.trim() || !token.trim()}>{t("localModels.check")}</Button>
                    {loading && <Button type="text" onClick={invalidate}>{t("localModels.cancelCheck")}</Button>}
                </Form>
            </div>
            {error && <Alert type="error" showIcon title={error} />}
            {status && <>
                {!status.data.length && <Alert type="info" title={t("localModels.noModels")} />}
                <div className="flex flex-wrap items-center gap-2">
                    <Tag color={status.comfyReady ? "green" : "orange"}>
                        {t(status.comfyReady ? "localModels.online" : "localModels.comfyOffline")}
                    </Tag>
                    {status.busy && <Tag>{t("localModels.busy")}</Tag>}
                    {status.devices.map((device) => (
                        <Typography.Text key={device.name} type="secondary">
                            {device.name} · {(device.vram_free / 1024 ** 3).toFixed(1)} / {(device.vram_total / 1024 ** 3).toFixed(1)} GiB {t("localModels.free")}
                        </Typography.Text>
                    ))}
                </div>
                <div className="space-y-2">{status.data.map((model) => <div key={model.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
                    <Checkbox disabled={!model.installed} checked={selected.includes(model.id)} onChange={(event) => setSelected((items) => event.target.checked ? [...items, model.id] : items.filter((id) => id !== model.id))}>{model.name}</Checkbox>
                    <Tag color={model.installed ? "green" : "default"}>{t(model.installed ? "localModels.installed" : "localModels.notInstalled")}</Tag>
                    {!model.installed && <Typography.Text code copyable>{`.\\model-ai\\download.ps1 -Model ${model.id}`}</Typography.Text>}
                </div>)}</div>
                <Button type="primary" disabled={!status.comfyReady || !selected.length} onClick={save}>{t("localModels.add")}</Button>
            </>}
            <Form layout="vertical" requiredMark={false}>
                <Form.Item label={t("localModels.size")} extra={t("localModels.sizeHint")}><Input className="max-w-56" value={config.localImageSize || "768x768"} onChange={(event) => updateConfig("localImageSize", event.target.value)} placeholder="768x768" /></Form.Item>
            </Form>
            <Typography.Paragraph type="secondary">{t("localModels.textOnly")}</Typography.Paragraph>
            <Typography.Paragraph type="secondary">{t("localModels.stopHint")}</Typography.Paragraph>
        </div>
    );
}
