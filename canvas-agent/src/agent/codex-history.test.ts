import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { appendReasoningDelta } from "./codex-client.js";
import { CodexEventHistory } from "./codex-event-history.js";
import { settledTurnIds, summarizeCodexThread, threadMessages } from "./codex-history.js";

test("Thread summary extracts structured status types", () => {
    assert.equal(summarizeCodexThread({ id: "thread-1", status: { type: "notLoaded" } }).status, "notLoaded");
    assert.equal(summarizeCodexThread({ id: "thread-1", status: "idle" }).status, "idle");
});

test("Reasoning deltas are merged by summaryIndex", () => {
    const segments = new Map<number, string>();
    appendReasoningDelta(segments, 1, "Second");
    appendReasoningDelta(segments, 0, "First");
    assert.equal(appendReasoningDelta(segments, 1, " segment"), "First\nSecond segment");
});

test("Only settled turns are authoritative in history snapshots", () => {
    assert.deepEqual(settledTurnIds({ turns: [
        { id: "completed", status: "completed" },
        { id: "failed", status: "failed" },
        { id: "interrupted", status: "interrupted" },
        { id: "running", status: "inProgress" },
    ] }), ["completed", "failed", "interrupted"]);
});

test("In-progress canonical history does not override a locally completed turn", () => {
    const supplemental = {
        items: [{ threadId: "thread-1", turnId: "turn-1", itemId: "assistant-1", sequence: 1, item: { id: "assistant-1", type: "agent_message", text: "Full answer" } }],
        turns: [{ threadId: "thread-1", turnId: "turn-1", turn: { id: "turn-1", status: "completed", input: "Question" } }],
    };
    const thread = { id: "thread-1", turns: [{ id: "turn-1", status: "inProgress", items: [] }] };

    assert.deepEqual(settledTurnIds(thread, supplemental), ["turn-1"]);
    assert.deepEqual(threadMessages(thread, [], supplemental).map((item) => item.text), ["Question", "Full answer"]);
});

test("Canonical history remains authoritative after reaching a terminal state", () => {
    const supplemental = {
        items: [],
        turns: [{ threadId: "thread-1", turnId: "turn-1", turn: { id: "turn-1", status: "completed", input: "Question" } }],
    };
    const thread = { id: "thread-1", turns: [{ id: "turn-1", status: "failed", error: { message: "Canonical error" }, items: [] }] };

    const messages = threadMessages(thread, [], supplemental);
    assert.deepEqual(settledTurnIds(thread, supplemental), ["turn-1"]);
    assert.equal(messages.at(-1)?.role, "error");
    assert.equal(messages.at(-1)?.text, "Canonical error");
});

test("Thread history projects multiple reasoning items into one stable card", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{
            id: "turn-1",
            status: "completed",
            items: [
                { id: "user-1", type: "userMessage", content: [{ type: "text", text: "Question" }] },
                { id: "reasoning-1", type: "reasoning", summary: ["First segment", "Second segment"] },
                { id: "reasoning-2", type: "reasoning", summary: [{ text: "Third segment" }] },
                { id: "assistant-1", type: "agentMessage", text: "Answer" },
            ],
        }],
    });
    const reasoning = messages.filter((item) => item.itemId === "synthetic:reasoning");
    assert.equal(reasoning.length, 1);
    assert.equal(reasoning[0].id, "thread-1:turn-1:synthetic:reasoning");
    assert.equal(reasoning[0].text, "First segment\nSecond segment\n\nThird segment");
    assert.deepEqual(reasoning[0].activityItems, { "reasoning-1": "First segment\nSecond segment", "reasoning-2": "Third segment" });
});

test("Empty reasoning is omitted from completed thread history", () => {
    const messages = threadMessages({ id: "thread-1", turns: [{ id: "turn-1", status: "completed", items: [{ id: "reasoning-1", type: "reasoning", summary: [] }] }] });
    assert.equal(messages.some((item) => item.itemId === "synthetic:reasoning"), false);
});

test("User messages use the same stable turn-level ID as realtime messages", () => {
    const messages = threadMessages({ id: "thread-1", turns: [{ id: "turn-1", status: "completed", items: [{ id: "codex-user-1", type: "userMessage", content: [{ type: "text", text: "Question" }] }] }] });
    assert.equal(messages[0].id, "thread-1:turn-1:synthetic:user");
    assert.equal(messages[0].itemId, "synthetic:user");
});

