import { useState } from "react";
import { App, Button, Input, Modal, Select } from "antd";
import { Plus, Trash2 } from "lucide-react";
import { nanoid } from "nanoid";
import { useTranslation } from "react-i18next";

import { deleteStoredImages, uploadImage, type UploadedImage } from "@/services/image-storage";
import type { ProjectCharacterReference } from "@/types/story-workflow";

type CharacterDraft = { id: string; name: string; role: "main" | "supporting"; description: string; file?: File };

export function CanvasCreateProjectDialog({ open, defaultTitle, onCancel, onCreate }: { open: boolean; defaultTitle: string; onCancel: () => void; onCreate: (title: string, references: ProjectCharacterReference[]) => void }) {
    const { message } = App.useApp();
    const { t } = useTranslation();
    const [title, setTitle] = useState(defaultTitle);
    const [characters, setCharacters] = useState<CharacterDraft[]>([]);
    const [busy, setBusy] = useState(false);
    const incomplete = characters.some((item) => (item.name.trim() || item.description.trim() || item.file) && (!item.name.trim() || !item.file));

    const close = () => {
        setTitle(defaultTitle);
        setCharacters([]);
        onCancel();
    };

    const create = async () => {
        if (incomplete || busy) return;
        const uploaded: UploadedImage[] = [];
        setBusy(true);
        try {
            const references: ProjectCharacterReference[] = [];
            for (const character of characters) {
                if (!character.file || !character.name.trim()) continue;
                const image = await uploadImage(character.file);
                uploaded.push(image);
                references.push({ id: character.id, name: character.name.trim(), role: character.role, description: character.description.trim(), image });
            }
            onCreate(title.trim() || defaultTitle, references);
            setCharacters([]);
        } catch (error) {
            await deleteStoredImages(uploaded.flatMap((image) => image.storageKey ? [image.storageKey] : []));
            message.error(error instanceof Error ? error.message : t("canvas.project.referenceUploadFailed"));
        } finally {
            setBusy(false);
        }
    };

    return <Modal title={t("canvas.project.createTitle")} open={open} closable={!busy} maskClosable={!busy} keyboard={!busy} onCancel={close} onOk={() => void create()} okText={t("canvas.create")} okButtonProps={{ loading: busy, disabled: incomplete }} cancelButtonProps={{ disabled: busy }} width={720}>
        <div className="space-y-5" data-canvas-no-zoom>
            <label className="block space-y-2"><span>{t("canvas.project.name")}</span><Input value={title} onChange={(event) => setTitle(event.target.value)} disabled={busy} /></label>
            <section className="space-y-3">
                <div className="flex items-start justify-between gap-3"><div><h3 className="m-0 text-sm font-medium">{t("canvas.project.castReferences")}</h3><p className="mt-1 text-xs text-muted-foreground">{t("canvas.project.castReferencesHint")}</p></div><Button size="small" icon={<Plus className="size-4" />} disabled={busy} onClick={() => setCharacters((items) => [...items, { id: nanoid(), name: "", role: "supporting", description: "" }])}>{t("canvas.project.addCharacter")}</Button></div>
                {characters.map((character) => <div key={character.id} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-[1fr_150px_auto]">
                    <div className="space-y-2">
                        <Input aria-label={t("canvas.project.characterName")} placeholder={t("canvas.project.characterName")} value={character.name} disabled={busy} onChange={(event) => setCharacters((items) => items.map((item) => item.id === character.id ? { ...item, name: event.target.value } : item))} />
                        <Input.TextArea aria-label={t("canvas.project.characterDescription")} placeholder={t("canvas.project.characterDescription")} rows={2} value={character.description} disabled={busy} onChange={(event) => setCharacters((items) => items.map((item) => item.id === character.id ? { ...item, description: event.target.value } : item))} />
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground"><input type="file" accept="image/*" disabled={busy} onChange={(event) => setCharacters((items) => items.map((item) => item.id === character.id ? { ...item, file: event.target.files?.[0] } : item))} />{character.file?.name || t("canvas.project.chooseCharacterImage")}</label>
                    </div>
                    <Select aria-label={t("canvas.project.characterRole")} value={character.role} disabled={busy} options={[{ value: "main", label: t("canvas.project.mainCharacter") }, { value: "supporting", label: t("canvas.project.supportingCharacter") }]} onChange={(role: CharacterDraft["role"]) => setCharacters((items) => items.map((item) => item.id === character.id ? { ...item, role } : item))} />
                    <Button type="text" danger aria-label={t("canvas.project.removeCharacter")} icon={<Trash2 className="size-4" />} disabled={busy} onClick={() => setCharacters((items) => items.filter((item) => item.id !== character.id))} />
                </div>)}
            </section>
            {incomplete && <p className="m-0 text-xs text-destructive">{t("canvas.project.characterNeedsNameAndImage")}</p>}
        </div>
    </Modal>;
}
