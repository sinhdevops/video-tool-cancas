import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { SkillStore, SkillStoreError } from "./store.js";

test("Create, read, and update a canvas-specific Skill", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);

    const created = await store.create({
        name: "product-grid",
        description: "Generate a product grid",
        instructions: "Create a nine-grid generation workflow from product information.",
        interface: {
            displayName: "Product Grid Generator",
            shortDescription: "Automatically plan and generate a product image grid from product details and reference images",
            defaultPrompt: "Use $product-grid to build a product image grid.",
        },
    });
    assert.equal(created.managed, true);
    assert.equal(created.interface?.displayName, "Product Grid Generator");
    assert.equal(created.revision.length, 64);
    assert.equal(store.isManagedPath(created.path), true);
    const openAi = await fs.readFile(path.join(path.dirname(created.path), "agents", "openai.yaml"), "utf8");
    assert.match(openAi, /^interface:/m);
    assert.match(openAi, /display_name: "Product Grid Generator"/);

    const updated = await store.update("product-grid", {
        description: "Generate a product image grid",
        instructions: "Analyze the product first, then create the nine-grid generation workflow.",
        interface: { displayName: "Product Grid Generator" },
        expectedRevision: created.revision,
    });
    assert.equal(updated.description, "Generate a product image grid");
    assert.notEqual(updated.revision, created.revision);
    assert.deepEqual(updated.interface, { displayName: "Product Grid Generator" });
});

test("Reject overwrite or deletion when revisions do not match", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);
    const created = await store.create({ name: "demo", description: "Demo Skill", instructions: "Run the demo workflow." });

    await assert.rejects(store.update("demo", {
        description: "Stale change",
        instructions: "Must not be written.",
        expectedRevision: "0".repeat(64),
    }), (error: unknown) => error instanceof SkillStoreError && error.statusCode === 409);
    await assert.rejects(store.delete("demo", "0".repeat(64)), (error: unknown) => error instanceof SkillStoreError && error.statusCode === 409);
    assert.equal((await store.get("demo")).revision, created.revision);
});

test("Clearing interface fields preserves OpenAI metadata not managed by the canvas", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);
    const created = await store.create({
        name: "metadata-demo",
        description: "Demo interface metadata",
        instructions: "Run the demo workflow.",
        interface: { displayName: "Demo", defaultPrompt: "Use $metadata-demo to run the demo." },
    });
    const openAiFile = path.join(path.dirname(created.path), "agents", "openai.yaml");
    await fs.writeFile(openAiFile, "interface:\n  display_name: Demo\n  default_prompt: Use $metadata-demo to run the demo.\n  icon_small: ./assets/icon.png\n  brand_color: '#336699'\n", "utf8");
    const current = await store.get("metadata-demo");

    const updated = await store.update("metadata-demo", {
        description: current.description,
        instructions: current.instructions,
        interface: null,
        expectedRevision: current.revision,
    });
    const openAi = await fs.readFile(openAiFile, "utf8");
    assert.equal(updated.interface, undefined);
    assert.match(openAi, /icon_small:/);
    assert.match(openAi, /brand_color:/);
    assert.doesNotMatch(openAi, /display_name:|default_prompt:/);
});

test("Name, body size, and default prompt are validated", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);

    await assert.rejects(store.create({ name: "Invalid_Name", description: "Invalid", instructions: "Invalid" }), (error: unknown) => error instanceof SkillStoreError && error.statusCode === 400);
    await assert.rejects(store.create({ name: "invalid-description", description: "Contains <tag>", instructions: "Invalid" }), /angle brackets/);
    await assert.rejects(store.create({ name: "too-large", description: "Too large", instructions: "x".repeat(90_000) }), /256KiB/);
    await assert.rejects(store.create({
        name: "prompt-check",
        description: "Validate default prompt",
        instructions: "Run the workflow.",
        interface: { defaultPrompt: "Use this skill." },
    }), /\$prompt-check/);
    await assert.rejects(store.create({
        name: "prompt-check",
        description: "Validate default prompt boundary",
        instructions: "Run the workflow.",
        interface: { defaultPrompt: "Use $prompt-check-extra instead." },
    }), /\$prompt-check/);
    await assert.rejects(store.create({
        name: "prompt-check",
        description: "Validate namespaced prompt boundary",
        instructions: "Run the workflow.",
        interface: { defaultPrompt: "Use $prompt-check:other instead." },
    }), /\$prompt-check/);
    await assert.rejects(store.create({
        name: "short-description-check",
        description: "Validate card short-description length",
        instructions: "Run the workflow.",
        interface: { shortDescription: "Too short" },
    }), /at least 25 characters/);
    await assert.rejects(store.create({
        name: "prompt-check",
        description: "Validate default prompt casing",
        instructions: "Run the workflow.",
        interface: { defaultPrompt: "Use $PROMPT-CHECK instead." },
    }), /\$prompt-check/);
    await assert.rejects(store.create({
        name: "invalid-interface",
        description: "Validate interface metadata",
        instructions: "Run the workflow.",
        interface: false as never,
    }), /Invalid Skill interface metadata/);
});