test("Explicit user text takes precedence over the Skill prefix injected by Codex", () => {
    const messages = threadMessages({ id: "thread-1", turns: [{ id: "turn-1", status: "completed", items: [{
        id: "codex-user-1",
        type: "userMessage",
        content: [
            { type: "text", text: "$product-grid generate product images" },
            { type: "skill", name: "product-grid", path: "D:\\site\\.agents\\skills\\product-grid\\SKILL.md" },
        ],
    }] }] }, [], { items: [], turns: [{ threadId: "thread-1", turnId: "turn-1", turn: { messageText: "generate product images" } }] });
    assert.equal(messages[0].text, "generate product images");
});

test("User-entered Skill markers and text are preserved when explicit user text is absent", () => {
    const messages = threadMessages({ id: "thread-1", turns: [{ id: "turn-1", status: "completed", items: [{
        id: "codex-user-1",
        type: "userMessage",
        content: [
            { type: "text", text: "$product-grid generate product images" },
            { type: "skill", name: "product-grid", path: "D:\\site\\.agents\\skills\\product-grid\\SKILL.md" },
        ],
    }] }] });
    assert.equal(messages[0].text, "$product-grid generate product images");
});

test("Supplemental events restore a complete command card when Codex history omits the command", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{
            id: "turn-1",
            status: "completed",
            items: [
                { id: "user-1", type: "userMessage", content: [{ type: "text", text: "Run command" }] },
                { id: "assistant-1", type: "agentMessage", text: "Done" },
            ],
        }],
    }, [], { items: [{
        threadId: "thread-1",
        turnId: "turn-1",
        itemId: "command-1",
        item: { id: "command-1", type: "command_execution", command: "Get-Location", status: "completed", exitCode: 0, aggregatedOutput: "D:\\infinite-canvas" },
    }], turns: [] });

    const command = messages.find((item) => item.itemId === "command-1");
    assert.equal(command?.text, "Get-Location");
    assert.deepEqual(command?.detail, {
        kind: "command",
        status: "completed",
        rows: [{ label: "Exit status", value: "0" }],
        output: "D:\\infinite-canvas",
    });
});

test("Canonical Codex history wins when it duplicates supplemental events", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "completed", items: [{ id: "command-1", type: "commandExecution", command: "Canonical command", status: "completed" }] }],
    }, [], { items: [{
        threadId: "thread-1",
        turnId: "turn-1",
        itemId: "command-1",
        item: { id: "command-1", type: "command_execution", command: "Supplemental command", status: "completed" },
    }], turns: [] });

    assert.equal(messages.filter((item) => item.itemId === "command-1").length, 1);
    assert.equal(messages.find((item) => item.itemId === "command-1")?.text, "Canonical command");
});

test("Canonical history still merges with the same realtime event when the item ID is rewritten", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "completed", items: [
            { id: "item-13", type: "userMessage", content: [{ type: "text", text: "Run command" }] },
            { id: "item-14", type: "agentMessage", text: "I will only inspect the current path." },
            { id: "item-15", type: "agentMessage", text: "Done." },
        ] }],
    }, [], { items: [
        { threadId: "thread-1", turnId: "turn-1", itemId: "msg-commentary", sequence: 2, item: { id: "msg-commentary", type: "agent_message", text: "I will only inspect the current path." } },
        { threadId: "thread-1", turnId: "turn-1", itemId: "command-1", sequence: 3, item: { id: "command-1", type: "command_execution", command: "Get-Location", status: "completed" } },
        { threadId: "thread-1", turnId: "turn-1", itemId: "msg-final", sequence: 4, item: { id: "msg-final", type: "agent_message", text: "Done." } },
    ], turns: [] });

    assert.deepEqual(messages.map((item) => item.itemId), ["synthetic:user", "msg-commentary", "command-1", "msg-final"]);
});

test("A corrupted canonical body with a rewritten item ID does not duplicate the same reply", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "completed", items: [{ id: "item-38", type: "agentMessage", text: "Connect serv��" }] }],
    }, [], { items: [{
        threadId: "thread-1",
        turnId: "turn-1",
        itemId: "msg-007367",
        sequence: 1,
        item: { id: "msg-007367", type: "agent_message", text: "Connect service" },
    }], turns: [] });

    const replies = messages.filter((item) => item.role === "assistant");
    assert.equal(replies.length, 1);
    assert.equal(replies[0].itemId, "msg-007367");
    assert.equal(replies[0].text, "Connect service");
});

