import assert from "node:assert/strict";
import test from "node:test";

import { CodexAppClient } from "./codex-client.js";
import { assertDraftHasNoSensitiveValues, canvasSkillSource } from "./codex.js";

type TestClient = {
    currentThreadId: string;
    currentTurnId: string;
    skillDraftActive: boolean;
    completedTurns: Map<string, Error | null>;
    plansByTurn: Map<string, unknown>;
    lastUsage: unknown;
    answerServerRequest(message: Record<string, unknown>): void;
    failAll(message: string): void;
    handle(message: Record<string, unknown>): void;
    handleNotification(method: string, params: Record<string, unknown>): void;
};

const emptyEventHistory = { record: () => Promise.resolve(), recordTurn: () => Promise.resolve() };

test("Approvals are cleared only after app-server confirms they are resolved", () => {
    const writes: Array<Record<string, unknown>> = [];
    const events: Array<{ type: string; payload: unknown }> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    testClient.answerServerRequest({ id: 17, method: "item/commandExecution/requestApproval", params: { threadId: "thread-1", turnId: "turn-1" } });
    assert.equal(events.filter((item) => item.type === "codex_approval").length, 1);

    assert.equal(client.resolveApproval("17", "accept"), true);
    assert.equal(writes.length, 1);
    assert.equal(events.some((item) => item.type === "codex_approval_resolved"), false);
    assert.equal(client.resolveApproval("17", "accept"), true);
    assert.equal(writes.length, 1);

    testClient.handleNotification("serverRequest/resolved", { requestId: "17" });
    const resolved = events.find((item) => item.type === "codex_approval_resolved");
    assert.deepEqual(resolved?.payload, { threadId: "thread-1", turnId: "turn-1", requestId: "17", decision: "accept" });
    assert.equal(client.resolveApproval("17", "accept"), false);
});

test("Interrupt requests affect only the currently running thread", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;
    testClient.currentThreadId = "thread-1";
    testClient.currentTurnId = "turn-1";

    assert.equal(await client.interruptCurrentTurn("thread-2"), false);
    assert.equal(writes.length, 0);

    const interrupt = client.interruptCurrentTurn("thread-1");
    const request = writes.find((item) => item.method === "turn/interrupt");
    assert.ok(request);
    testClient.handle({ id: request.id, result: {} });
    assert.equal(await interrupt, true);

    testClient.currentThreadId = "draft-thread";
    testClient.currentTurnId = "draft-turn";
    const draftInterrupt = client.interruptCurrentTurn();
    const draftRequest = writes.at(-1);
    assert.deepEqual(draftRequest?.params, { threadId: "draft-thread", turnId: "draft-turn" });
    testClient.handle({ id: draftRequest?.id, result: {} });
    assert.equal(await draftInterrupt, true);
});

test("Skill listing and enablement use the native app-server protocol", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const listing = client.listSkills("D:\\site", true);
    const listRequest = writes.at(-1);
    assert.deepEqual(listRequest, { id: 1, method: "skills/list", params: { cwds: ["D:\\site"], forceReload: true } });
    testClient.handle({ id: listRequest?.id, result: { data: [{ cwd: "D:\\site", skills: [], errors: [] }] } });
    assert.equal((await listing).data[0]?.cwd, "D:\\site");

    const configuring = client.setSkillEnabled("D:\\site\\.agents\\skills\\demo\\SKILL.md", false);
    const configRequest = writes.at(-1);
    assert.deepEqual(configRequest, { id: 2, method: "skills/config/write", params: { path: "D:\\site\\.agents\\skills\\demo\\SKILL.md", enabled: false } });
    testClient.handle({ id: configRequest?.id, result: { effectiveEnabled: false } });
    assert.equal((await configuring).effectiveEnabled, false);
});

test("Concurrent forced refreshes scan Skills only once per workspace", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const first = client.listSkills("D:\\site", true);
    const second = client.listSkills("D:\\site", true);
    assert.equal(writes.length, 1);
    testClient.handle({ id: writes[0].id, result: { data: [{ cwd: "D:\\site", skills: [], errors: [] }] } });
    assert.deepEqual(await Promise.all([first, second]), [
        { data: [{ cwd: "D:\\site", skills: [], errors: [] }] },
        { data: [{ cwd: "D:\\site", skills: [], errors: [] }] },
    ]);

    const next = client.listSkills("D:\\site", true);
    assert.equal(writes.length, 2);
    testClient.handle({ id: writes[1].id, result: { data: [] } });
    await next;
});

test("An explicit Skill is passed to turn/start as both a text marker and structured input", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;
    const skill = { name: "demo-skill", path: "D:\\site\\.agents\\skills\\demo-skill\\SKILL.md" };

    const running = client.startTurn("thread-1", "Run the task", [], "request", undefined, undefined, undefined, skill);
    const request = writes.find((item) => item.method === "turn/start");
    assert.deepEqual((request?.params as { input?: unknown[] })?.input, [
        { type: "text", text: "$demo-skill Run the task", text_elements: [] },
        { type: "skill", ...skill },
    ]);
    testClient.handle({ id: request?.id, result: { turn: { id: "turn-1" } } });
    await new Promise((resolve) => setImmediate(resolve));
    testClient.handleNotification("turn/completed", { threadId: "thread-1", turn: { id: "turn-1", status: "completed" } });
    await running;
});

