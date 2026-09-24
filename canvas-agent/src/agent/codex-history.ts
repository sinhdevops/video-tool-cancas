import { field } from "../utils/value.js";
import type { CodexPlanUpdate } from "./codex-protocol.js";

type AgentHistoryMessage = { id: string; itemId: string; threadId: string; turnId: string; role: "user" | "assistant" | "tool" | "error"; title?: string; text: string; detail?: unknown; activityItems?: Record<string, string> };
export type CodexSupplementalHistoryItem = { threadId: string; turnId: string; itemId: string; sequence?: number; item: Record<string, unknown> };
export type CodexSupplementalHistoryTurn = { threadId: string; turnId: string; turn: Record<string, unknown> };
export type CodexSupplementalHistory = { items: CodexSupplementalHistoryItem[]; turns: CodexSupplementalHistoryTurn[] };

const emptySupplementalHistory: CodexSupplementalHistory = { items: [], turns: [] };

/** Convert a Codex thread into the summary required by the list view. */
export function summarizeCodexThread(thread: unknown) {
    const status = field(thread, "status");
    return {
        id: String(field(thread, "id") || ""),
        sessionId: String(field(thread, "sessionId") || ""),
        preview: displayUserText(String(field(thread, "preview") || "")),
        name: stringOrNull(field(thread, "name")),
        cwd: String(field(thread, "cwd") || ""),
        status: typeof status === "string" ? status : String(field(status, "type") || ""),
        source: field(thread, "source"),
        threadSource: field(thread, "threadSource"),
        createdAt: Number(field(thread, "createdAt") || 0),
        updatedAt: Number(field(thread, "updatedAt") || 0),
    };
}

/** Return completed turns whose persisted history can be treated as authoritative. */
export function settledTurnIds(thread: unknown, supplementalHistory: CodexSupplementalHistory = emptySupplementalHistory) {
    return mergeHistoryTurns(thread, supplementalHistory).flatMap((turn) => {
        const id = String(field(turn, "id") || "");
        return id && isSettledTurn(turn) ? [id] : [];
    });
}