test("A failed update validation does not rewrite SKILL.md early", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);
    const created = await store.create({ name: "safe-update", description: "Keep original content", instructions: "Run the original workflow." });

    await assert.rejects(store.update("safe-update", {
        description: "Must not be written",
        instructions: "Must not be written.",
        interface: { defaultPrompt: "Missing Skill name" },
        expectedRevision: created.revision,
    }), /\$safe-update/);
    assert.deepEqual(await store.get("safe-update"), created);
});

test("Reject non-object openai.yaml", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);
    const created = await store.create({ name: "invalid-metadata", description: "Validate metadata", instructions: "Run the workflow." });
    const agentsDir = path.join(path.dirname(created.path), "agents");
    await fs.mkdir(agentsDir);
    await fs.writeFile(path.join(agentsDir, "openai.yaml"), "- invalid\n", "utf8");

    await assert.rejects(store.get("invalid-metadata"), (error: unknown) => error instanceof SkillStoreError && error.statusCode === 409);
});

test("Incomplete update requests return validation errors instead of runtime exceptions", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);

    await assert.rejects(store.update("demo", undefined as never), (error: unknown) => error instanceof SkillStoreError && error.statusCode === 400);
});

test("Empty interface metadata reads as empty", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);
    const created = await store.create({ name: "empty-interface", description: "Empty interface metadata", instructions: "Run the workflow." });
    const agentsDir = path.join(path.dirname(created.path), "agents");
    await fs.mkdir(agentsDir);
    await fs.writeFile(path.join(agentsDir, "openai.yaml"), "interface: {}\n", "utf8");

    assert.equal((await store.get("empty-interface")).interface, undefined);
});

test("Reading or modifying a missing Skill does not create a directory", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);
    const skillsRoot = path.join(workspace, ".agents", "skills");

    await assert.rejects(store.get("missing"), (error: unknown) => error instanceof SkillStoreError && error.statusCode === 404);
    await assert.rejects(store.update("missing", {
        description: "Missing",
        instructions: "Must not be written.",
        expectedRevision: "0".repeat(64),
    }), (error: unknown) => error instanceof SkillStoreError && error.statusCode === 404);
    await assert.rejects(store.delete("missing", "0".repeat(64)), (error: unknown) => error instanceof SkillStoreError && error.statusCode === 404);
    await assert.rejects(fs.access(skillsRoot));
});

test("Updates leave only complete files and no temporary files", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);
    const created = await store.create({
        name: "atomic-update",
        description: "Verify atomic update",
        instructions: "Run the old workflow.",
        interface: { displayName: "Atomic update" },
    });

    const updated = await store.update("atomic-update", {
        description: "Verify complete update",
        instructions: "Run the new workflow.",
        interface: { displayName: "Complete update" },
        expectedRevision: created.revision,
    });
    const skillDirectory = path.dirname(updated.path);
    const skillText = await fs.readFile(updated.path, "utf8");
    const openAiText = await fs.readFile(path.join(skillDirectory, "agents", "openai.yaml"), "utf8");
    assert.match(skillText, /description: Verify complete update/);
    assert.match(skillText, /Run the new workflow/);
    assert.match(openAiText, /display_name: "Complete update"/);
    assert.deepEqual((await fs.readdir(skillDirectory)).filter((name) => name.endsWith(".tmp")), []);
    assert.deepEqual((await fs.readdir(path.join(skillDirectory, "agents"))).filter((name) => name.endsWith(".tmp")), []);
});

test("Reject non-object interface metadata", async (context) => {
    const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "canvas-skill-store-"));
    context.after(() => fs.rm(workspace, { recursive: true, force: true }));
    const store = new SkillStore(workspace);
    const created = await store.create({ name: "invalid-interface", description: "Validate interface metadata", instructions: "Run the workflow." });
    const agentsDir = path.join(path.dirname(created.path), "agents");
    await fs.mkdir(agentsDir);
    await fs.writeFile(path.join(agentsDir, "openai.yaml"), "interface: false\n", "utf8");

    await assert.rejects(store.get("invalid-interface"), (error: unknown) => error instanceof SkillStoreError && error.statusCode === 409);
});