test("An explicit Skill does not duplicate an existing text marker", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;
    const skill = { name: "demo-skill", path: "D:\\site\\.agents\\skills\\demo-skill\\SKILL.md" };

    const running = client.startTurn("thread-1", "Use $demo-skill: Run the task", [], "request", undefined, undefined, undefined, skill);
    const request = writes.find((item) => item.method === "turn/start");
    assert.equal(((request?.params as { input?: Array<{ text?: string }> })?.input || [])[0]?.text, "Use $demo-skill: Run the task");
    testClient.handle({ id: request?.id, result: { turn: { id: "turn-1" } } });
    await new Promise((resolve) => setImmediate(resolve));
    testClient.handleNotification("turn/completed", { threadId: "thread-1", turn: { id: "turn-1", status: "completed" } });
    await running;
});

test("skills/changed is broadcast separately as a site-level event", () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const child = { stdin: { write: () => true } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    (client as unknown as TestClient).handleNotification("skills/changed", {});
    assert.deepEqual(events, [{ type: "skills_changed", payload: {} }]);
});

test("MCP startup state distinguishes blank-conversation preheat from a normal running turn", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const events: Array<{ type: string; payload: unknown }> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const starting = client.startThread("D:\\site", "request", true);
    const request = writes.find((item) => item.method === "thread/start");
    assert.ok(request);
    testClient.handleNotification("mcpServer/startupStatus/updated", { threadId: "thread-1", name: "notion", status: "starting" });
    testClient.handle({ id: request.id, result: { thread: { id: "thread-1" } } });
    await new Promise((resolve) => setImmediate(resolve));
    const statusRequest = writes.find((item) => item.method === "mcpServerStatus/list");
    assert.ok(statusRequest);
    testClient.handleNotification("mcpServer/startupStatus/updated", { threadId: "thread-1", name: "notion", status: "failed" });
    testClient.handle({ id: statusRequest.id, result: { data: [{ name: "notion", authStatus: "notLoggedIn", tools: [], resources: [], resourceTemplates: [] }], nextCursor: null } });
    await starting;

    const running = client.startTurn("thread-1", "test", [], "request");
    const turnRequest = writes.find((item) => item.method === "turn/start");
    assert.ok(turnRequest);
    testClient.handleNotification("mcpServer/startupStatus/updated", { threadId: "thread-1", name: "notion", status: "ready" });
    testClient.handle({ id: turnRequest.id, result: { turn: { id: "turn-1" } } });
    testClient.handleNotification("turn/completed", { threadId: "thread-1", turn: { id: "turn-1", status: "completed" } });
    await running;

    assert.deepEqual(events.filter((event) => event.type === "agent_bootstrap"), [
        { type: "agent_bootstrap", payload: { type: "mcp.startup", phase: "preheat", threadId: "thread-1", name: "notion", status: "starting", error: undefined, failureReason: undefined } },
        { type: "agent_bootstrap", payload: { type: "mcp.startup", phase: "preheat", threadId: "thread-1", name: "notion", status: "failed", error: undefined, failureReason: undefined } },
        { type: "agent_bootstrap", payload: { type: "mcp.complete", phase: "preheat", threadId: "thread-1", services: [{ name: "notion", authStatus: "notLoggedIn" }] } },
        { type: "agent_bootstrap", payload: { type: "mcp.startup", phase: "runtime", threadId: "thread-1", name: "notion", status: "ready", error: undefined, failureReason: undefined } },
    ]);
});

test("A silent Skill-draft turn returns only structured output without broadcasting or writing history", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const events: Array<{ type: string; payload: unknown }> = [];
    const persistedItems: unknown[] = [];
    const persistedTurns: unknown[] = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const history = {
        record: (entry: unknown) => (persistedItems.push(entry), Promise.resolve()),
        recordTurn: (entry: unknown) => (persistedTurns.push(entry), Promise.resolve()),
    };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const starting = client.startSkillDraftThread("D:\\site");
    const threadRequest = writes.find((item) => item.method === "thread/start");
    assert.ok(threadRequest);
    testClient.handleNotification("thread/started", { thread: { id: "draft-thread", ephemeral: true } });
    testClient.handle({ id: threadRequest.id, result: { thread: { id: "draft-thread", ephemeral: true } } });
    await starting;

    const schema = { type: "object", properties: { name: { type: "string" } } };
    const output = JSON.stringify({ name: "product-image-flow" });
    const generating = client.generateSkillDraft("draft-thread", "Extract the workflow", schema);
    const turnRequest = writes.find((item) => item.method === "turn/start");
    assert.deepEqual(turnRequest?.params, {
        threadId: "draft-thread",
        input: [{ type: "text", text: "Extract the workflow", text_elements: [] }],
        approvalPolicy: "never",
        sandboxPolicy: { type: "readOnly", networkAccess: false },
        outputSchema: schema,
    });
    testClient.handle({ id: turnRequest?.id, result: { turn: { id: "draft-turn" } } });
    await new Promise((resolve) => setImmediate(resolve));
    testClient.handleNotification("turn/started", { threadId: "draft-thread", turn: { id: "draft-turn", status: "inProgress" } });
    testClient.handleNotification("item/reasoning/summaryTextDelta", { threadId: "draft-thread", turnId: "draft-turn", itemId: "reasoning-1", delta: "Extracting" });
    testClient.handleNotification("item/completed", { threadId: "draft-thread", turnId: "draft-turn", item: { id: "reasoning-1", type: "reasoning", summary: ["Extracting"] } });
    testClient.handleNotification("item/agentMessage/delta", { threadId: "draft-thread", turnId: "draft-turn", itemId: "assistant-1", delta: output });
    testClient.handleNotification("item/completed", { threadId: "draft-thread", turnId: "draft-turn", item: { id: "assistant-1", type: "agentMessage", text: "" } });
    testClient.handleNotification("turn/completed", { threadId: "draft-thread", turn: { id: "draft-turn", status: "completed" } });

    assert.equal(await generating, output);
    assert.deepEqual(events, []);
    assert.deepEqual(persistedItems, []);
    assert.deepEqual(persistedTurns, []);

    assert.equal(testClient.skillDraftActive, true);
    const closing = client.closeSkillDraftThread("draft-thread");
    const unsubscribe = writes.find((item) => item.method === "thread/unsubscribe");
    assert.ok(unsubscribe);
    testClient.handle({ id: unsubscribe.id, result: { status: "unsubscribed" } });
    await closing;
    assert.equal(testClient.skillDraftActive, false);
});