/** Convert Codex turn items into web chat history. */
export function threadMessages(thread: unknown, planUpdates: CodexPlanUpdate[] = [], supplementalHistory: CodexSupplementalHistory = emptySupplementalHistory): AgentHistoryMessage[] {
    const threadId = String(field(thread, "id") || "");
    if (!threadId) return [];
    const turns = mergeHistoryTurns(thread, supplementalHistory);
    const plansByTurn = new Map(planUpdates.map((item) => [item.turnId, item]));
    const supplementalByTurn = new Map<string, CodexSupplementalHistoryItem[]>();
    supplementalHistory.items.filter((item) => item.threadId === threadId).forEach((item) => supplementalByTurn.set(item.turnId, [...(supplementalByTurn.get(item.turnId) || []), item]));
    const messages: AgentHistoryMessage[] = [];
    turns.forEach((turn) => {
        const turnId = String(field(turn, "id") || "");
        if (!turnId || !isSettledTurn(turn)) return;
        const turnError = String(field(field(turn, "error"), "message") || "").trim();
        const items = mergeHistoryItems(arrayValue(field(turn, "items")), supplementalByTurn.get(turnId) || []);
        const push = (message: Omit<AgentHistoryMessage, "itemId" | "threadId" | "turnId">) => messages.push({ ...message, id: historyMessageId(threadId, turnId, message.id), itemId: message.id, threadId, turnId });
        const planMessage = structuredPlanMessage(plansByTurn.get(turnId) || { threadId, turnId, explanation: stringOrNull(field(turn, "explanation")), plan: arrayValue(field(turn, "plan")) as CodexPlanUpdate["plan"], turnStatus: String(field(turn, "status") || "") }, threadId);
        const reasoningItems = items.flatMap((item) => {
            if (field(item, "type") !== "reasoning") return [];
            const id = String(field(item, "id") || "");
            const text = readableText(field(item, "summary"));
            return id && text ? [{ id, text, status: itemStatus(item, itemErrorMessage(item)) }] : [];
        });
        const reasoningText = reasoningItems.map((item) => item.text).join("\n\n");
        const reasoningStatus = aggregateItemStatus(reasoningItems.map((item) => item.status));
        const itemErrors = items.flatMap((item) => field(item, "type") === "error" ? [readableText(field(item, "message"))] : []).filter(Boolean);
        const itemError = itemErrors[itemErrors.length - 1] || "";
        let userAdded = false;
        let planAdded = false;
        let reasoningAdded = false;
        const explicitUserText = displayUserText(String(field(turn, "messageText") || ""));
        const fallbackUserText = explicitUserText || displayUserText(String(field(turn, "input") || ""));
        if (fallbackUserText && (explicitUserText || !items.some((item) => field(item, "type") === "userMessage"))) {
            push({ id: "synthetic:user", role: "user", text: fallbackUserText });
            userAdded = true;
            if (planMessage) {
                messages.push(planMessage);
                planAdded = true;
            }
        }
        items.forEach((item) => {
            const type = String(field(item, "type") || "");
            const id = String(field(item, "id") || "");
            if (!id) return;
            if (type === "userMessage") {
                const text = displayUserText(userInputText(field(item, "content")));
                if (text && !userAdded) {
                    push({ id: "synthetic:user", role: "user", text });
                    userAdded = true;
                }
                if (planMessage && !planAdded) {
                    messages.push(planMessage);
                    planAdded = true;
                }
            }
            if (type === "agentMessage") {
                const text = String(field(item, "text") || "").trim();
                if (text) push({ id, role: "assistant", title: "Codex", text });
            }
            if (type === "mcpToolCall") {
                const tool = String(field(item, "tool") || "Tool call");
                const error = String(field(field(item, "error"), "message") || "");
                const input = toolArguments(field(item, "arguments"));
                push({ id, role: "tool", title: toolName(tool), text: error || toolHistorySummary(tool, item, input), detail: toolHistoryDetail(tool, item, input, error) });
            }
            if (type === "commandExecution") {
                const command = String(field(item, "command") || "").trim();
                const detail = commandDetail(item);
                push({ id, role: "tool", title: "Run command", text: command || (detail.status === "failed" ? "Command failed" : "Command completed"), detail });
            }
            if (type === "fileChange") {
                const changes = arrayValue(field(item, "changes"));
                const error = itemErrorMessage(item);
                push({ id, role: "tool", title: "Edit files", text: error || fileChangeSummary(changes), detail: { kind: "file", status: itemStatus(item, error), files: changes.map((change) => ({ path: String(field(change, "path") || "Unknown file"), action: changeKind(field(change, "kind")) })), ...(error ? { output: error } : {}) } });
            }
            if (type === "reasoning" && reasoningText && !reasoningAdded) {
                const sourceItemIds = reasoningItems.map((item) => item.id);
                push({ id: "synthetic:reasoning", role: "tool", title: "Reasoning summary", text: reasoningText, activityItems: Object.fromEntries(reasoningItems.map((item) => [item.id, item.text])), detail: { kind: "reasoning", status: reasoningStatus, sourceItemIds } });
                reasoningAdded = true;
            }
            if (type === "plan") {
                const text = String(field(item, "text") || "").trim();
                const error = itemErrorMessage(item);
                if (text || error) push({ id, role: "tool", title: "Execution plan", text: error || text, detail: { kind: "plan", status: itemStatus(item, error), ...(error ? { output: error } : {}) } });
            }
            if (type === "webSearch") {
                const error = itemErrorMessage(item);
                push({ id, role: "tool", title: "Search information", text: error || webSearchSummary(item), detail: { kind: "search", status: itemStatus(item, error), rows: webSearchRows(item), ...(error ? { output: error } : {}) } });
            }
            if (type === "imageView") {
                const error = itemErrorMessage(item);
                push({ id, role: "tool", title: "View image", text: error || String(field(item, "path") || "Image viewed"), detail: { kind: "image", status: itemStatus(item, error), ...(error ? { output: error } : {}) } });
            }
            if (type === "imageGeneration") {
                const error = String(field(field(item, "error"), "message") || "");
                const normalizedStatus = itemStatus(item, error);
                push({ id, role: "tool", title: "Built-in image generation", text: error || (normalizedStatus === "failed" ? "Image generation failed" : "Image generation completed"), detail: { kind: "image", status: normalizedStatus, savedPath: field(item, "savedPath"), ...(error ? { output: error } : {}) } });
            }
            if (type === "contextCompaction") {
                const error = itemErrorMessage(item);
                push({ id, role: "tool", title: "Compact context", text: error || "Conversation context compacted; continuing the task", detail: { kind: "context", status: itemStatus(item, error), ...(error ? { output: error } : {}) } });
            }
            if (type === "dynamicToolCall") {
                const tool = String(field(item, "tool") || "");
                const title = toolName(tool);
                const error = itemErrorMessage(item);
                push({ id, role: "tool", title, text: error || readableText(field(item, "contentItems")), detail: toolHistoryDetail(tool, item, toolArguments(field(item, "arguments")), error) });
            }
            if (type === "collabToolCall" || type === "collabAgentToolCall") {
                const error = String(field(field(item, "error"), "message") || "");
                const normalizedStatus = itemStatus(item, error);
                push({ id, role: "tool", title: "Collaboration", text: error || (normalizedStatus === "failed" ? "Collaboration task failed" : "Collaboration task completed"), detail: { kind: "tool", status: normalizedStatus, ...(error ? { output: error } : {}) } });
            }
        });
        if (planMessage && !planAdded) messages.push(planMessage);
        if (itemError || turnError) {
            const error = userFacingCodexError(turnError || itemError);
            push({ id: "synthetic:error", role: "error", title: error.title, text: error.text });
        }
    });
    return latestCompleteTurns(messages.filter((item) => item.text || item.role === "tool"), 120);
}

