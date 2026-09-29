import { App, Button, Form, Input, Tag } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getFlowboardStatus, setFlowboardProject, type FlowboardStatus } from "@/services/api/flowboard";
import { useConfigStore } from "@/stores/use-config-store";

export function ConfigFlowboard() {
    const { message } = App.useApp();
    const { t } = useTranslation();
    const config = useConfigStore((state) => state.config);
    const updateConfig = useConfigStore((state) => state.updateConfig);
    const [status, setStatus] = useState<FlowboardStatus | null>(null);
    const [checking, setChecking] = useState(false);
    const [savingProject, setSavingProject] = useState(false);

    const checkConnection = async () => {
        setChecking(true);
        try {
            const next = await getFlowboardStatus(config);
            setStatus(next);
            if (!next.connected) throw new Error(t("config.preferences.flowboardAgentUnavailable"));
            message.success(next.extensionConnected ? t("config.preferences.flowboardExtensionConnected") : t("config.preferences.flowboardExtensionUnavailable"));
        } catch (error) {
            setStatus(null);
            message.error(error instanceof Error ? error.message : t("config.preferences.flowboardAgentUnavailable"));
        } finally {
            setChecking(false);
        }
    };

    const saveProject = async () => {
        setSavingProject(true);
        try {
            const project = await setFlowboardProject(config, config.flowboardProjectId);
            updateConfig("flowboardProjectId", project.flow_project_id || "");
            setStatus((current) => current ? { ...current, projectId: project.flow_project_id || "" } : current);
            message.success(t("config.preferences.flowboardProjectSaved"));
        } catch (error) {
            message.error(error instanceof Error ? error.message : t("config.preferences.flowboardProjectSaveFailed"));
        } finally {
            setSavingProject(false);
        }
    };

    return (
        <section className="mb-6 rounded-xl border border-border/70 p-4">
            <div className="mb-1 text-sm font-semibold">{t("config.preferences.flowboardTitle")}</div>
            <p className="mb-4 text-xs leading-relaxed text-muted-foreground">{t("config.preferences.flowboardDescription")}</p>
            <div className="grid gap-3 md:grid-cols-2">
                <Form.Item label={t("config.preferences.flowboardAgentUrl")} extra={t("config.preferences.flowboardAgentUrlHint")} className="mb-0">
                    <Input value={config.flowboardUrl} onChange={(event) => updateConfig("flowboardUrl", event.target.value)} />
                </Form.Item>
                <Form.Item label={t("config.preferences.flowboardProjectId")} extra={t("config.preferences.flowboardProjectIdHint")} className="mb-0">
                    <Input value={config.flowboardProjectId} onChange={(event) => updateConfig("flowboardProjectId", event.target.value)} placeholder={t("config.preferences.flowboardProjectIdPlaceholder")} />
                </Form.Item>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button size="small" loading={checking} onClick={() => void checkConnection()}>{t("config.preferences.flowboardCheckConnection")}</Button>
                <Button size="small" loading={savingProject} disabled={!config.flowboardProjectId.trim()} onClick={() => void saveProject()}>{t("config.preferences.flowboardSaveProject")}</Button>
                {status && <>
                    <Tag color={status.connected ? "success" : "error"}>{status.connected ? t("config.preferences.flowboardAgentReady") : t("config.preferences.flowboardAgentUnavailable")}</Tag>
                    <Tag color={status.extensionConnected ? "success" : "warning"}>{status.extensionConnected ? t("config.preferences.flowboardExtensionConnected") : t("config.preferences.flowboardExtensionUnavailable")}</Tag>
                    <Tag color={status.projectId ? "success" : "warning"}>{status.projectId ? t("config.preferences.flowboardProjectReady") : t("config.preferences.flowboardProjectMissing")}</Tag>
                </>}
            </div>
        </section>
    );
}