test("During silent thread creation only the thread returned by the response is hidden", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const events: Array<{ type: string; payload: unknown }> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const starting = client.startSkillDraftThread("D:\\site");
    const request = writes.find((item) => item.method === "thread/start");
    assert.ok(request);

    testClient.handleNotification("thread/started", { thread: { id: "normal-thread" } });
    testClient.handleNotification("thread/started", { thread: { id: "draft-thread", ephemeral: true } });
    assert.deepEqual(events, []);

    testClient.handle({ id: request.id, result: { thread: { id: "draft-thread", ephemeral: true } } });
    await starting;

    assert.deepEqual(events, [{
        type: "agent_event",
        payload: { agent: "codex", type: "thread.started", thread_id: "normal-thread" },
    }]);

    testClient.handleNotification("thread/started", { thread: { id: "draft-thread", ephemeral: true } });
    assert.equal(events.length, 1);
});

test("Silent Skill drafts do not swallow global Skill change notifications", async () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const starting = client.startSkillDraftThread("D:\\site");
    const request = writes.find((item) => item.method === "thread/start");
    assert.ok(request);
    testClient.handle({ id: request.id, result: { thread: { id: "draft-thread", ephemeral: true } } });
    await starting;

    testClient.handleNotification("thread/started", { thread: { id: "draft-thread", ephemeral: true } });
    testClient.handleNotification("skills/changed", {});

    assert.deepEqual(events, [{ type: "skills_changed", payload: {} }]);
});

test("Silent Skill drafts automatically reject permission requests without a thread ID", async () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const starting = client.startSkillDraftThread("D:\\site");
    const request = writes.find((item) => item.method === "thread/start");
    assert.ok(request);
    testClient.handle({ id: request.id, result: { thread: { id: "draft-thread", ephemeral: true } } });
    await starting;
    testClient.handleNotification("turn/started", { threadId: "draft-thread", turn: { id: "draft-turn", status: "inProgress" } });

    testClient.answerServerRequest({ id: 17, method: "item/permissions/requestApproval", params: { turnId: "draft-turn", permissions: { network: true } } });

    assert.deepEqual(writes.at(-1), { id: 17, result: { permissions: {}, scope: "turn" } });
    assert.deepEqual(events, []);
});

test("Unconfirmed silent threads are cleaned up when app-server exits", async () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const starting = client.startSkillDraftThread("D:\\site");
    testClient.handleNotification("thread/started", { thread: { id: "draft-thread", ephemeral: true } });
    assert.equal(testClient.skillDraftActive, true);

    testClient.failAll("Codex app-server exited: 1");

    assert.equal(testClient.skillDraftActive, false);
    assert.deepEqual(events, []);
    await assert.rejects(starting, /Codex app-server exited/);
});

test("After app-server exits during draft generation the client no longer waits to unsubscribe the thread", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const starting = client.startSkillDraftThread("D:\\site");
    const threadRequest = writes.find((item) => item.method === "thread/start");
    assert.ok(threadRequest);
    testClient.handle({ id: threadRequest.id, result: { thread: { id: "draft-thread", ephemeral: true } } });
    await starting;

    const generating = client.generateSkillDraft("draft-thread", "Extract the workflow", { type: "object" });
    const turnRequest = writes.find((item) => item.method === "turn/start");
    assert.ok(turnRequest);
    testClient.handle({ id: turnRequest.id, result: { turn: { id: "draft-turn" } } });
    await new Promise((resolve) => setImmediate(resolve));
    testClient.failAll("Codex app-server exited: 1");

    await assert.rejects(generating, /Codex app-server exited/);
    const writeCount = writes.length;
    await client.closeSkillDraftThread("draft-thread");
    assert.equal(writes.length, writeCount);
    await assert.rejects(client.listModels(), /Codex app-server exited/);
    assert.equal(writes.length, writeCount);
});