/** Merge standard turns with locally persisted terminal events, preferring fields from standard history. */
function mergeHistoryTurns(thread: unknown, supplementalHistory: CodexSupplementalHistory) {
    const threadId = String(field(thread, "id") || "");
    const standardTurns = arrayValue(field(thread, "turns"));
    const supplementalTurns = supplementalHistory.turns.filter((entry) => entry.threadId === threadId && entry.turnId);
    const supplementalById = new Map(supplementalTurns.map((entry) => [entry.turnId, entry.turn]));
    const standardIds = new Set(standardTurns.map((turn) => String(field(turn, "id") || "")).filter(Boolean));
    return [
        ...standardTurns.map((turn) => {
            const turnId = String(field(turn, "id") || "");
            const supplemental = supplementalById.get(turnId);
            return supplemental ? mergeHistoryTurn(turn, supplemental) : turn;
        }),
        ...supplementalTurns.filter((entry) => !standardIds.has(entry.turnId)).map((entry) => entry.turn),
    ];
}

/** Do not downgrade a terminal state with a temporary state that standard history has not fully materialized. */
function mergeHistoryTurn(standard: unknown, supplemental: Record<string, unknown>) {
    const merged = mergeHistoryItem(standard, supplemental);
    const standardStatus = String(field(standard, "status") || "");
    const supplementalStatus = String(field(supplemental, "status") || "");
    if (!isSettledStatus(standardStatus) && isSettledStatus(supplementalStatus)) merged.status = supplementalStatus;
    return merged;
}

/** Use Codex standard history as authoritative and only add realtime items omitted by the persisted thread projection within the same turn. */
function mergeHistoryItems(items: unknown[], supplementalItems: CodexSupplementalHistoryItem[]) {
    const supplemental = supplementalItems
        .filter((entry) => entry.itemId)
        .map((entry, index) => ({ ...entry, item: normalizeSupplementalItem(entry.item), fallbackIndex: index }))
        .sort(compareSupplementalEntries);
    items = removeCorruptedHistoryDuplicates(items, supplemental);
    items = reconcileHistoryItemIds(items, supplemental);
    const standardIds = new Set(items.map((item) => String(field(item, "id") || "")).filter(Boolean));
    const supplementalById = new Map(supplemental.map((entry) => [entry.itemId, entry]));
    const mergedStandard = items.map((item) => {
        const id = String(field(item, "id") || "");
        const supplementalEntry = id ? supplementalById.get(id) : undefined;
        return supplementalEntry ? mergeHistoryItem(item, supplementalEntry.item) : item;
    });
    const sequenced = supplemental.filter((entry) => entry.sequence !== undefined);
    let merged = sequenced.length ? mergeSequencedItems(mergedStandard, sequenced) : mergedStandard;
    supplemental.forEach((entry, index) => {
        if (standardIds.has(entry.itemId) || entry.sequence !== undefined) return;
        const nextStandardId = supplemental.slice(index + 1).find((candidate) => standardIds.has(candidate.itemId))?.itemId;
        const insertAt = nextStandardId ? merged.findIndex((candidate) => String(field(candidate, "id") || "") === nextStandardId) : -1;
        if (insertAt >= 0) merged.splice(insertAt, 0, entry.item);
        else merged.push(entry.item);
    });
    return merged;
}