test("Corrupted temporary duplicates are removed when canonical history also contains the stable item", () => {
    const cleanText = "We can rule out the web app being closed and Canvas Agent being disconnected; both are healthy.";
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "completed", items: [
            { id: "user-1", type: "userMessage", content: [{ type: "text", text: "Check connection" }] },
            { id: "item-38", type: "agentMessage", text: "We can rule out the web app being closed and Canvas Agent being disconnect��; both are healthy." },
            { id: "command-1", type: "commandExecution", command: "Get-NetTCPConnection", status: "completed" },
            { id: "msg-stable", type: "agentMessage", text: cleanText },
        ] }],
    }, [], { items: [
        { threadId: "thread-1", turnId: "turn-1", itemId: "command-1", sequence: 1, item: { id: "command-1", type: "command_execution", command: "Get-NetTCPConnection", status: "completed" } },
        { threadId: "thread-1", turnId: "turn-1", itemId: "msg-stable", sequence: 2, item: { id: "msg-stable", type: "agent_message", text: cleanText } },
    ], turns: [] });

    const replies = messages.filter((item) => item.role === "assistant");
    assert.equal(replies.length, 1);
    assert.equal(replies[0].itemId, "msg-stable");
    assert.equal(replies[0].text, cleanText);
});

test("Sparse canonical history items are filled from supplemental event fields", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "completed", items: [{ id: "command-1", type: "commandExecution", command: "Canonical command", status: "completed" }] }],
    }, [], { items: [{
        threadId: "thread-1",
        turnId: "turn-1",
        itemId: "command-1",
        sequence: 1,
        item: { id: "command-1", type: "command_execution", command: "Supplemental command", cwd: "D:\\infinite-canvas", aggregatedOutput: "Output", exitCode: 0 },
    }], turns: [] });

    const command = messages.find((item) => item.itemId === "command-1");
    assert.equal(command?.text, "Canonical command");
    assert.deepEqual(command?.detail, {
        kind: "command",
        status: "completed",
        rows: [{ label: "Working directory", value: "D:\\infinite-canvas" }, { label: "Exit status", value: "0" }],
        output: "Output",
    });
});

test("Falsy canonical history fields still take precedence over supplemental events", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "completed", items: [{ id: "command-1", type: "commandExecution", command: "", cwd: null, status: "completed", exitCode: 0, success: false, aggregatedOutput: "" }] }],
    }, [], { items: [{
        threadId: "thread-1",
        turnId: "turn-1",
        itemId: "command-1",
        sequence: 1,
        item: { id: "command-1", type: "command_execution", command: "Supplemental command", cwd: "Supplemental directory", exitCode: 9, success: true, aggregatedOutput: "Supplemental output" },
    }], turns: [] });

    const command = messages.find((item) => item.itemId === "command-1");
    assert.equal(command?.text, "Command failed");
    assert.deepEqual(command?.detail, { kind: "command", status: "failed", rows: [{ label: "Exit status", value: "0" }], output: "" });
});

test("Supplemental events are inserted between canonical history anchors in item start order", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "completed", items: [
            { id: "user-1", type: "userMessage", content: [{ type: "text", text: "Run" }] },
            { id: "second", type: "commandExecution", command: "second", status: "completed" },
            { id: "assistant", type: "agentMessage", text: "Done" },
        ] }],
    }, [], { items: [
        { threadId: "thread-1", turnId: "turn-1", itemId: "first", sequence: 1, item: { id: "first", type: "command_execution", command: "first", status: "completed" } },
        { threadId: "thread-1", turnId: "turn-1", itemId: "second", sequence: 2, item: { id: "second", type: "command_execution", command: "Supplemental second", status: "completed" } },
        { threadId: "thread-1", turnId: "turn-1", itemId: "third", sequence: 3, item: { id: "third", type: "command_execution", command: "third", status: "completed" } },
        { threadId: "thread-1", turnId: "turn-1", itemId: "assistant", sequence: 4, item: { id: "assistant", type: "agent_message", text: "Supplemental reply" } },
    ], turns: [] });

    assert.deepEqual(messages.map((item) => item.itemId), ["synthetic:user", "first", "second", "third", "assistant"]);
    assert.equal(messages.find((item) => item.itemId === "second")?.text, "second");
    assert.equal(messages.find((item) => item.itemId === "assistant")?.text, "Done");
});