test("Canvas Skill draft source preserves workflow information while removing media, local paths, credentials, and transient task fields", () => {
    const source = canvasSkillSource({
        projectId: "private-project",
        clientId: "private-client",
        title: "Product image workflow",
        viewport: { x: 100, y: 200, k: 1.5 },
        nodes: [{
            id: "prompt-node",
            type: "text",
            title: "Prompt",
            position: { x: 20, y: 30 },
            width: 480,
            height: 240,
            metadata: {
                content: "Keep this reusable workflow; API Key=secret-api-key; Bearer abcdefghijklmnop",
                sourceUrl: "https://example.com/reference.png",
                extensionlessMediaUrl: "https://cdn.example.com/private-media/abc123",
                sensitiveUrl: "https://example.com/reference.png?token=secret-value",
                signedUrl: "https://example.com/reference.png?X-Amz-Signature=secret-value",
                basicAuthUrl: "https://user:password@example.com/reference.png",
                dataUrl: "data:image/png;base64,c2VjcmV0",
                blobUrl: "blob:http://localhost/private-image",
                reference: "D:\\private\\reference.png",
                referenceNote: "Local file D:\\private\\reference.png reference image https://example.com/reference.png",
                unixReference: "/var/lib/private/reference.png",
                unixReferenceNote: "Files /root/private.png and file:///opt/private.png",
                batchRootId: "output-node",
                batchChildIds: ["output-node", "missing-node"],
                primaryImageId: "output-node",
                groupId: "prompt-node",
                storageKey: "canvas-private-key",
                apiKey: "secret-api-key",
                credentials: { token: "secret-token" },
                status: "running",
                progress: 75,
                errorDetails: "temporary failure",
                taskId: "task-private",
                createdAt: "2026-08-03",
                nested: { keep: "Keep", password: "secret-password", preview: "blob:http://localhost/nested" },
            },
        }, {
            id: "output-node",
            type: "image",
            title: "Result image",
            position: { x: 600, y: 30 },
            width: 480,
            height: 480,
            metadata: { content: "data:image/png;base64,c2VjcmV0" },
        }],
        connections: [{ id: "connection-1", fromNodeId: "prompt-node", toNodeId: "output-node" }],
        selectedNodeIds: ["prompt-node"],
    });

    assert.deepEqual(source, {
        title: "Product image workflow",
        nodes: [{
            ref: "node-1",
            type: "text",
            title: "Prompt",
            metadata: {
                content: "Keep this reusable workflow; [sensitive credential removed]; [sensitive credential removed]",
                referenceNote: "Local file [local path removed] reference image [external URL removed]",
                unixReferenceNote: "Files [local path removed] and [local path removed]",
                batchRootRef: "node-2",
                batchChildRefs: ["node-2"],
                primaryImageRef: "node-2",
                groupRef: "node-1",
                nested: { keep: "Keep" },
            },
        }, {
            ref: "node-2",
            type: "image",
            title: "Result image",
        }],
        connections: [{ from: "node-1", to: "node-2" }],
        selectedNodeRefs: ["node-1"],
    });
    assert.doesNotMatch(JSON.stringify(source), /prompt-node|output-node|connection-1|secret-value|secret-api-key|abcdefghijklmnop|D:\\\\private|\/var\/|\/root\/|\/opt\/|file:|https?:\/\//);
});

test("Canvas Skill draft source preserves ordinary slash-separated text and slash commands", () => {
    const source = canvasSkillSource({
        nodes: [{
            id: "prompt-node",
            type: "text",
            title: "Prompt",
            position: { x: 0, y: 0 },
            width: 320,
            height: 180,
            metadata: {
                content: "Story concept/story bible → voiceover/sound effects/music",
                prompt: "/imagine product image",
            },
        }],
        connections: [],
    });

    assert.deepEqual(source, {
        nodes: [{
            ref: "node-1",
            type: "text",
            title: "Prompt",
            metadata: {
                content: "Story concept/story bible → voiceover/sound effects/music",
                prompt: "/imagine product image",
            },
        }],
        connections: [],
    });
});

test("Canvas Skill draft source anonymizes known node IDs inside arbitrary strings", () => {
    const imageNodeId = "8f36ab15-30f1-4c73-b169-f12c36584ddb";
    const source = canvasSkillSource({
        nodes: [{
            id: "prompt-node",
            type: "text",
            title: "Prompt",
            position: { x: 0, y: 0 },
            width: 320,
            height: 180,
            metadata: { composerContent: `Reference @[node:${imageNodeId}] to generate a product image` },
        }, {
            id: imageNodeId,
            type: "image",
            title: "Reference image",
            position: { x: 400, y: 0 },
            width: 320,
            height: 320,
            metadata: {},
        }],
        connections: [],
    });

    assert.equal(
        ((source.nodes as Array<Record<string, unknown>>)[0]?.metadata as Record<string, unknown>).composerContent,
        "Reference @[node:node-2] to generate a product image",
    );
    assert.doesNotMatch(JSON.stringify(source), new RegExp(imageNodeId));
});

test("Canvas Skill draft source anonymizes known node IDs in metadata object keys", () => {
    const imageNodeId = "8f36ab15-30f1-4c73-b169-f12c36584ddb";
    const source = canvasSkillSource({
        nodes: [{
            id: "prompt-node",
            type: "text",
            title: "Prompt",
            position: { x: 0, y: 0 },
            width: 320,
            height: 180,
            metadata: { pluginState: { [`node:${imageNodeId}`]: { label: "Reference image" } } },
        }, {
            id: imageNodeId,
            type: "image",
            title: "Reference image",
            position: { x: 400, y: 0 },
            width: 320,
            height: 320,
            metadata: {},
        }],
        connections: [],
    });
    const metadata = (source.nodes as Array<Record<string, unknown>>)[0]?.metadata as Record<string, unknown>;

    assert.deepEqual(metadata.pluginState, { "node:node-2": { label: "Reference image" } });
    assert.doesNotMatch(JSON.stringify(source), new RegExp(imageNodeId));
});

test("Canvas Skill draft source preserves safe references within the full snapshot range for truncated nodes", () => {
    const targetNodeId = "target-node-id";
    const nodes = Array.from({ length: 301 }, (_, index) => ({
        id: index === 300 ? targetNodeId : `filler-node-${index + 1}`,
        type: "text" as const,
        title: index === 0 ? "Prompt" : `Node ${index + 1}`,
        position: { x: index * 10, y: 0 },
        width: 320,
        height: 180,
        metadata: index === 0 ? { composerContent: `Reference @[node:${targetNodeId}]` } : {},
    }));
    const source = canvasSkillSource({ nodes, connections: [] });
    const firstMetadata = (source.nodes as Array<Record<string, unknown>>)[0]?.metadata as Record<string, unknown>;

    assert.equal(firstMetadata.composerContent, "Reference @[node:node-301]");
    assert.equal(source.truncated, true);
    assert.doesNotMatch(JSON.stringify(source), new RegExp(targetNodeId));
});

test("Canvas Skill draft source limits total length and prioritizes the selected workflow", () => {
    const nodes = Array.from({ length: 320 }, (_, index) => ({
        id: `node-${index + 1}`,
        type: "text" as const,
        title: index === 318 ? "Related node" : index === 319 ? "Selected node" : `Regular node ${index + 1}`,
        position: { x: index * 10, y: 0 },
        width: 320,
        height: 180,
        metadata: { content: "Workflow description ".repeat(2_000) },
    }));
    const source = canvasSkillSource({
        nodes,
        connections: [{ id: "private-connection", fromNodeId: "node-319", toNodeId: "node-320" }],
        selectedNodeIds: ["node-320"],
    });
    const sourceNodes = source.nodes as Array<Record<string, unknown>>;

    assert.ok(JSON.stringify(source).length <= 120_000);
    assert.equal(sourceNodes[0]?.title, "Selected node");
    assert.equal(sourceNodes[1]?.title, "Related node");
    assert.deepEqual(source.connections, [{ from: "node-2", to: "node-1" }]);
    assert.deepEqual(source.selectedNodeRefs, ["node-1"]);
    assert.equal(source.truncated, true);
});

test("Skill drafts reject ordinary external URLs to avoid leaking media addresses from conversation content", () => {
    const draft = {
        name: "product-image-flow",
        displayName: "Product image flow",
        description: "Reusable image generation workflow",
        instructions: "Reference image URL: https://example.com/reference.png",
        shortDescription: "Generate product images from a reusable workflow",
        defaultPrompt: "$product-image-flow",
    };

    assert.throws(() => assertDraftHasNoSensitiveValues(draft, []), /external URL/);
});

test("Skill drafts allow ordinary action names but reject arbitrary local absolute paths", () => {
    const draft = {
        name: "request-review",
        displayName: "Review request",
        description: "Use node-workflow-builder to review a reusable flow",
        instructions: "Run generation-status-check, then use job-application-helper.",
        shortDescription: "Review a reusable workflow",
        defaultPrompt: "$request-review",
    };

    assert.doesNotThrow(() => assertDraftHasNoSensitiveValues(draft, []));
    assert.throws(() => assertDraftHasNoSensitiveValues({ ...draft, instructions: "Read /var/lib/private.png" }, []), /local path/);
    assert.throws(() => assertDraftHasNoSensitiveValues({ ...draft, instructions: "Read file:///root/private.png" }, []), /local path/);
});

test("Event attribution remains complete when turn/started arrives before the turn/start response", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const events: Array<{ type: string; payload: unknown }> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const turnIds: string[] = [];
    const running = client.startTurn("thread-1", "Test", [], "request", undefined, undefined, (turnId) => turnIds.push(turnId));
    const request = writes.find((item) => item.method === "turn/start");
    assert.ok(request);

    testClient.handleNotification("turn/started", { turn: { id: "turn-1", status: "inProgress" } });
    assert.deepEqual(turnIds, ["turn-1"]);
    testClient.handleNotification("item/started", { item: { id: "reasoning-1", type: "reasoning" } });
    testClient.handleNotification("turn/completed", { turn: { id: "turn-1", status: "completed" } });
    testClient.handle({ id: request.id, result: { turn: { id: "turn-1" } } });
    await running;

    assert.deepEqual(turnIds, ["turn-1"]);
    const scopedEvents = events.filter((item) => item.type === "agent_event");
    assert.deepEqual(scopedEvents.map((item) => eventScope(item.payload)), [
        { threadId: "thread-1", turnId: "turn-1" },
        { threadId: "thread-1", turnId: "turn-1" },
        { threadId: "thread-1", turnId: "turn-1" },
    ]);
    assert.deepEqual(eventScope(events.find((item) => item.type === "agent_done")?.payload), { threadId: "thread-1", turnId: "turn-1" });
});