/** thread/read rewrites some item IDs; recover stable realtime-event identities by type, content, and occurrence order. */
function reconcileHistoryItemIds(items: unknown[], supplementalItems: CodexSupplementalHistoryItem[]) {
    const supplementalById = new Map(supplementalItems.map((entry) => [entry.itemId, entry]));
    const reservedIds = new Set(items.map((item) => String(field(item, "id") || "")).filter((id) => supplementalById.has(id)));
    const candidates = new Map<string, CodexSupplementalHistoryItem[]>();
    supplementalItems.forEach((entry) => {
        if (reservedIds.has(entry.itemId)) return;
        const identity = historyItemIdentity(entry.item);
        if (identity) candidates.set(identity, [...(candidates.get(identity) || []), entry]);
    });
    const replacements = new Map<number, string>();
    const usedSupplementalIds = new Set(reservedIds);
    items.forEach((item, index) => {
        const id = String(field(item, "id") || "");
        if (!id || supplementalById.has(id)) return;
        const identity = historyItemIdentity(item);
        const candidate = identity ? candidates.get(identity)?.shift() : undefined;
        if (!candidate || usedSupplementalIds.has(candidate.itemId)) return;
        replacements.set(index, candidate.itemId);
        usedSupplementalIds.add(candidate.itemId);
    });
    const remainingStandard = new Map<string, number[]>();
    items.forEach((item, index) => {
        const id = String(field(item, "id") || "");
        if (!id || supplementalById.has(id) || replacements.has(index)) return;
        const type = historyItemType(item);
        if (type) remainingStandard.set(type, [...(remainingStandard.get(type) || []), index]);
    });
    const remainingSupplemental = new Map<string, CodexSupplementalHistoryItem[]>();
    supplementalItems.forEach((entry) => {
        if (usedSupplementalIds.has(entry.itemId)) return;
        const type = historyItemType(entry.item);
        if (type) remainingSupplemental.set(type, [...(remainingSupplemental.get(type) || []), entry]);
    });
    remainingStandard.forEach((standardIndexes, type) => {
        const supplemental = remainingSupplemental.get(type) || [];
        if (standardIndexes.length === supplemental.length) {
            standardIndexes.forEach((index, position) => {
                const entry = supplemental[position];
                replacements.set(index, entry.itemId);
                usedSupplementalIds.add(entry.itemId);
            });
            return;
        }
        if (supplemental.length !== 1) return;
        const corrupted = standardIndexes.filter((index) => hasReplacementCharacter(items[index]));
        if (corrupted.length === 1) {
            replacements.set(corrupted[0], supplemental[0].itemId);
            usedSupplementalIds.add(supplemental[0].itemId);
        }
    });
    return items.map((item, index) => {
        const itemId = replacements.get(index);
        if (!itemId || !item || typeof item !== "object" || Array.isArray(item)) return item;
        return { ...(item as Record<string, unknown>), id: itemId };
    });
}

function historyItemType(item: unknown) {
    const type = String(field(normalizeSupplementalItem(item && typeof item === "object" && !Array.isArray(item) ? item as Record<string, unknown> : {}), "type") || "");
    return type;
}

function hasReplacementCharacter(item: unknown) {
    const value = item && typeof item === "object" && !Array.isArray(item) ? item as Record<string, unknown> : {};
    return [value.text, value.summary, value.message, value.aggregatedOutput].some((fieldValue) => readableText(fieldValue).includes("\uFFFD"));
}

/** thread/read can occasionally return both corrupted temporary items and materialized items; keep only stable copies confirmed by supplemental history. */
function removeCorruptedHistoryDuplicates(items: unknown[], supplementalItems: CodexSupplementalHistoryItem[]) {
    const standardIds = new Set(items.map((item) => String(field(item, "id") || "")).filter(Boolean));
    const stableItems = supplementalItems.filter((entry) => standardIds.has(entry.itemId) && !hasReplacementCharacter(entry.item));
    return items.filter((item) => {
        if (!hasReplacementCharacter(item)) return true;
        const identity = comparableHistoryText(item);
        if (identity.length < 8) return true;
        return !stableItems.some((entry) => historyItemType(entry.item) === historyItemType(item) && comparableHistoryText(entry.item) === identity);
    });
}

function comparableHistoryText(item: unknown) {
    const value = item && typeof item === "object" && !Array.isArray(item) ? item as Record<string, unknown> : {};
    const type = historyItemType(value);
    const text = type === "agentMessage" ? value.text : type === "reasoning" ? value.summary : type === "plan" ? value.text : "";
    return readableText(text).normalize("NFKC").toLocaleLowerCase().replace(/[\uFFFD\p{P}\p{S}\p{Z}]+/gu, "");
}

/** Use only stable semantic fields from the message itself, not status, result, or temporary projection IDs. */
function historyItemIdentity(item: unknown) {
    const normalized = normalizeSupplementalItem(item && typeof item === "object" && !Array.isArray(item) ? item as Record<string, unknown> : {});
    const type = String(field(normalized, "type") || "");
    let value: unknown;
    if (type === "agentMessage") value = String(field(normalized, "text") || "").trim();
    else if (type === "reasoning") value = readableText(field(normalized, "summary"));
    else if (type === "plan") value = String(field(normalized, "text") || "").trim();
    else if (type === "mcpToolCall" || type === "dynamicToolCall") value = [field(normalized, "tool"), toolArguments(field(normalized, "arguments"))];
    else if (type === "commandExecution") value = String(field(normalized, "command") || "").trim();
    else if (type === "fileChange") value = arrayValue(field(normalized, "changes")).map((change) => [field(change, "path"), field(change, "kind")]);
    else if (type === "collabToolCall" || type === "collabAgentToolCall") value = [field(normalized, "tool"), field(normalized, "prompt"), field(normalized, "receiverThreadId"), field(normalized, "receiverAgentId")];
    else if (type === "webSearch") value = [field(normalized, "query"), field(field(normalized, "action"), "type"), field(field(normalized, "action"), "query"), field(field(normalized, "action"), "url"), field(field(normalized, "action"), "pattern")];
    else if (type === "imageView") value = field(normalized, "path");
    else if (type === "imageGeneration") value = field(normalized, "prompt") || field(normalized, "savedPath");
    else if (type === "contextCompaction") value = true;
    else return "";
    return `${type}\0${JSON.stringify(stableHistoryValue(value))}`;
}