test("Supplemental events persisted to local JSON survive an Agent restart", async (context) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-agent-history-"));
    context.after(() => fs.rm(directory, { recursive: true, force: true }));
    const file = path.join(directory, "codex-event-history.json");
    const entry = {
        threadId: "thread-1",
        turnId: "turn-1",
        itemId: "command-1",
        item: { id: "command-1", type: "command_execution", command: "Get-Location", status: "completed" },
    };

    await new CodexEventHistory(file).record(entry);

    assert.deepEqual(await new CodexEventHistory(file).readThread("thread-1"), { items: [entry], turns: [] });
});

test("Corrupted supplemental history JSON recovers from empty history and remains writable", async (context) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-agent-history-"));
    context.after(() => fs.rm(directory, { recursive: true, force: true }));
    const file = path.join(directory, "codex-event-history.json");
    await fs.writeFile(file, "{\"version\":1,\"items\":[");
    const history = new CodexEventHistory(file);

    assert.deepEqual(await history.readThread("thread-1"), { items: [], turns: [] });
    await history.record({ threadId: "thread-1", turnId: "turn-1", itemId: "item-1", item: { id: "item-1", type: "agent_message", text: "Recovery succeeded" } });

    assert.deepEqual(await new CodexEventHistory(file).readThread("thread-1"), {
        items: [{ threadId: "thread-1", turnId: "turn-1", itemId: "item-1", item: { id: "item-1", type: "agent_message", text: "Recovery succeeded" } }],
        turns: [],
    });
});

test("Local terminal events restore the full conversation before canonical history materializes the turn", async (context) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-agent-history-"));
    context.after(() => fs.rm(directory, { recursive: true, force: true }));
    const file = path.join(directory, "codex-event-history.json");
    const history = new CodexEventHistory(file);
    await history.record({ threadId: "thread-1", turnId: "turn-1", itemId: "command-1", sequence: 1, item: { id: "command-1", type: "command_execution", command: "Get-Location", status: "completed", exitCode: 0, aggregatedOutput: "D:\\infinite-canvas" } });
    await history.record({ threadId: "thread-1", turnId: "turn-1", itemId: "assistant-1", sequence: 2, item: { id: "assistant-1", type: "agent_message", text: "Done" } });
    await history.recordTurn({ threadId: "thread-1", turnId: "turn-1", turn: { id: "turn-1", status: "completed", input: "Run Get-Location" } });

    const supplemental = await new CodexEventHistory(file).readThread("thread-1");
    const thread = { id: "thread-1", turns: [] };
    const messages = threadMessages(thread, [], supplemental);

    assert.deepEqual(messages.map((message) => message.itemId), ["synthetic:user", "command-1", "assistant-1"]);
    assert.equal(messages[0].text, "Run Get-Location");
    assert.equal(messages[1].text, "Get-Location");
    assert.equal(messages[2].text, "Done");
    assert.deepEqual(settledTurnIds(thread, supplemental), ["turn-1"]);
});

test("Archiving a thread clears only that thread's supplemental events", async (context) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-agent-history-"));
    context.after(() => fs.rm(directory, { recursive: true, force: true }));
    const history = new CodexEventHistory(path.join(directory, "codex-event-history.json"));
    const entry = (threadId: string) => ({ threadId, turnId: "turn-1", itemId: "command-1", item: { id: "command-1", type: "command_execution" } });
    await history.record(entry("thread-1"));
    await history.record(entry("thread-2"));

    await history.removeThread("thread-1");

    assert.deepEqual(await history.readThread("thread-1"), { items: [], turns: [] });
    assert.deepEqual(await history.readThread("thread-2"), { items: [entry("thread-2")], turns: [] });
});

test("Supplemental event updates preserve existing fields and cap per-item output size", async (context) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-agent-history-"));
    context.after(() => fs.rm(directory, { recursive: true, force: true }));
    const history = new CodexEventHistory(path.join(directory, "codex-event-history.json"));
    await history.record({ threadId: "thread-1", turnId: "turn-1", itemId: "command-1", sequence: 1, item: { id: "command-1", type: "command_execution", command: "Get-Location", cwd: "D:\\infinite-canvas" } });
    await history.record({ threadId: "thread-1", turnId: "turn-1", itemId: "command-1", item: { id: "command-1", status: "completed", aggregatedOutput: "x".repeat(100_001) } });

    const [entry] = (await history.readThread("thread-1")).items;
    assert.equal(entry.sequence, 1);
    assert.equal(entry.item.command, "Get-Location");
    assert.equal(entry.item.cwd, "D:\\infinite-canvas");
    assert.equal(String(entry.item.aggregatedOutput).endsWith("[output truncated]"), true);
});