test("onTurn is still called only once when the turn/start response arrives before the notification", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const events: Array<{ type: string; payload: unknown }> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;
    const turnIds: string[] = [];

    const running = client.startTurn("thread-1", "Test", [], "request", undefined, undefined, (turnId) => turnIds.push(turnId));
    const request = writes.find((item) => item.method === "turn/start");
    assert.ok(request);
    testClient.handle({ id: request.id, result: { turn: { id: "turn-1" } } });
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(turnIds, ["turn-1"]);

    testClient.handleNotification("turn/started", { threadId: "thread-1", turn: { id: "turn-1", status: "inProgress" } });
    testClient.handleNotification("turn/completed", { threadId: "thread-1", turn: { id: "turn-1", status: "completed" } });
    await running;

    assert.deepEqual(turnIds, ["turn-1"]);
    assert.equal(events.filter((item) => item.type === "agent_event" && eventType(item.payload) === "turn.started").length, 1);
});

test("The turn/start response callback is used when the turn/started notification is missing", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;
    const turnIds: string[] = [];

    const running = client.startTurn("thread-1", "Test", [], "request", undefined, undefined, (turnId) => turnIds.push(turnId));
    const request = writes.find((item) => item.method === "turn/start");
    assert.ok(request);
    testClient.handle({ id: request.id, result: { turn: { id: "turn-1" } } });
    await new Promise((resolve) => setImmediate(resolve));

    assert.deepEqual(turnIds, ["turn-1"]);
    testClient.handleNotification("turn/completed", { threadId: "thread-1", turn: { id: "turn-1", status: "completed" } });
    await running;
    assert.deepEqual(turnIds, ["turn-1"]);
});