function stableHistoryValue(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(stableHistoryValue);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, stableHistoryValue(item)]));
    return value;
}

function mergeSequencedItems(standardItems: unknown[], supplementalItems: CodexSupplementalHistoryItem[]) {
    const byId = new Map(supplementalItems.map((entry) => [entry.itemId, entry]));
    const emitted = new Set<string>();
    const merged: unknown[] = [];
    standardItems.forEach((item) => {
        const id = String(field(item, "id") || "");
        const sequence = id ? byId.get(id)?.sequence : undefined;
        if (sequence !== undefined) {
            supplementalItems.forEach((entry) => {
                if (entry.sequence !== undefined && entry.sequence < sequence && !emitted.has(entry.itemId)) {
                    merged.push(findStandardItem(standardItems, entry.itemId) || entry.item);
                    emitted.add(entry.itemId);
                }
            });
            if (emitted.has(id)) return;
            if (id) emitted.add(id);
            merged.push(item);
            return;
        }
        merged.push(item);
    });
    supplementalItems.forEach((entry) => {
        if (!emitted.has(entry.itemId)) merged.push(entry.item);
    });
    return merged;
}

function findStandardItem(items: unknown[], itemId: string) {
    return items.find((item) => String(field(item, "id") || "") === itemId);
}

function compareSupplementalEntries(left: CodexSupplementalHistoryItem & { fallbackIndex: number }, right: CodexSupplementalHistoryItem & { fallbackIndex: number }) {
    if (left.sequence !== undefined && right.sequence !== undefined && left.sequence !== right.sequence) return left.sequence - right.sequence;
    if (left.sequence !== undefined) return -1;
    if (right.sequence !== undefined) return 1;
    return left.fallbackIndex - right.fallbackIndex;
}

/** Prefer standard-history fields; supplemental events only fill fields omitted by standard history. */
function mergeHistoryItem(standard: unknown, supplemental: Record<string, unknown>) {
    if (!standard || typeof standard !== "object" || Array.isArray(standard)) return supplemental;
    const merged = { ...supplemental };
    Object.entries(standard as Record<string, unknown>).forEach(([key, value]) => {
        const supplementalValue = merged[key];
        if (typeof value === "string" && typeof supplementalValue === "string" && value.includes("\uFFFD") && !supplementalValue.includes("\uFFFD")) return;
        if (value !== undefined) merged[key] = value;
    });
    return merged;
}

/** Convert realtime snake_case event types back to the camelCase types used by thread/read. */
function normalizeSupplementalItem(item: Record<string, unknown>) {
    const type = String(field(item, "type") || "");
    const normalizedType = supplementalItemTypes[type] || type;
    return normalizedType === type ? item : { ...item, type: normalizedType };
}

const supplementalItemTypes: Record<string, string> = {
    agent_message: "agentMessage",
    mcp_tool_call: "mcpToolCall",
    command_execution: "commandExecution",
    file_change: "fileChange",
    dynamic_tool_call: "dynamicToolCall",
    collab_tool_call: "collabToolCall",
    web_search: "webSearch",
    image_view: "imageView",
    image_generation: "imageGeneration",
    context_compaction: "contextCompaction",
};

/** Trim recent history only at complete turn boundaries so the list never begins in the middle of a turn. */
function latestCompleteTurns(messages: AgentHistoryMessage[], limit: number) {
    const turns: AgentHistoryMessage[][] = [];
    messages.forEach((message) => {
        const current = turns.at(-1);
        if (!current || current[0].turnId !== message.turnId) turns.push([message]);
        else current.push(message);
    });
    const selected: AgentHistoryMessage[][] = [];
    let count = 0;
    for (let index = turns.length - 1; index >= 0; index -= 1) {
        const turn = turns[index];
        if (selected.length && count + turn.length > limit) break;
        selected.unshift(turn);
        count += turn.length;
    }
    return selected.flat();
}

function isSettledTurn(turn: unknown) {
    return isSettledStatus(String(field(turn, "status") || ""));
}

function isSettledStatus(status: string) {
    return ["completed", "failed", "interrupted", "cancelled", "canceled"].includes(status);
}

