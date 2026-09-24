# AGENTS.md

This document defines the rules for AI and automated development in this project. Read the existing code before making changes and follow the current project structure and conventions.

## Core principles

- Read the existing code before editing it, and reuse the current structure and patterns whenever possible.
- Keep code small and direct. Do not introduce complex abstractions when a simple implementation is sufficient.
- Prefer mature, stable libraries for standard formats, protocols, parsing, compression, encryption, dates, and similar general-purpose capabilities. Do not reimplement low-level behavior unless the user explicitly asks for it or the project already requires an existing implementation to be preserved.
- Do not add large compatibility branches for hypothetical scenarios. Implement only the currently defined requirements.
- The project is not yet in production, so backward compatibility for old local data is not required. When local storage structures change, use the new design directly unless the user explicitly asks for migration support.
- After writing code, do not run syntax checks, tests, or builds unless the user explicitly asks. The user will run them.
- Do not modify unrelated files or perform opportunistic refactors.
- If the workspace already contains user changes, do not revert or overwrite them. Add only the changes required for the current task.

## Repeated project guidance

- When the same problem repeatedly appears during development, or the user repeatedly calls out the same requirement, add that requirement to this file.
- Write new rules as clear, actionable instructions instead of vague reminders.
- Place each new rule in the most relevant section. If no section fits, add it under "Project notes".

## Frontend conventions

- The frontend uses Vite, React, React Router, TypeScript, Ant Design, Tailwind, and Zustand.
- When writing Ant Design code, refer to https://ant.design/llms-full.txt for component APIs, examples, and design guidance, while prioritizing the project's installed Ant Design version and existing patterns.
- Put external service requests in `web/src/services/api/`. The browser frontend connects directly to those services; do not assume a project backend exists.
- Put global or cross-page state in `web/src/stores/` when appropriate.
- When state or actions already live in a global store or hook, components should use that store or hook directly instead of forwarding many props through multiple layers.
- Do not pass global components, constants, or configuration through multiple component layers. Read them from their global source where needed.
- UI side effects reused by multiple pages, such as copy-and-notify, download-and-notify, or shared confirmation dialogs, should usually be extracted into a global hook under `web/src/hooks/`. Do not put them in a store unless they represent shared or subscribable state.
- Route pages belong in `web/src/pages/`, layouts in `web/src/layouts/`, and route configuration in `web/src/router.tsx`.
- Canvas pages belong in `web/src/pages/canvas/`, canvas components in `web/src/components/canvas/`, canvas state in `web/src/stores/canvas/`, and canvas utilities in `web/src/lib/canvas/`.
- Organize pages by directory, for example `web/src/pages/image/index.tsx`. If a page has only one main business component, keep it in the page entry instead of creating a separate `Manager` component that only forwards props.
- Do not add components that only rename or forward another component, such as `return <X>{children}</X>`. Use the real component directly or keep the logic in the current file.
- Page-private hooks belong inside the page directory, for example `admin/assets/use-admin-assets.ts`. Move a hook to the shared `hooks/` directory only when multiple pages actually reuse it.
- Admin page-private components belong in each page's own `components/` directory, for example `admin/assets/components/` or `admin/prompts/components/`. Do not put single-page components into a generic shared admin directory.
- Configure admin themes, backgrounds, card shadows, table colors, and similar shared appearance in `web/src/lib/app-theme.ts`, `AppProviders`, or a necessary global CSS scope. Page-private components should not implement their own `dark ? ...` theme branches.
- Configure Ant Design Dropdown, Menu, Select, Cascader, TreeSelect, and similar popup backgrounds, hover states, and selected states globally through alias/component tokens in `web/src/lib/app-theme.ts`. Do not override those colors inside individual business components.
- Prefer function components and existing hooks. Do not introduce a large new state-management system.
- Prefer `lucide-react` or Ant Design icons already used by the project.
- User-facing application copy must be internationalized and support both English (`en-US`) and Vietnamese (`vi-VN`). Do not hardcode Chinese UI copy.
- Avoid placing unrelated logic inside components. Extract genuinely complex logic into a colocated utility or small component.
- Prefer component-owned styling. Use Tailwind classes or small inline styles for private component styles instead of adding large amounts of global CSS.
- Global CSS should contain only base variables, resets, cross-page shared styles, and necessary third-party overrides. Do not place page-private styles in `globals.css`.
- Keep frontend code short and direct. Avoid unnecessary component splitting, deep prop forwarding, and abstraction that increases code volume without a clear benefit.
- Use `localforage` by default when frontend business data needs browser persistence. Use `localStorage` only for very small configuration values; do not use it for business lists, generation history, images, base64 data, or large JSON payloads.

## Canvas UI conventions