test("onTurn is deduplicated by threadId and turnId", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;
    const turnIds: string[] = [];

    const first = client.startTurn("thread-1", "Test", [], "request", undefined, undefined, (turnId) => turnIds.push(`thread-1:${turnId}`));
    const firstRequest = writes.find((item) => item.method === "turn/start");
    assert.ok(firstRequest);
    testClient.handle({ id: firstRequest.id, result: { turn: { id: "turn-1" } } });
    await new Promise((resolve) => setImmediate(resolve));
    testClient.handleNotification("turn/started", { threadId: "thread-1", turn: { id: "turn-1", status: "inProgress" } });
    testClient.handleNotification("turn/completed", { threadId: "thread-1", turn: { id: "turn-1", status: "completed" } });
    await first;

    const second = client.startTurn("thread-2", "Test", [], "request", undefined, undefined, (turnId) => turnIds.push(`thread-2:${turnId}`));
    const secondRequest = writes.filter((item) => item.method === "turn/start").at(-1);
    assert.ok(secondRequest);
    testClient.handle({ id: secondRequest.id, result: { turn: { id: "turn-1" } } });
    await new Promise((resolve) => setImmediate(resolve));
    testClient.handleNotification("turn/started", { threadId: "thread-2", turn: { id: "turn-1", status: "inProgress" } });
    testClient.handleNotification("turn/completed", { threadId: "thread-2", turn: { id: "turn-1", status: "completed" } });
    await second;

    assert.deepEqual(turnIds, ["thread-1:turn-1", "thread-2:turn-1"]);
});

test("Sparse command-completed notifications preserve command content from the start notification", () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const persisted: unknown[] = [];
    const child = { stdin: { write: () => true } };
    const history = { record: (entry: unknown) => (persisted.push(entry), Promise.resolve()) };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    testClient.handleNotification("item/started", { threadId: "thread-1", turnId: "turn-1", item: { id: "command-1", type: "commandExecution", command: "Get-Location", cwd: "D:\\infinite-canvas" } });
    testClient.handleNotification("item/commandExecution/outputDelta", { threadId: "thread-1", turnId: "turn-1", itemId: "command-1", delta: "D:\\infinite-canvas" });
    testClient.handleNotification("item/completed", { threadId: "thread-1", turnId: "turn-1", item: { id: "command-1", type: "commandExecution", status: "completed", exitCode: 0 } });

    const completed = events.find((event) => event.type === "agent_event" && eventType(event.payload) === "item.completed");
    const item = (completed?.payload as { item?: Record<string, unknown> })?.item;
    assert.equal(item?.command, "Get-Location");
    assert.equal(item?.cwd, "D:\\infinite-canvas");
    assert.equal(item?.status, "completed");
    assert.equal(item?.aggregatedOutput, "D:\\infinite-canvas");
    assert.deepEqual(persisted, [{
        threadId: "thread-1",
        turnId: "turn-1",
        itemId: "command-1",
        sequence: 1,
        item,
    }]);
});

test("Sparse plan-completed notifications preserve streamed text", () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const persisted: unknown[] = [];
    const child = { stdin: { write: () => true } };
    const history = { record: (entry: unknown) => (persisted.push(entry), Promise.resolve()), recordTurn: () => Promise.resolve() };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    testClient.handleNotification("item/plan/delta", { threadId: "thread-1", turnId: "turn-1", itemId: "plan-1", delta: "First step\nSecond step" });
    testClient.handleNotification("item/completed", { threadId: "thread-1", turnId: "turn-1", item: { id: "plan-1", type: "plan", status: "completed" } });

    const completed = events.find((event) => event.type === "agent_event" && eventType(event.payload) === "item.completed");
    assert.equal((completed?.payload as { item?: { text?: string } })?.item?.text, "First step\nSecond step");
    assert.equal(((persisted[0] as { item?: { text?: string } })?.item?.text), "First step\nSecond step");
});