/** Convert a structured task plan into a chat progress card. */
function structuredPlanMessage(update: CodexPlanUpdate, threadId: string): AgentHistoryMessage | null {
    const tasks = arrayValue(update.plan).flatMap((item) => {
        const step = String(field(item, "step") || "").trim();
        return step ? [{ step, status: String(field(item, "status") || "pending") }] : [];
    });
    if (!tasks.length) return null;
    const completed = tasks.filter((item) => item.status === "completed").length;
    return {
        id: historyMessageId(threadId, update.turnId, "synthetic:plan"),
        itemId: "synthetic:plan",
        threadId,
        turnId: update.turnId,
        role: "tool",
        title: "Task progress",
        text: `Completed ${completed}/${tasks.length} items`,
        detail: { kind: "todo", status: planStatus(tasks, update.turnStatus), tasks, explanation: update.explanation || "" },
    };
}

/** Generate a chat message ID unique across threads and turns. */
function historyMessageId(threadId: string, turnId: string, itemId: string) {
    return `${threadId}:${turnId}:${itemId}`;
}

/** Generate task-card status from step and turn state. */
function planStatus(tasks: Array<{ status: string }>, turnStatus?: string) {
    if (turnStatus === "failed") return "failed";
    if (turnStatus === "interrupted") return "interrupted";
    if (tasks.every((item) => item.status === "completed")) return "completed";
    return turnStatus === "completed" ? "finished" : "inProgress";
}

/** Convert common Codex errors into user-readable messages. */
function userFacingCodexError(message: string) {
    if (/selected model is at capacity/i.test(message)) return { title: "Model temporarily busy", text: "The selected model is receiving too many requests. Try again later or switch models." };
    return { title: "Task failed", text: message || "Codex could not complete this task. Try again later." };
}

/** Extract text and attachment placeholders from user input items. */
function userInputText(content: unknown) {
    const items = arrayValue(content);
    const text = items
        .map((item) => {
            const type = String(field(item, "type") || "");
            if (type === "text") return String(field(item, "text") || "");
            if (type === "image" || type === "localImage") return "Image attachment";
            if (type === "mention") return `@${String(field(item, "name") || "File")}`;
            return "";
        })
        .filter(Boolean)
        .join("\n");
    return text.trim();
}

/** Remove the Agent preamble appended to user messages by the legacy flow. */
function displayUserText(text: string) {
    const value = text.trim();
    const marker = "User request:";
    const index = value.lastIndexOf(marker);
    const prompt = index >= 0 ? value.slice(index + marker.length) : value;
    return prompt.split("\n\nImage attachments available for this turn (in image-input order):", 1)[0].trim();
}

/** Convert an unknown value to an array. */
function arrayValue(value: unknown) {
    return Array.isArray(value) ? value : [];
}

/** Keep a non-empty string as a string; otherwise return null. */
function stringOrNull(value: unknown) {
    return typeof value === "string" && value.trim() ? value : null;
}

/** Generate user-readable command execution details. */
function commandDetail(item: unknown) {
    const error = String(field(field(item, "error"), "message") || "");
    const status = String(field(item, "status") || "completed");
    const exitCode = field(item, "exitCode");
    const failed = Boolean(error) || field(item, "success") === false || status === "failed" || status === "error" || (typeof exitCode === "number" && exitCode !== 0);
    const rows = [
        textRow("Working directory", field(item, "cwd")),
        textRow("Exit status", exitCode),
        durationRow(field(item, "durationMs")),
    ].filter(Boolean);
    return { kind: "command", status: failed ? "failed" : status, rows, output: error || String(field(item, "aggregatedOutput") || "").trim() };
}

/** Generate user-readable MCP tool details. */
function toolHistoryDetail(tool: string, item: unknown, input: unknown, error: string) {
    return { kind: "tool", status: itemStatus(item, error), rows: toolInputRows(tool, input), ...(error ? { output: error } : {}) };
}

function itemErrorMessage(item: unknown) {
    return String(field(field(item, "error"), "message") || "");
}

function itemStatus(item: unknown, error = "") {
    const status = String(field(item, "status") || "completed");
    return error || field(item, "success") === false || status === "failed" || status === "error" ? "failed" : status;
}

function aggregateItemStatus(statuses: string[]) {
    if (statuses.includes("failed")) return "failed";
    if (statuses.includes("interrupted")) return "interrupted";
    if (statuses.some((status) => ["inProgress", "in_progress", "running", "started", "pending"].includes(status))) return "inProgress";
    return "completed";
}