- Canvas UI must follow the current canvas theme.
- Prefer `canvasThemes`, `useThemeStore`, or Ant Design `ConfigProvider` tokens.
- Do not hardcode black, white, stone, slate, or similar colors in ways that break light/dark theme consistency.
- New canvas buttons, dialogs, and floating panels should reuse the existing toolbar, node panel, and Modal visual language whenever possible.
- The top canvas toolbar and status information should use a minimal flat style: no borders, shadows, or pill backgrounds; blend with the overall background, keep button weight low, and use only subtle hover feedback.
- In lists such as the left canvas panel, thumbnails for non-image types such as text, config, video, and audio should not use gray fills like `theme.node.fill` (`#e7e5df` / `#292524`). Show icons without unnecessary background fills.
- Canvas action buttons such as Add, Export, and Select should use flat transparent styling by default, with only subtle `hover:bg-black/5 dark:hover:bg-white/10` feedback. Do not use `theme.toolbar.activeBg` or `theme.node.fill` as decorative button backgrounds. Gray active backgrounds are reserved for actual selected states.
- Image-node sizing must respect the original aspect ratio unless a feature explicitly requires free transformation.
- Batch generation, multi-image display, assistant panels, and similar canvas interactions should stay compact and avoid consuming unnecessary canvas space.

## Documentation conventions

- Keep README concise and limited to the project introduction, core features, quick start, and documentation entry points.
- `docs/index.md` is the documentation index for AI use. Do not move it into `docs/content/docs/`.
- Detailed feature documentation belongs in `docs/content/docs/overview/features.mdx`.
- Future work belongs in `docs/content/docs/progress/todo.mdx`.
- Implemented items that still require user testing belong in `docs/content/docs/progress/pending-test.mdx`.
- `pending-test.mdx` records the testable changes actually made in the current version. `CHANGELOG.md` under `Unreleased` should contain only version-level summaries rather than duplicating implementation details item by item.
- After every significant user-visible change (feature addition, adjustment, removal, interface change, or tool change), append one English summary line to `CHANGELOG.md` under `Unreleased`, prefixed with `[Added]`, `[Changed]`, `[Fixed]`, or `[Optimized]`. Pure internal refactors, formatting, and other non-user-visible changes do not require an entry.
- When a TODO item is completed, move it from `docs/content/docs/progress/todo.mdx` to `docs/content/docs/progress/pending-test.mdx`. Do not move it directly into the formal feature documentation. Update `features.mdx` only after the user confirms testing passed.
- Before completing each task, check `todo.mdx` and `pending-test.mdx` and update them when the actual feature or pending-test state changed. If nothing changed, confirm that no update is needed.
- Do not put stale dates in documentation unless the user explicitly asks for a specific date to be recorded.
- Project documentation and developer-facing code comments must be written in English.

## Release process

- When releasing a version, move the current `Unreleased` changes into a new version section and keep an empty `Unreleased` heading.
- Increment the current version and update the root `VERSION` file.
- Commit all current uncommitted code during the release process.
- After committing, tag that commit with the new version, for example `v0.0.5`.
- Do not compile, test, or build during the release process unless the user explicitly asks.

## PR review and handling

- Review "requirement value" and "implementation quality" separately and give a conclusion for each. Poor implementation does not mean the requirement has no value, and a valuable requirement does not mean the current code is mergeable.
- Evaluate requirement value independently from project direction, user scenarios, existing capabilities, and future plans. If the project context does not establish whether a requirement is needed, ask the user instead of inferring from code quality, author identity, or change size.
- For implementation quality, focus on correctness, security, scope, duplicated code, unrelated files, reuse of existing structure, maintainability, tests/documentation, and conflicts with the latest `main`. A large diff, apparent AI generation, or duplicated code is a signal for closer review, not a standalone reason to reject the requirement.
- When a requirement has value but the implementation is unacceptable, prefer asking the author to revise it, extracting useful ideas and reimplementing locally, or preserving the requirement in an issue/TODO. Do not reject the requirement together with the implementation.
- Before recommending that a PR be closed, explain the requirement value, implementation quality, reusable ideas, and recommended handling separately, then obtain explicit user confirmation. For batch closures, make each PR's retained requirement status clear.
- You may review, fix, test, and prepare commits on an isolated branch. Before merging anything into `main`, explain the fixes, test results, risks, and conflicts and obtain explicit user approval. Force-pushing a PR author's branch also requires advance explanation and explicit approval.

## Project notes

- Before adding or changing timeouts, retry counts, size limits, concurrency caps, or other behavior-changing boundaries, explain the affected flow, default value, and failure behavior to the user and obtain confirmation. Do not silently introduce guessed limits as internal details.
- Canvas projects and My Assets are primarily stored in the browser. Do not claim that cloud sync is already supported.
- AI API keys are stored in the browser and requests are sent directly from the frontend to OpenAI-compatible endpoints. Security documentation must state this clearly when relevant.
- Docker static asset paths are still a TODO. Do not overstate production deployment verification in the documentation.
- Agent conversation messages must be associated by `threadId`, `turnId`, and `itemId`. Realtime events may supplement turns that have not yet materialized; once a historical snapshot becomes authoritative, do not merge duplicate copies of the same message.
- Agent protocol versions and message-storage versions must be managed independently. Before migrating the message storage format, create a backup. If the version is unknown, the manifest is damaged, or backup conflicts exist, refuse to overwrite the original files. Never silently trim historical metadata based on record count or file size.
- During local startup or browser acceptance testing, do not close browser windows or tabs already opened by the user. Use a separate test page for automated verification so the user's current page and conversation state are not interrupted.