test("Reasoning completion preserves the streamed summary when the completion notification omits summary", () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const persisted: unknown[] = [];
    const child = { stdin: { write: () => true } };
    const history = { record: (entry: unknown) => (persisted.push(entry), Promise.resolve()), recordTurn: () => Promise.resolve() };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    testClient.handleNotification("item/reasoning/summaryTextDelta", { threadId: "thread-1", turnId: "turn-1", itemId: "reasoning-1", summaryIndex: 0, delta: "Analysis result" });
    testClient.handleNotification("item/completed", { threadId: "thread-1", turnId: "turn-1", item: { id: "reasoning-1", type: "reasoning", status: "completed" } });

    const completed = events.find((event) => event.type === "agent_event" && eventType(event.payload) === "item.completed");
    assert.equal((completed?.payload as { item?: { summary?: string } })?.item?.summary, "Analysis result");
    assert.equal(((persisted[0] as { item?: { summary?: string } })?.item?.summary), "Analysis result");
});

test("Streaming updates send only the current delta without retransmitting accumulated text", async () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const child = { stdin: { write: () => true } };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    testClient.handleNotification("item/agentMessage/delta", { threadId: "thread-1", turnId: "turn-1", itemId: "assistant-1", delta: "First segment" });
    await new Promise((resolve) => setTimeout(resolve, 50));
    testClient.handleNotification("item/agentMessage/delta", { threadId: "thread-1", turnId: "turn-1", itemId: "assistant-1", delta: "Second segment" });
    await new Promise((resolve) => setTimeout(resolve, 50));

    const updates = events.filter((event) => event.type === "agent_event" && eventType(event.payload) === "item.updated");
    assert.deepEqual(updates.map((event) => (event.payload as { item: { delta?: string; text?: string } }).item), [
        { id: "assistant-1", type: "agent_message", delta: "First segment" },
        { id: "assistant-1", type: "agent_message", delta: "Second segment" },
    ]);
});

test("New collaboration-tool completion notifications are normalized and written to supplemental history", () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const persisted: unknown[] = [];
    const child = { stdin: { write: () => true } };
    const history = { record: (entry: unknown) => (persisted.push(entry), Promise.resolve()), recordTurn: () => Promise.resolve() };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    testClient.handleNotification("item/completed", { threadId: "thread-1", turnId: "turn-1", item: { id: "collab-1", type: "collabAgentToolCall", status: "completed" } });

    const completed = events.find((event) => event.type === "agent_event" && eventType(event.payload) === "item.completed");
    assert.equal((completed?.payload as { item?: { type?: string } })?.item?.type, "collab_tool_call");
    assert.equal(((persisted[0] as { item?: { type?: string } })?.item?.type), "collab_tool_call");
});

test("Parallel items are persisted in start order rather than completion order", () => {
    const persisted: unknown[] = [];
    const child = { stdin: { write: () => true } };
    const history = { record: (entry: unknown) => (persisted.push(entry), Promise.resolve()) };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    testClient.handleNotification("item/started", { threadId: "thread-1", turnId: "turn-1", item: { id: "first", type: "commandExecution", command: "first" } });
    testClient.handleNotification("item/started", { threadId: "thread-1", turnId: "turn-1", item: { id: "second", type: "commandExecution", command: "second" } });
    testClient.handleNotification("item/completed", { threadId: "thread-1", turnId: "turn-1", item: { id: "second", type: "commandExecution", status: "completed" } });
    testClient.handleNotification("item/completed", { threadId: "thread-1", turnId: "turn-1", item: { id: "first", type: "commandExecution", status: "completed" } });

    assert.deepEqual(persisted.map((entry) => ({ itemId: (entry as { itemId: string }).itemId, sequence: (entry as { sequence: number }).sequence })), [
        { itemId: "second", sequence: 2 },
        { itemId: "first", sequence: 1 },
    ]);
});

test("Turn completion persists this turn's input and terminal turn state", async () => {
    const persistedTurns: unknown[] = [];
    const writes: Array<Record<string, unknown>> = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const history = { record: () => Promise.resolve(), recordTurn: (entry: unknown) => (persistedTurns.push(entry), Promise.resolve()) };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const running = client.startTurn("thread-1", "$command-runner Run Get-Location", [], "request", undefined, undefined, undefined, undefined, "Run Get-Location");
    const request = writes.find((item) => item.method === "turn/start");
    assert.ok(request);
    testClient.handle({ id: request.id, result: { turn: { id: "turn-1" } } });
    await new Promise((resolve) => setImmediate(resolve));
    testClient.handleNotification("turn/completed", { threadId: "thread-1", turn: { id: "turn-1", status: "completed", durationMs: 120 } });
    await running;

    assert.deepEqual(persistedTurns, [{ threadId: "thread-1", turnId: "turn-1", turn: { id: "turn-1", status: "completed", durationMs: 120, input: "$command-runner Run Get-Location", messageText: "Run Get-Location" } }]);
});