/** Generate a conversation result summary for an MCP tool. */
function toolHistorySummary(tool: string, item: unknown, input: unknown) {
    const result = parseToolResult(field(item, "result"));
    if (tool === "site_navigate") return `Opened ${routeName(String(field(input, "path") || "/"))}`;
    if (tool === "canvas_list_projects") return `${numberValue(field(result, "total"))} canvases`;
    if (tool === "canvas_get_state") {
        const nodes = arrayValue(field(result, "nodes"));
        const connections = arrayValue(field(result, "connections"));
        return Array.isArray(field(result, "nodes")) || Array.isArray(field(result, "connections")) ? canvasContentSummary(nodes, connections.length) : "Current canvas content read";
    }
    if (tool === "canvas_get_selection") return "Current selection read";
    if (tool === "prompts_search") return `Found ${numberValue(field(result, "total"))} prompts`;
    if (tool === "assets_list") return `${numberValue(field(result, "total"))} assets`;
    if (tool === "assets_add") return "Added to My Assets";
    if (tool === "generation_get_status") {
        const summary = field(result, "summary");
        return `${numberValue(field(result, "total"))} tasks: ${numberValue(field(summary, "queued"))} queued, ${numberValue(field(summary, "running"))} running, ${numberValue(field(summary, "succeeded"))} succeeded, ${numberValue(field(summary, "failed"))} failed`;
    }
    if (tool === "workbench_image_generate" || tool === "workbench_video_generate") return String(field(result, "note") || "Executed in the workbench");
    if (tool === "workbench_image_get_config" || tool === "workbench_video_get_config") return "Workbench configuration read";
    return "";
}

/** Generate a human-readable canvas-content summary by node type. */
function canvasContentSummary(nodes: unknown[], connections: number) {
    const counts = nodes.reduce<Record<string, number>>((result, node) => {
        const type = String(field(node, "type") || "other");
        result[type] = (result[type] || 0) + 1;
        return result;
    }, {});
    const known = new Set(["text", "image", "config", "video", "audio", "group"]);
    const other = Object.entries(counts).reduce((total, [type, count]) => total + (known.has(type) ? 0 : count), 0);
    const parts = [
        counts.text ? `${counts.text} text nodes` : "",
        counts.image ? `${counts.image} images` : "",
        counts.config ? `${counts.config} config nodes` : "",
        counts.video ? `${counts.video} videos` : "",
        counts.audio ? `${counts.audio} audio nodes` : "",
        counts.group ? `${counts.group} groups` : "",
        other ? `${other} other nodes` : "",
        connections ? `${connections} connections` : "",
    ].filter(Boolean);
    return parts.length ? parts.join(", ") : "The current canvas is empty";
}

/** Recover tool result data from MCP history results. */
function parseToolResult(result: unknown) {
    const content = field(result, "content");
    const text = arrayValue(content)
        .map((item) => field(item, "text"))
        .filter((item): item is string => typeof item === "string")
        .join("\n");
    try {
        return text ? JSON.parse(text) : result;
    } catch {
        return text || result;
    }
}

/** Extract tool parameters suitable for user display. */
function toolInputRows(tool: string, input: unknown) {
    if (tool === "site_navigate") return [textRow("Target page", routeName(String(field(input, "path") || "/")))].filter(Boolean);
    if (tool === "prompts_search") return [textRow("Search query", field(input, "query"))].filter(Boolean);
    if (tool === "canvas_create_text_node") return [textRow("Text content", field(input, "text"))].filter(Boolean);
    if (tool === "canvas_apply_ops") return [textRow("Operations", summarizeCanvasOps(arrayValue(field(input, "ops"))))].filter(Boolean);
    if (tool === "canvas_create_attachment_nodes") return [textRow("Image count", arrayValue(field(input, "attachmentIds")).length)].filter(Boolean);
    return [];
}

function summarizeCanvasOps(ops: unknown[]) {
    const counts = ops.reduce<Record<string, number>>((result, op) => {
        const type = String(field(op, "type") || "");
        if (type) result[type] = (result[type] || 0) + 1;
        return result;
    }, {});
    return Object.entries(counts).map(([type, count]) => `${canvasOpLabel(type)} ${count}`).join("，");
}

function canvasOpLabel(type: string) {
    if (type === "add_node") return "Add node";
    if (type === "update_node") return "Update node";
    if (type === "delete_node") return "Delete node";
    if (type === "delete_connections") return "Delete connections";
    if (type === "connect_nodes") return "Connect";
    if (type === "set_viewport") return "Adjust view";
    if (type === "select_nodes") return "Select nodes";
    if (type === "run_generation") return "Run generation";
    return type;
}

/** Generate a human-readable file-change summary. */
function fileChangeSummary(changes: unknown[]) {
    if (!changes.length) return "File changes completed";
    const names = changes.slice(0, 3).map((change) => String(field(change, "path") || "Unknown file"));
    if (changes.length === 1) return `${changeKind(field(changes[0], "kind"))} completed: ${names[0]}`;
    return `Edited ${changes.length} files: ${names.join(", ")}${changes.length > names.length ? " and more" : ""}`;
}

/** Generate a web-search summary. */
function webSearchSummary(item: unknown) {
    const action = field(item, "action");
    const type = String(field(action, "type") || "");
    if (type === "openPage") return `Open page: ${String(field(action, "url") || "")}`;
    if (type === "findInPage") return `Find “${String(field(action, "pattern") || "content")}”`;
    return `Search: ${String(field(item, "query") || field(action, "query") || "related information")}`;
}