test("Failed supplemental persistence does not corrupt in-memory reads", async (context) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-agent-history-"));
    context.after(() => fs.rm(directory, { recursive: true, force: true }));
    const file = path.join(directory, "history-target");
    const history = new CodexEventHistory(file);
    assert.deepEqual(await history.readThread("thread-1"), { items: [], turns: [] });
    await fs.mkdir(file);
    await assert.rejects(() => history.record({ threadId: "thread-1", turnId: "turn-1", itemId: "command-1", item: { id: "command-1", type: "command_execution" } }));
    assert.deepEqual(await history.readThread("thread-1"), { items: [], turns: [] });
});

test("Turn errors take precedence over item errors and produce a single error card", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "failed", error: { message: "turn error" }, items: [{ id: "error-1", type: "error", message: "item error" }] }],
    });
    const errors = messages.filter((item) => item.role === "error");
    assert.equal(errors.length, 1);
    assert.equal(errors[0].id, "thread-1:turn-1:synthetic:error");
    assert.equal(errors[0].text, "turn error");
});

test("Failed item status and error details remain intact in history", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{
            id: "turn-1",
            status: "completed",
            items: [
                { id: "command-1", type: "commandExecution", command: "exit 1", status: "completed", exitCode: 1, aggregatedOutput: "failed" },
                { id: "image-1", type: "imageGeneration", status: "completed", success: false },
                { id: "context-1", type: "contextCompaction", status: "failed", error: { message: "compact failed" } },
                { id: "collab-1", type: "collabToolCall", status: "completed", success: false },
                { id: "reasoning-1", type: "reasoning", status: "failed", summary: ["Analysis failed"] },
            ],
        }],
    });
    const byId = new Map(messages.map((item) => [item.itemId, item]));
    assert.equal((byId.get("command-1")?.detail as { status?: string }).status, "failed");
    assert.equal((byId.get("image-1")?.detail as { status?: string }).status, "failed");
    assert.equal(byId.get("context-1")?.text, "compact failed");
    assert.equal((byId.get("context-1")?.detail as { output?: string }).output, "compact failed");
    assert.equal((byId.get("collab-1")?.detail as { status?: string }).status, "failed");
    assert.equal((byId.get("synthetic:reasoning")?.detail as { status?: string }).status, "failed");
});

test("New collaboration tool items map to the same card in canonical and supplemental history", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "completed", items: [{ id: "collab-1", type: "collabAgentToolCall", status: "completed" }] }],
    }, [], { items: [{
        threadId: "thread-1",
        turnId: "turn-1",
        itemId: "collab-1",
        sequence: 1,
        item: { id: "collab-1", type: "collab_tool_call", status: "completed" },
    }], turns: [] });

    assert.equal(messages.filter((item) => item.itemId === "collab-1").length, 1);
    assert.equal(messages[0].title, "Collaboration");
});

test("Unfinished turns are shown only by realtime events and do not enter history snapshots", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "inProgress", items: [{ id: "reasoning-1", type: "reasoning", status: "pending", summary: ["Analyzing"] }] }],
    });
    assert.deepEqual(messages, []);
});

test("History items without a stable item ID do not create unalignable temporary messages", () => {
    const messages = threadMessages({ id: "thread-1", turns: [{ id: "turn-1", status: "completed", items: [{ type: "agentMessage", text: "Answer" }] }] });
    assert.equal(messages.length, 0);
});

test("Generic tools express completion through the title and structured status", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{ id: "turn-1", status: "completed", items: [{ id: "tool-1", type: "mcpToolCall", tool: "list_mcp_resources", status: "completed" }] }],
    });
    assert.equal(messages.length, 1);
    assert.equal(messages[0].title, "Call tool: list_mcp_resources");
    assert.equal(messages[0].text, "");
    assert.equal((messages[0].detail as { status?: string }).status, "completed");
});

test("Completed command items without a command still retain a history card", () => {
    const messages = threadMessages({
        id: "thread-1",
        turns: [{
            id: "turn-1",
            status: "completed",
            items: [{ id: "command-1", type: "commandExecution", status: "completed", exitCode: 0, aggregatedOutput: "done" }],
        }],
    });
    assert.equal(messages.length, 1);
    assert.equal(messages[0].itemId, "command-1");
    assert.equal(messages[0].title, "Run command");
    assert.equal(messages[0].text, "Command completed");
    assert.equal((messages[0].detail as { status?: string }).status, "completed");
});