test("Turn completion waits for supplemental history persistence before broadcasting", async () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    let release!: () => void;
    const persisted = new Promise<void>((resolve) => { release = resolve; });
    const child = { stdin: { write: () => true } };
    const history = { record: () => Promise.resolve(), recordTurn: () => persisted };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    testClient.handleNotification("turn/completed", { threadId: "thread-1", turn: { id: "turn-1", status: "completed" } });
    assert.equal(events.some((event) => event.type === "agent_event" && eventType(event.payload) === "turn.completed"), false);
    assert.equal(events.some((event) => event.type === "agent_done"), false);

    release();
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(events.some((event) => event.type === "agent_event" && eventType(event.payload) === "turn.completed"), true);
    assert.equal(events.some((event) => event.type === "agent_done"), true);
});

test("Turn state that cannot be reused across processes is cleared when app-server becomes invalid", () => {
    const child = { stdin: { write: () => true } };
    const client = Reflect.construct(CodexAppClient, [child, () => undefined, emptyEventHistory]) as CodexAppClient;
    const testClient = client as unknown as TestClient;
    testClient.completedTurns.set("thread-1\0turn-1", null);
    testClient.plansByTurn.set("thread-1\0turn-1", { threadId: "thread-1" });
    testClient.lastUsage = { inputTokens: 1 };

    testClient.failAll("app-server stopped");

    assert.equal(testClient.completedTurns.size, 0);
    assert.equal(testClient.plansByTurn.size, 0);
    assert.equal(testClient.lastUsage, null);
});

test("A failed terminal state is persisted when app-server exits before turn completion notification", async () => {
    const events: Array<{ type: string; payload: unknown }> = [];
    const persistedTurns: unknown[] = [];
    const child = { stdin: { write: () => true } };
    const history = { record: () => Promise.resolve(), recordTurn: (entry: unknown) => (persistedTurns.push(entry), Promise.resolve()) };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const running = client.startTurn("thread-1", "$failure-check Run a failing task", [], "request", undefined, undefined, undefined, undefined, "Run a failing task");
    testClient.handle({ id: 1, result: { turn: { id: "turn-1" } } });
    await new Promise((resolve) => setImmediate(resolve));
    testClient.failAll("Codex app-server exited: 1");
    await assert.rejects(running, /Codex app-server exited/);

    assert.deepEqual(persistedTurns, [{
        threadId: "thread-1",
        turnId: "turn-1",
        turn: { id: "turn-1", status: "failed", error: { message: "Codex app-server exited: 1" }, input: "$failure-check Run a failing task", messageText: "Run a failing task" },
    }]);
    const completed = events.find((event) => event.type === "agent_event" && eventType(event.payload) === "turn.completed");
    assert.equal((completed?.payload as { status?: string })?.status, "failed");
});

test("A failed terminal state is still persisted when turn/started arrived but turn/start has not responded before exit", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const events: Array<{ type: string; payload: unknown }> = [];
    const persistedTurns: unknown[] = [];
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const history = { record: () => Promise.resolve(), recordTurn: (entry: unknown) => (persistedTurns.push(entry), Promise.resolve()) };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const running = client.startTurn("thread-1", "Exit before response", [], "request");
    assert.ok(writes.some((item) => item.method === "turn/start"));
    testClient.handleNotification("turn/started", { threadId: "thread-1", turn: { id: "turn-1", status: "inProgress" } });
    testClient.failAll("Codex app-server exited: 1");
    await assert.rejects(running, /Codex app-server exited/);

    assert.deepEqual(persistedTurns, [{
        threadId: "thread-1",
        turnId: "turn-1",
        turn: { id: "turn-1", status: "failed", error: { message: "Codex app-server exited: 1" }, input: "Exit before response" },
    }]);
    assert.equal(events.some((event) => event.type === "agent_event" && eventType(event.payload) === "turn.completed"), true);
    assert.equal(events.some((event) => event.type === "agent_done"), true);
});

test("When app-server exits the turn waits for failed history persistence before ending", async () => {
    const writes: Array<Record<string, unknown>> = [];
    const events: Array<{ type: string; payload: unknown }> = [];
    let release!: () => void;
    const persisted = new Promise<void>((resolve) => { release = resolve; });
    const child = { stdin: { write: (line: string) => (writes.push(JSON.parse(line)), true) } };
    const history = { record: () => Promise.resolve(), recordTurn: () => persisted };
    const client = Reflect.construct(CodexAppClient, [child, (type: string, payload: unknown) => events.push({ type, payload }), history]) as CodexAppClient;
    const testClient = client as unknown as TestClient;

    const running = client.startTurn("thread-1", "Wait for persistence", [], "request");
    const request = writes.find((item) => item.method === "turn/start");
    assert.ok(request);
    testClient.handle({ id: request.id, result: { turn: { id: "turn-1" } } });
    await new Promise((resolve) => setImmediate(resolve));
    let settled = false;
    const outcome = running.then(() => { settled = true; }, () => { settled = true; });

    testClient.failAll("Codex app-server exited: 1");
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(settled, false);
    assert.equal(events.some((event) => event.type === "agent_event" && eventType(event.payload) === "turn.completed"), false);
    assert.equal(events.some((event) => event.type === "agent_done"), false);

    release();
    await outcome;
    assert.equal(settled, true);
    assert.equal(events.some((event) => event.type === "agent_event" && eventType(event.payload) === "turn.completed"), true);
    assert.equal(events.some((event) => event.type === "agent_done"), true);
});

function eventScope(payload: unknown) {
    const value = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    return { threadId: value.thread_id, turnId: value.turn_id };
}

function eventType(payload: unknown) {
    return payload && typeof payload === "object" ? (payload as Record<string, unknown>).type : undefined;
}
