import { useEffect, useState } from "react";
import { Alert, Button, Input, InputNumber, Modal, Progress, Select, Tag } from "antd";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { CODEX_APP_IMAGE_MODEL, CODEX_OAUTH_TEXT_MODEL, FLOWBOARD_IMAGE_MODEL, modelOptionLabel, normalizeModelOptionValue, selectableModelsByCapability, isLocalImageModel, useConfigStore } from "@/stores/use-config-store";
import { useAgentStore } from "@/stores/use-agent-store";
import type { StoryPlan } from "@/types/story-workflow";
import type { useStoryWorkflow } from "@/pages/canvas/hooks/use-story-workflow";

export function CanvasStoryDialog({ open, onClose, controller }: { open: boolean; onClose: () => void; controller: ReturnType<typeof useStoryWorkflow> }) {
    const { t } = useTranslation();
    const { workflow, characterReferences, busy, error, config } = controller;
    const canvasAgentConnected = useAgentStore((state) => state.connected);
    const flowboardStatus = useConfigStore((state) => state.flowboardStatus);
    const [source, setSource] = useState("");
    const [style, setStyle] = useState("");
    const [selectedTextModel, setTextModel] = useState<string | null>(null);
    const [selectedImageModel, setImageModel] = useState<string | null>(null);
    const [editing, setEditing] = useState<{ id: string; prompt: string; description?: string; characterIds?: string[] } | null>(null);
    const [editingPlan, setEditingPlan] = useState<string | null>(null);
    const [reviewPlan, setReviewPlan] = useState<StoryPlan | null>(null);
    const [reviewStyle, setReviewStyle] = useState("");
    const complete = workflow?.tasks.filter((task) => task.status === "succeeded").length || 0;
    const choices = (capability: "text" | "image") => [...selectableModelsByCapability(config, capability), ...(capability === "text" && canvasAgentConnected ? [CODEX_OAUTH_TEXT_MODEL] : [])].filter((model) => !isLocalImageModel(config, model)).map((model) => ({ value: model, label: modelOptionLabel(config, model) }));
    const textOptions = choices("text");
    const imageOptions = choices("image");
    const textCandidate = normalizeModelOptionValue(selectedTextModel ?? (config.promptProvider === "codex" ? CODEX_OAUTH_TEXT_MODEL : config.textModel), config.channels);
    const imageCandidate = normalizeModelOptionValue(selectedImageModel ?? (config.imageModel || config.model), config.channels);
    const textModel = textOptions.some((option) => option.value === textCandidate) ? textCandidate : "";
    const imageModel = imageOptions.some((option) => option.value === imageCandidate) ? imageCandidate : "";
    const imageProviderHint = imageModel === CODEX_APP_IMAGE_MODEL ? t("story.codexImageHint") : imageModel === FLOWBOARD_IMAGE_MODEL ? t("story.flowImageHint") : imageModel ? t("story.providerImageHint") : "";
    const needsCanvasAgent = textModel === CODEX_OAUTH_TEXT_MODEL || imageModel === CODEX_APP_IMAGE_MODEL;
    const canContinuePending = Boolean(workflow?.tasks.some((task) => task.status === "pending" || task.status === "blocked"));
    const hasRetryableTasks = Boolean(workflow?.tasks.some((task) => task.status === "failed" || task.status === "interrupted"));
    const flowboardReady = Boolean(flowboardStatus?.connected && flowboardStatus.extensionConnected && flowboardStatus.projectId);
    const workflowReferences = workflow?.characterReferences || [];
    const totalDurationSeconds = reviewPlan?.scenes.reduce((total, scene) => total + scene.durationSeconds, 0) || 0;

    useEffect(() => {
        if (workflow?.status === "review" && workflow.plan) { setReviewPlan(structuredClone(workflow.plan)); setReviewStyle(workflow.style); }
    }, [workflow?.id, workflow?.plan, workflow?.status, workflow?.style]);

    const updateCharacter = (id: string, patch: Partial<StoryPlan["characters"][number]>) => setReviewPlan((plan) => plan && ({ ...plan, characters: plan.characters.map((item) => item.id === id ? { ...item, ...patch } : item) }));
    const updateScene = (id: string, patch: Partial<StoryPlan["scenes"][number]>) => setReviewPlan((plan) => plan && ({ ...plan, scenes: plan.scenes.map((item) => item.id === id ? { ...item, ...patch } : item) }));
    const moveScene = (index: number, direction: -1 | 1) => setReviewPlan((plan) => {
        if (!plan) return plan;
        const nextIndex = index + direction;
        if (nextIndex < 0 || nextIndex >= plan.scenes.length) return plan;
        const scenes = [...plan.scenes];
        [scenes[index], scenes[nextIndex]] = [scenes[nextIndex], scenes[index]];
        return { ...plan, scenes: scenes.map((scene, order) => ({ ...scene, order: order + 1 })) };
    });
    const speakerOptions = (cast: string[]) => [
        ...(reviewPlan?.characters.filter((character) => cast.includes(character.id)).map((character) => ({ value: character.id, label: character.name })) || []),
        { value: "narrator", label: t("story.narrator") },
    ];

    return <>
        <Modal title={t("story.title")} open={open} onCancel={onClose} footer={null} width={920}>
            <div className="space-y-5" data-canvas-no-zoom>
                <p className="text-sm text-muted-foreground">{t("story.description")}</p>
                {(error || workflow?.error) && <Alert type="error" showIcon title={error || workflow?.error} />}
                {!workflow ? <>
                    <label className="block space-y-2"><span>{t("story.source")}</span><Input.TextArea value={source} onChange={(event) => setSource(event.target.value)} rows={9} placeholder={t("story.sourceHint")} disabled={busy} /></label>
                    <label className="block space-y-2"><span>{t("story.style")}</span><Input value={style} onChange={(event) => setStyle(event.target.value)} placeholder={t("story.styleHint")} disabled={busy} /></label>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="space-y-2"><span className="flex items-center justify-between gap-2"><span>{t("story.textModel")}</span><Tag color={textModel ? "success" : "warning"}>{t(textModel ? "config.preferences.statusConnected" : "config.preferences.statusUnavailable")}</Tag></span><Select className="w-full" aria-label={t("story.textModel")} placeholder={t("story.selectTextModel")} showSearch optionFilterProp="label" value={textModel || undefined} options={textOptions} onChange={setTextModel} disabled={busy} /></label>
                        <label className="space-y-2"><span className="flex items-center justify-between gap-2"><span>{t("story.imageModel")}</span><Tag color={imageModel ? "success" : "warning"}>{t(imageModel ? "config.preferences.statusConnected" : "config.preferences.statusUnavailable")}</Tag></span><Select className="w-full" aria-label={t("story.imageModel")} placeholder={t("story.selectImageModel")} showSearch optionFilterProp="label" value={imageModel || undefined} options={imageOptions} onChange={setImageModel} disabled={busy} /></label>
                    </div>
                    {imageProviderHint && <p className="text-xs text-muted-foreground">{imageProviderHint}</p>}
                    <p className="text-xs text-muted-foreground">{t("story.referenceCount", { count: characterReferences.length })}{characterReferences.length ? ` · ${characterReferences.map((item) => item.name).join(", ")}` : ""}</p>
                    {(!textOptions.length || !imageOptions.length) && <Alert type="warning" showIcon title={t("story.missingModels")} description={t("story.onlyConnectedModelsListed", { flowboard: flowboardReady ? t("config.preferences.statusConnected") : t("config.preferences.statusUnavailable"), codex: canvasAgentConnected ? t("config.preferences.statusConnected") : t("config.preferences.statusUnavailable") })} />}
                    <Button type="text" disabled={busy} onClick={() => useConfigStore.getState().openConfigDialog(false, "channels")}>{t("story.manageModels")}</Button>
                    {needsCanvasAgent && <Button type="text" disabled={busy} onClick={() => useAgentStore.getState().openPanel()}>{t("config.preferences.openCanvasAgent")}</Button>}
                    {(!textOptions.length || !imageOptions.length) && <Button type="text" disabled={busy} onClick={() => useConfigStore.getState().openConfigDialog(false, "preferences")}>{t("config.preferences.connectionSettings")}</Button>}
                    <p className="text-xs text-muted-foreground">{t("story.defaults", { size: config.size })}</p>
                    <Button type="primary" loading={busy} disabled={!source.trim() || !textModel || !imageModel} onClick={() => void controller.start(source, style, textModel, imageModel)}>{t("story.start")}</Button>
                </> : <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div><strong>{workflow.plan?.title || t("story.title")}</strong><div className="mt-1 text-xs text-muted-foreground">{t(`story.status.${busy ? workflow.status : workflow.status === "running" || workflow.status === "analyzing" ? "paused" : workflow.status}`)} · {complete}/{workflow.tasks.length}</div><p className="mt-1 text-xs text-muted-foreground">{t("story.workflowModels", { textModel: modelOptionLabel(config, workflow.settings.textModel), imageModel: modelOptionLabel(config, workflow.settings.imageModel) })}</p><p className="m-0 text-xs text-muted-foreground">{t("story.workflowSnapshotHint")}</p></div>
                        {busy ? <Button onClick={controller.pause}>{t("story.pause")}</Button> : workflow.status === "review" && reviewPlan ? <Button type="primary" onClick={() => controller.approvePlan(reviewPlan, reviewStyle)}>{t("story.approve")}</Button> : workflow.status !== "completed" && <Button type="primary" disabled={Boolean(workflow.plan) && !canContinuePending} onClick={() => void controller.resume()}>{t(workflow.plan ? "story.resume" : "story.reanalyze")}</Button>}
                    </div>
                    <Progress percent={workflow.tasks.length ? Math.round(complete / workflow.tasks.length * 100) : 0} status={busy ? "active" : workflow.status === "attention" ? "exception" : undefined} />
                    {workflow.status === "review" && reviewPlan ? <section className="max-h-[68vh] space-y-4 overflow-y-auto rounded-xl border border-border p-4">
                        <div><h3 className="m-0 text-base font-semibold">{t("story.reviewTitle")}</h3><p className="mb-0 mt-1 text-sm text-muted-foreground">{t("story.reviewHint")}</p><Tag className="mt-2">{t("story.totalDuration", { seconds: totalDurationSeconds })}</Tag></div>
                        <label className="block space-y-2"><span>{t("story.storyboardTitle")}</span><Input value={reviewPlan.title} onChange={(event) => setReviewPlan((plan) => plan && ({ ...plan, title: event.target.value }))} /></label>
                        <label className="block space-y-2"><span>{t("story.style")}</span><Input value={reviewStyle} onChange={(event) => setReviewStyle(event.target.value)} /></label>
                        <div className="space-y-3">
                            {reviewPlan.characters.map((character) => {
                                const reference = workflowReferences.find((item) => item.id === character.referenceId);
                                return <article key={character.id} className="space-y-3 rounded-lg border border-border p-3">
                                    <div className="flex items-center gap-3">
                                        {reference?.image.url && <img src={reference.image.url} alt={reference.name} className="size-14 rounded-md object-cover" />}
                                        <div className="min-w-0 flex-1"><p className="m-0 text-xs text-muted-foreground">{t("story.character")}</p><Input className="mt-1" value={character.name} onChange={(event) => updateCharacter(character.id, { name: event.target.value })} /></div>
                                        {reference && <div className="flex flex-wrap justify-end gap-1"><Tag>{t(reference.role === "main" ? "canvas.project.mainCharacter" : "canvas.project.supportingCharacter")}</Tag><Tag color="success">{t("story.referenceMatched", { name: reference.name })}</Tag></div>}
                                    </div>
                                    <label className="block space-y-2"><span className="text-xs text-muted-foreground">{t("story.referenceImage")}</span><Select className="w-full" value={character.referenceId || ""} options={[{ value: "", label: t("story.noReference") }, ...workflowReferences.filter((item) => !reviewPlan.characters.some((other) => other.id !== character.id && other.referenceId === item.id)).map((item) => ({ value: item.id, label: `${item.name} · ${t(item.role === "main" ? "canvas.project.mainCharacter" : "canvas.project.supportingCharacter")}` }))]} onChange={(referenceId: string) => updateCharacter(character.id, { referenceId: referenceId || null })} />{reference && <p className="m-0 text-xs text-muted-foreground">{reference.description}</p>}</label>
                                    <label className="block space-y-2"><span className="text-xs text-muted-foreground">{t("story.profile")}</span><Input.TextArea rows={2} value={character.description} onChange={(event) => updateCharacter(character.id, { description: event.target.value })} /></label>
                                    {!reference && <label className="block space-y-2"><span className="text-xs text-muted-foreground">{t("story.characterPrompt")}</span><Input.TextArea rows={2} value={character.prompt} onChange={(event) => updateCharacter(character.id, { prompt: event.target.value })} /></label>}
                                </article>;
                            })}
                        </div>
                        <div className="space-y-3">
                            {reviewPlan.scenes.map((scene, index) => <article key={scene.id} className="space-y-3 rounded-lg border border-border p-3">
                                <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-1"><strong>{t("story.sceneNumber", { number: index + 1 })}</strong><Button type="text" size="small" aria-label={t("story.moveSceneUp")} disabled={index === 0} icon={<ArrowUp className="size-4" />} onClick={() => moveScene(index, -1)} /><Button type="text" size="small" aria-label={t("story.moveSceneDown")} disabled={index === reviewPlan.scenes.length - 1} icon={<ArrowDown className="size-4" />} onClick={() => moveScene(index, 1)} /></div><label className="flex items-center gap-2 text-xs text-muted-foreground"><span>{t("story.duration")}</span><InputNumber min={1} precision={0} value={scene.durationSeconds} onChange={(durationSeconds) => durationSeconds && updateScene(scene.id, { durationSeconds })} /></label></div>
                                <label className="block space-y-2"><span className="text-xs text-muted-foreground">{t("story.sceneTitle")}</span><Input value={scene.title} onChange={(event) => updateScene(scene.id, { title: event.target.value })} /></label>
                                <label className="block space-y-2"><span className="text-xs text-muted-foreground">{t("story.sceneExcerpt")}</span><Input.TextArea rows={2} value={scene.sourceText} onChange={(event) => updateScene(scene.id, { sourceText: event.target.value })} /></label>
                                <label className="block space-y-2"><span className="text-xs text-muted-foreground">{t("story.cast")}</span><Select className="w-full" mode="multiple" value={scene.characterIds} options={reviewPlan.characters.map((character) => ({ value: character.id, label: character.name }))} onChange={(characterIds: string[]) => updateScene(scene.id, { characterIds })} /></label>
                                <div className="space-y-2"><div className="flex items-center justify-between gap-2"><strong className="text-xs">{t("story.dialogue")}</strong><Button type="text" size="small" icon={<Plus className="size-4" />} onClick={() => updateScene(scene.id, { dialogue: [...scene.dialogue, { speakerId: scene.characterIds[0] || "narrator", text: "" }] })}>{t("story.addDialogue")}</Button></div>
                                    {scene.dialogue.map((line, lineIndex) => <div key={`${scene.id}:${lineIndex}`} className="grid gap-2 sm:grid-cols-[180px_1fr_auto]"><Select aria-label={t("story.speaker")} value={line.speakerId} options={speakerOptions(scene.characterIds)} onChange={(speakerId) => updateScene(scene.id, { dialogue: scene.dialogue.map((item, index) => index === lineIndex ? { ...item, speakerId } : item) })} /><Input aria-label={t("story.dialogueText")} placeholder={t("story.dialogueText")} value={line.text} onChange={(event) => updateScene(scene.id, { dialogue: scene.dialogue.map((item, index) => index === lineIndex ? { ...item, text: event.target.value } : item) })} /><Button type="text" danger aria-label={t("story.removeDialogue")} icon={<Trash2 className="size-4" />} onClick={() => updateScene(scene.id, { dialogue: scene.dialogue.filter((_item, index) => index !== lineIndex) })} /></div>)}
                                </div>
                                <label className="block space-y-2"><span className="text-xs text-muted-foreground">{t("story.prompt")}</span><Input.TextArea rows={3} value={scene.prompt} onChange={(event) => updateScene(scene.id, { prompt: event.target.value })} /></label>
                            </article>)}
                        </div>
                        <Button type="primary" onClick={() => controller.approvePlan(reviewPlan, reviewStyle)}>{t("story.approve")}</Button>
                    </section> : <>
                        <p className="text-xs text-muted-foreground">{t("story.resumeHint")}</p>
                        {hasRetryableTasks && !canContinuePending && !busy && <Alert type="warning" showIcon title={t("story.retryFailedHint")} />}
                        {workflow.plan && <div><p className="text-xs text-muted-foreground">{t("story.graphHint")}</p><Button type="text" disabled={busy} onClick={() => void controller.restoreGraph()}>{t("story.restoreGraph")}</Button></div>}
                        <div className="max-h-[50vh] space-y-3 overflow-y-auto">
                            {workflow.tasks.map((task) => {
                                const entity = task.kind === "character" ? workflow.plan!.characters.find((item) => item.id === task.entityId)! : workflow.plan!.scenes.find((item) => item.id === task.entityId)!;
                                const cast = "characterIds" in entity ? entity.characterIds.map((id) => workflow.plan!.characters.find((item) => item.id === id)!.name).join(", ") : entity.role;
                                return <div key={task.id} className="rounded-lg border border-border p-3">
                                    <div className="flex items-center justify-between gap-3"><strong className="text-sm">{"name" in entity ? entity.name : `${entity.order}. ${entity.title}`}</strong><Tag>{task.imageOrigin === "provided" ? t("story.suppliedReference") : t(`story.status.${task.status === "running" && !busy ? "interrupted" : task.status}`)}</Tag></div>
                                    <p className="mt-1 text-xs text-muted-foreground">{t(`story.${task.kind}`)} · {cast || t("story.noCast")}{"durationSeconds" in entity ? ` · ${t("story.durationShort", { seconds: entity.durationSeconds })}` : ""}</p>
                                    {"description" in entity && <p className="mt-2 text-sm">{entity.description}</p>}
                                    {"sourceText" in entity && <><p className="mt-2 text-sm italic">{entity.sourceText}</p><p className="mt-1 text-xs text-muted-foreground">{entity.dialogue.map((line) => `${line.speakerId === "narrator" ? t("story.narrator") : workflow.plan!.characters.find((character) => character.id === line.speakerId)?.name}: ${line.text}`).join(" · ")}</p></>}
                                    {task.error && <p className="mt-2 text-sm text-destructive">{task.error}</p>}
                                    {task.status === "blocked" && <p className="mt-2 text-sm text-muted-foreground">{t("story.blockedHint")}</p>}
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {(task.status === "failed" || task.status === "interrupted") && <Button size="small" type="primary" disabled={busy} onClick={() => void controller.retry(task.id, entity.prompt, "description" in entity ? entity.description : undefined, "characterIds" in entity ? entity.characterIds : undefined)}>{t("story.retryNow")}</Button>}
                                        <Button size="small" type="text" disabled={busy} onClick={() => setEditing({ id: task.id, prompt: entity.prompt, ...( "description" in entity ? { description: entity.description } : { characterIds: entity.characterIds }) })}>{t("story.editPrompt")}</Button>
                                    </div>
                                </div>;
                            })}
                            {workflow.rawPlan && !workflow.plan && <><details><summary>{t("story.rawPlan")}</summary><pre className="whitespace-pre-wrap break-words text-xs">{workflow.rawPlan}</pre></details><Button disabled={busy} onClick={() => setEditingPlan(workflow.rawPlan!)}>{t("story.repairPlan")}</Button></>}
                        </div>
                    </>}
                </>}
            </div>
        </Modal>
        <Modal title={t("story.editRetry")} open={Boolean(editing)} onCancel={() => setEditing(null)} onOk={() => { if (editing) void controller.retry(editing.id, editing.prompt, editing.description, editing.characterIds); setEditing(null); }} okText={t("story.retry")} okButtonProps={{ disabled: busy || !editing?.prompt.trim() }}>
            <p className="mb-3 text-sm text-muted-foreground">{t("story.invalidateHint")}</p>
            {editing?.description !== undefined && <label className="mb-3 block space-y-2"><span>{t("story.profile")}</span><Input.TextArea rows={4} value={editing.description} onChange={(event) => setEditing((current) => current && { ...current, description: event.target.value })} /></label>}
            {editing?.characterIds && <label className="mb-3 block space-y-2"><span>{t("story.cast")}</span><Select className="w-full" mode="multiple" value={editing.characterIds} options={workflow?.plan?.characters.map((character) => ({ value: character.id, label: character.name }))} onChange={(characterIds: string[]) => setEditing((current) => current && { ...current, characterIds })} /></label>}
            <Input.TextArea aria-label={t("story.prompt")} rows={9} value={editing?.prompt || ""} onChange={(event) => setEditing((current) => current && { ...current, prompt: event.target.value })} />
        </Modal>
        <Modal title={t("story.repairPlan")} open={editingPlan !== null} onCancel={() => setEditingPlan(null)} onOk={() => { if (editingPlan !== null) void controller.acceptPlan(editingPlan); setEditingPlan(null); }} okText={t("story.reviewTitle")} okButtonProps={{ disabled: busy || !editingPlan?.trim() }} width={800}>
            <Input.TextArea aria-label={t("story.rawPlan")} rows={18} value={editingPlan || ""} onChange={(event) => setEditingPlan(event.target.value)} />
        </Modal>
    </>;
}