/** Generate web-search detail rows. */
function webSearchRows(item: unknown) {
    const action = field(item, "action");
    return [textRow("Keyword", field(item, "query") || field(action, "query")), textRow("Web page", field(action, "url"))].filter(Boolean);
}

/** Extract readable text from a reasoning structure. */
function readableText(value: unknown): string {
    if (typeof value === "string") return value.trim();
    if (Array.isArray(value)) return value.map(readableText).filter(Boolean).join("\n");
    if (!value || typeof value !== "object") return "";
    return readableText(field(value, "text"));
}

/** Parse historical tool arguments into an object. */
function toolArguments(value: unknown) {
    if (typeof value !== "string") return value;
    try {
        return JSON.parse(value) as unknown;
    } catch {
        return {};
    }
}

/** Create a non-empty detail row. */
function textRow(label: string, value: unknown) {
    return value === undefined || value === null || value === "" ? null : { label, value: String(value) };
}

/** Create a command-duration detail row. */
function durationRow(value: unknown) {
    const duration = Number(value || 0);
    return duration > 0 ? { label: "Duration", value: `${(duration / 1000).toFixed(1)} seconds` } : null;
}

/** Convert an unknown value to a finite number. */
function numberValue(value: unknown) {
    const number = Number(value || 0);
    return Number.isFinite(number) ? number : 0;
}

/** Convert a file-change type to an English label. */
function changeKind(value: unknown) {
    if (value === "add") return "Add";
    if (value === "delete") return "Delete";
    return "Edit";
}

/** Convert a site route to an English page name. */
function routeName(path: string) {
    if (path === "/") return "Home";
    if (path === "/canvas") return "Canvas";
    if (path.startsWith("/canvas/")) return "Selected canvas";
    if (path.startsWith("/image")) return "Image Studio";
    if (path.startsWith("/video")) return "Video Studio";
    if (path.startsWith("/prompts")) return "Prompt Center";
    if (path.startsWith("/assets")) return "My Assets";
    if (path.startsWith("/config")) return "Settings";
    return path;
}

/** Convert an MCP tool name to an English chat-history title. */
function toolName(name: string) {
    if (name === "imagegen" || name.endsWith("__imagegen")) return "Generate image";
    if (name === "view_image" || name.endsWith("__view_image")) return "View image";
    if (name === "exec" || name === "exec_command" || name.endsWith("__exec_command")) return "Run command";
    if (name === "apply_patch" || name.endsWith("__apply_patch")) return "Edit files";
    if (name === "web__run" || name.endsWith("__web__run")) return "Search information";
    if (name === "site_navigate") return "Open page";
    if (name === "canvas_list_projects") return "Canvas list";
    if (name === "canvas_apply_ops") return "Canvas operations";
    if (name === "canvas_get_state") return "Read canvas";
    if (name === "canvas_get_selection") return "Read selection";
    if (name === "canvas_export_snapshot") return "Export snapshot";
    if (name === "canvas_create_node") return "Create node";
    if (name === "canvas_create_attachment_nodes") return "Add attachment images";
    if (name === "canvas_create_text_node") return "Create text";
    if (name === "canvas_create_text_nodes") return "Create text nodes";
    if (name === "canvas_create_config_node") return "Create generation config";
    if (name === "canvas_create_image_prompt_flow") return "Create image flow";
    if (name === "canvas_create_generation_flow") return "Create generation flow";
    if (name === "canvas_generate_text") return "Generate text";
    if (name === "canvas_generate_image") return "Generate image";
    if (name === "canvas_generate_video") return "Generate video";
    if (name === "canvas_generate_audio") return "Generate audio";
    if (name === "canvas_update_node") return "Update node";
    if (name === "canvas_update_node_text") return "Update text";
    if (name === "canvas_move_nodes") return "Move nodes";
    if (name === "canvas_resize_node") return "Resize node";
    if (name === "canvas_delete_nodes") return "Delete node";
    if (name === "canvas_connect_nodes") return "Connect nodes";
    if (name === "canvas_select_nodes") return "Select nodes";
    if (name === "canvas_set_viewport") return "Adjust viewport";
    if (name === "canvas_run_generation") return "Run generation";
    if (name === "workbench_image_get_config") return "Image configuration";
    if (name === "workbench_image_generate") return "Generate in Image Studio";
    if (name === "workbench_video_get_config") return "Video configuration";
    if (name === "workbench_video_generate") return "Generate in Video Studio";
    if (name === "prompts_search") return "Search prompts";
    if (name === "assets_list") return "Asset list";
    if (name === "assets_add") return "Add asset";
    if (name === "generation_get_status") return "Generation task status";
    return name ? `Call tool: ${name}` : "Tool operation";
}

