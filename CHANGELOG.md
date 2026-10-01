# CHANGELOG

## Unreleased

+ [Added] Added project-level character reference images and a storyboard approval step for ordered scenes, cast, dialogue, and estimated durations before image generation.
+ [Fixed] Story-task Retry now reissues failed and interrupted image requests from both the workflow dialog and linked canvas image nodes; Flow injection failures explain how to reconnect and retry.
+ [Changed] Provider model selectors now list only successfully verified connections, retain successful verification across reloads, and show consistent provider names and connection badges in English and Vietnamese Settings.
+ [Changed] Replaced the broad Flowboard ignore rule with ignores for local secrets, generated data, virtual environments, caches, and extension metadata; documented a native Windows Python venv setup for Flowboard, Codex, and Google Flow.
+ [Fixed] Report unreachable provider endpoints with safe browser diagnostics, and clarify that story analysis and image generation use separately selected models.
+ [Added] Added Codex built-in GPT Image generation and editing through the signed-in local Canvas Agent, with explicit provider routing, usage, and story-model snapshot guidance.
+ [Added] Added Codex CLI OAuth for Canvas prompt improvement and story analysis, with image-reference vision inputs and an optional configured text-API provider.
+ [Added] Added Google Flow image generation, image editing, and single-image-to-video through the local Flowboard Agent and its signed-in Chrome session bridge; video tasks can resume after page reload.

+ [Fixed] Image model pickers now normalize saved model names and explain unavailable selections with a provider-settings shortcut; first-time configuration retains the configured default provider.

+ [Fixed] Story model selectors now follow saved provider configuration, hide unavailable selections, and enforce text/image capabilities before execution.

+ [Fixed] Closed the local-model busy indicator JSX expression that prevented Vite from scanning application dependencies.

+ [Added] Added an automated story-to-canvas workflow with validated character identities and scene casts, sequential reference-based image generation, persistent progress, and targeted regeneration.

+ [Added] Added a local ComfyUI image pipeline with verified SDXL-Lightning downloads, local-model settings, and per-model image generation alongside GPT/API providers.
+ [Fixed] Removed the unused Pro Components dependency that prevented npm installation with Ant Design 6.
+ [Fixed] Allowed local data and blob reads in the browser CSP so generated base64 images can be saved and reused without a Failed to fetch error.
+ [Changed] Configured the local AI provider to use `http://127.0.0.1:3001` with the local chatgpt2api credential and `gpt-5-6-thinking` as the default text model; untouched legacy OpenAI defaults are migrated automatically.
+ [Changed] Changed the local web application port from `3000` to `3333`; Docker and local integration references now use the same port while docs remain exposed on `3001`.
+ [Changed] Hardened the local edition so runtime network access is restricted to loopback services and OpenAI/ChatGPT domains, with third-party analytics, Gemini, Claude CLI, remote prompt sources, remote plugins, external CDN imports, automatic registry/version lookups, and tag-triggered publishing disabled or removed.
+ [Changed] Local development, preview, Docker app, and Docker docs ports now bind to `127.0.0.1`; default Compose files build from local source instead of pulling published images.
+ [Changed] Converted project documentation, developer-facing source text, comments, tests, and runtime messages to English, and replaced the Chinese application locale with Vietnamese alongside English.
+ [Changed] Switched repository branding and runtime configuration to the emsinhkay local branch, removing upstream-author promotion, hosted-site dependencies, remote version checks, and the default remote plugin registry dependency.

## v0.19.0 - 2026-09-16

+ [Optimized] Canvas images, element lists, node-reference bars, asset cards, and image-generation history now render WebP thumbnails to avoid repeatedly decoding full-resolution images.
+ [Optimized] Thumbnails remain local only and are not written into node or asset data, exports, or WebDAV synchronization.
+ [Changed] Zoomed preview, download, export, and generation references continue to use original images.
+ [Fixed] Image generation, image editing, and Gemini image-generation requests now use a 10-minute timeout instead of remaining indefinitely in a generating state.
+ [Added] Added ZCode plugin support so ZCode can connect to Canvas Agent and operate the canvas like Codex.
+ [Optimized] Action buttons over images and text appear only on hover so they no longer cover content.
+ [Optimized] Group-drop detection and node-position updates are computed in the same frame while dragging, improving responsiveness on large canvases.
+ [Optimized] Canvas connections are culled by viewport, improving pan and zoom performance with many nodes and edges.

## v0.18.0 - 2026-09-07

+ [Changed] Image 1K / 2K / 4K sizes now use a fixed dimension table based on aspect ratio.
+ [Changed] When the local proxy is enabled, WebDAV connection tests and synchronization also route through the local proxy; disabling it restores direct connections.
+ [Fixed] WebDAV synchronization records deleted canvases so a later sync does not restore stale remote canvases locally.
+ [Added] Added a Local Proxy tab in configuration. When enabled, model listing, image generation, video generation, text generation, audio generation, and related requests route through the local proxy; a standalone `node canvas-proxy/index.js` forwarding tool is included.
+ [Added] Multi-selected nodes now show one dashed group selection and can be wrapped into a group node with one action; groups can also be dissolved.
+ [Changed] Image settings now separate 1K/2K/4K/auto from aspect ratio and calculate dimensions from both. Video settings now calculate width/height from 480p/720p/1080p and 1:1, 3:4, 4:3, 16:9, 9:16, or 21:9, with a 4–30 second duration slider.
+ [Changed] Without a custom invocation script, built-in OpenAI/Gemini video requests use the same fields as the generated template, sending first/last frames or omni references according to mode.
+ [Added] Video settings now support first/last-frame and omni-reference modes; custom scripts can distinguish reference fields through `params.mode`.
+ [Fixed] Gemini image generation now passes ratio and size through `generationConfig.imageConfig` instead of `responseFormat`.
+ [Fixed] Default invocation-script templates now use English function syntax with JSDoc for every field and include image quality, background, and video-reference media.
+ [Optimized] Custom video invocation scripts can use reference video and audio; script editing now uses a full-screen stepped configuration and can copy script-writing guidance for external AI tools.
+ [Added] Canvas video nodes persist remote task IDs, automatically resume status polling after refresh, and support manual status checks until success, task failure, or query failure.
+ [Fixed] My Assets image downloads now read the local file data directly, avoiding failures caused by differing preview/download URLs or titles containing non-ASCII characters, spaces, or punctuation.
+ [Fixed] Upstream text attached to assembled generation prompts is now grouped as numbered “Text N” blocks so multiple text references map clearly to prompt references.
+ [Fixed] Multi-reference image editing now submits references with the OpenAI-compatible `image[]` format instead of repeated `image` fields.
+ [Fixed] Importing API credentials by URL now updates a matching channel by Base URL or adds a separate channel rather than overwriting the first channel; missing or invalid Base URLs leave configuration unchanged.

## v0.17.0 - 2026-09-02

+ [Fixed] The documentation site's default English route no longer enters a redirect loop caused by internal locale rewriting.
+ [Optimized] The mobile docs menu now includes category switching, while desktop docs include a scroll-synchronized table of contents.
+ [Optimized] The canvas element list now shows grouped tree hierarchy with expandable/collapsible group contents.
+ [Optimized] Canvas Agent generation flows reuse prompt text composed only from existing node references instead of creating duplicate text nodes.
+ [Added] Added a reference-content bar above node inputs, with preview/removal and continuous canvas-node selection; group references expand to all group content and removing any expanded item disconnects the whole group reference.
+ [Added] Video-node context menus can capture first, last, or current frames into image nodes for continuity workflows.
+ [Changed] Removed the image-generation button from the top-right of text nodes to keep body content uncluttered.
+ [Changed] Multiple text-generation results now share one text node, with additional results available as expandable alternatives.
+ [Added] Group nodes can be used as generation input and referenced with a single connection or `@` reference to all valid resources inside the group.
+ [Fixed] Transparent images retain transparency when multi-image alternatives are expanded instead of receiving a white card background.
+ [Fixed] Canvas Agent redacts common credentials before forwarding CLI error logs so debug logs and browser event streams do not expose secrets.
+ [Fixed] Canvas Agent configuration directories and files now use stricter access permissions to reduce exposure of local connection tokens to other system users.
+ [Fixed] Canvas Agent automatic connection credentials now use the URL fragment and are cleared immediately after reading, preventing tokens from entering server logs, Referer headers, or browser history.
+ [Fixed] GPT Image model requests no longer send the unsupported `response_format` parameter.
+ [Fixed] Temporary image URLs returned by APIs are downloaded, validated, and saved locally with cancellation support; when cross-origin reads fail, the original displayable URL is retained.
+ [Changed] Local mask editing now creates a mask-annotation image on the canvas instead of using an API `mask` parameter.

## v0.16.0 - 2026-08-18

+ [Added] Added Freestylefly GPT Image 2 as a built-in prompt source.
+ [Changed] Removed the Volcengine Ark protocol and Seedance-specific integration.
+ [Changed] The canvas now defaults to the move tool, allowing direct dragging of elements or blank canvas space; holding Control temporarily switches to box selection.
+ [Changed] Double-clicking a multi-image node now consistently opens image preview; expansion/collapse is controlled only by the image-count button.
+ [Fixed] Text nodes and generation configuration now have a separate text-generation count, defaulting to one instead of reusing image count.
+ [Fixed] Prompt-panel rendering is paused during node resize to prevent crashes when resizing immediately after image import.
+ [Optimized] Cross-origin failures during image, video, or audio requests now clearly explain that the request needs to be routed through the user's own service.
+ [Optimized] Image toolbars now show icons only by default and remove image/text edit entries; clicking image, text, or video nodes opens the prompt panel below.
+ [Optimized] Expanded state for multi-image nodes is now explicitly user-controlled and no longer collapses when operating elsewhere on the canvas.
+ [Optimized] Expanded multi-image children support double-click preview without first becoming the primary image.

## v0.15.1 - 2026-08-07

+ [Changed] Changed the project license to MIT, allowing free use in open-source, closed-source, and commercial projects.

## v0.15.0 - 2026-08-07

+ [Added] Canvas-node prompts can be enlarged in a modal for editing with real-time synchronization.
+ [Added] Configuration now reports local storage, site quota, and object-store usage.
+ [Added] Multi-image canvas results support retrying or deleting failed items, creating copies, and downloading individual images.
+ [Added] The Agent input supports `/` for quick Skill selection and `@` for inserting canvas assets at the cursor, with hover previews before and after sending.
+ [Optimized] Added select and move modes with Control or Space temporarily inverting the active tool.
+ [Optimized] Multi-image results are combined into expandable single nodes with live status, primary-image switching, and four-column layout.
+ [Optimized] Locating nodes from the left element list now caps automatic zoom at 100%.
+ [Optimized] Agent user-message metadata is stored in a separate versioned file so attachments, Skills, canvas references, and local thumbnails survive refresh or restart; unknown storage formats are not overwritten.
+ [Fixed] Closing the input panel now preserves edit prompts for image and text nodes.
+ [Fixed] Clicking blank canvas space now closes node toolbars and input panels together.
+ [Fixed] Pressing Space to switch tools no longer accidentally activates the currently focused button.
+ [Fixed] Local image cleanup now preserves files referenced by workbench generation history.
+ [Fixed] Fixed zoom and state inconsistencies when switching primary images, retrying, or resizing multi-image nodes.
+ [Fixed] Standardized multi-image action-button colors and contrast across themes.

## v0.14.0 - 2026-08-05

+ [Added] The documentation site gained English-default and Simplified Chinese locales, with localized content, navigation, search, and LLM documentation endpoints.
+ [Added] Added an English/Chinese frontend internationalization framework with persistent switching for global navigation, home, configuration, Ant Design, and date components.
+ [Fixed] Unified Ant Design dropdown and selector popup/interaction colors across light and dark themes.
+ [Fixed] Agent top-bar labels hide responsively in English mode or narrow widths to avoid clipping.
+ [Added] Agent can view, create, edit, delete, enable/disable, and explicitly invoke local Codex Skills, with changes synchronized across tabs.
+ [Added] Agent can generate editable Skill drafts from the current conversation or canvas and save them after user confirmation.
+ [Changed] Agent connection state, content tabs, and new-conversation action now share a unified layout; narrow panels retain icons and counts while hiding text.
+ [Optimized] Agent input controls adapt between icon-only and icon-plus-text layouts according to panel width.
+ [Fixed] Skill-draft generation keeps the MCP active canvas isolated, supports stopping temporary generation, and prevents concurrent Skill modifications.
+ [Fixed] Creating or restoring Agent conversations now synchronizes versioned conversation state and MCP initialization, avoiding multi-page races, premature sends, and stale initialization cards.
+ [Optimized] Prompt Center cards are smaller, display four per row, and remove the border from the Add to My Assets button.
+ [Optimized] Reduced prompt-library modal size and card density in image/video workbenches.

## v0.13.0 - 2026-08-03

+ [Optimized] Agent preheats Codex and MCP in the background when entering a blank conversation or starting a new conversation.
+ [Optimized] Agent diagnostic logs now use a structured scrolling list with filters, expandable details, and collapsing of consecutive repeated events.
+ [Optimized] Agent logs now use a centered jump-to-bottom control, pause auto-follow while browsing upward, and allow quick return to the newest entry.
+ [Optimized] Consecutive commands in the same Agent turn are grouped into a collapsible command group and hide verbose command previews by default.
+ [Fixed] Agent actions and Enter-to-send are disabled while MCP initializes so the first message cannot clear service-loading state prematurely.
+ [Fixed] Fixed multiline Agent code blocks being joined into one line when line numbers were disabled.
+ [Fixed] Unified message attribution between Agent realtime events and thread history to avoid duplicated process entries after multi-window use or refresh.
+ [Fixed] Floating node toolbars pause high-frequency updates while nodes resize, preventing crashes.

## v0.12.1 - 2026-07-31

+ [Added] The canvas-side Agent can select Codex model and reasoning effort from the options available to the current account.
+ [Optimized] Canvas Agent upgraded to the latest Codex version at the time and checks for updates at startup.
+ [Optimized] Info-and-higher logs now use the shared logger, with improved forwarding-log timestamps.
+ [Optimized] High-speed Agent streaming no longer queues per-word animations or reserves offscreen space for the active message.
+ [Fixed] The user's first Agent message is now preserved and shown immediately instead of appearing after reasoning state.

## v0.12.0 - 2026-07-30

+ [Added] Canvas Agent supports three Codex permission levels and in-conversation operation approval.
+ [Added] Canvas Agent supports `--debug` logging with daily log files.
+ [Added] Agent includes collapsible task progress with real-time step status.
+ [Changed] Agent tool-confirmation mode moved into the input area and defaults to automatic confirmation.
+ [Changed] Opening a canvas now starts with a blank conversation by default; historical conversations are restored explicitly.
+ [Fixed] Agent uses canvas-node generation by default and switches to Codex built-in image generation only when explicitly requested.
+ [Fixed] Agent local paths now open in the file manager instead of being incorrectly prefixed with localhost.
+ [Fixed] Enabled Codex reasoning summaries and restored missing process history after conversation recovery.
+ [Fixed] Fixed an extra blank line appearing after opening Agent image preview.
+ [Fixed] Stopping a Canvas Agent task now interrupts only the turn instead of terminating the service process.
+ [Fixed] Fixed transient running indicators and replies that previously appeared only after switching tabs.
+ [Fixed] Agent stops waiting immediately on task failure and displays the localized failure reason in conversation and history.
+ [Fixed] Corrected Agent image-attachment offsets; restored-history thumbnails are preserved without exposing internal instructions.
+ [Fixed] Fixed canvas copy shortcuts intercepting text copy inside Agent conversations and node details.
+ [Optimized] New Conversation clears immediately and synchronizes in the background instead of waiting for Codex thread creation.
+ [Optimized] Read Canvas now groups content summaries by node type and connections.
+ [Optimized] Agent clears the input immediately after sending and shows the message immediately, preventing stale input or accidental draft clearing.
+ [Optimized] Dynamic tool cards now show tool name, status, and failure reason instead of a generic “Tool operation” label.
+ [Optimized] Agent panel title, feature tabs, and new-conversation action are combined into one top bar.
+ [Optimized] Agent Markdown code blocks and external-link confirmation modals use a more compact localized layout.
+ [Optimized] Reasoning summaries support Markdown rendering for improved lists and code readability.
+ [Optimized] Reasoning summaries and commands use borderless collapsible rows while preserving live content.
+ [Optimized] User images in Agent conversations use compact thumbnails with click-to-enlarge.
+ [Optimized] Canvas Agent's Codex CLI upgraded to 0.145.0.
+ [Optimized] Canvas Agent debug logs now use a plain-text single-line format.
+ [Optimized] Simplified Agent HTTP diagnostic logs by filtering polling, repeated streaming events, and raw responses.
+ [Optimized] Removed avatars from Agent conversations, made tool activity more compact, and added animated token-usage numbers.
+ [Optimized] Canvas Agent responses now stream incremental deltas to reduce repeated rendering in long conversations.
+ [Optimized] Agent added a process timeline with readable summaries and details for tool cards.
+ [Optimized] Long Agent waits now show stage, duration, and stop guidance instead of failing to read an empty conversation.
+ [Optimized] Agent history supports multi-select batch deletion and direct conversation entry by clicking a record.
+ [Optimized] Agent prioritizes the current canvas instead of unnecessarily querying project lists or navigating repeatedly.
+ [Optimized] Canvas Agent maintains workspace instructions independently instead of repeatedly concatenating prompts.
+ [Optimized] Canvas Agent source directories are organized by Agent, canvas, services, and tools.

## v0.11.0 - 2026-07-28

+ [Added] Canvas text generation now has reasoning-effort settings available to both default calls and custom invocation scripts.
+ [Added] Image and video workbench reference areas support direct drag-and-drop file upload.
+ [Added] Configuration and user preferences support import/export through configuration files.
+ [Added] Added the Volcengine Ark protocol as a model channel.
+ [Optimized] The left canvas element list now includes image preview enlargement.
+ [Optimized] Image masking, slicing, and cropping support common shortcuts and fix high-resolution preview flicker.
+ [Optimized] Prompt detail modals now use a vertical layout with constrained display size.
+ [Fixed] Assembled-prompt overlays cap body height and scroll long prompts inside the content region.
+ [Fixed] Fixed mouse-wheel scrolling being unavailable for long prompt input in canvas nodes.
+ [Fixed] Fixed duplicate assembled prompts during retry and incorrect model selection after changing generation type.
+ [Fixed] Fixed prompts not reappearing after reselecting a node after generation completes.

## v0.10.0 - 2026-07-25

+ [Added] Added BananaPromptQuicker as a prompt source and support for custom standard JSON sources.
+ [Added] Agent added unified status queries for canvas, image-workbench, and video-workbench task progress.
+ [Changed] Built-in prompt sources now read a unified ImagePrompts JSON dataset instead of being parsed separately in the canvas.
+ [Changed] Prompt-source settings retain card-based interaction and show source count, synchronization status, and last successful update time.
+ [Optimized] Prompt sources use independent caches and updates, retaining the last successful content when an update fails.
+ [Optimized] Agent conversations distinguish user and AI messages and improve conversation switching and return-to-latest behavior.
+ [Optimized] Canvas prompt input remains after generation completes, with improved prompt-library and asset-panel performance.
+ [Optimized] Prompt Center now centers its title, debounces search input, and uses a two-column filter/content layout.
+ [Fixed] Local Agent improved multi-tab request isolation, result attribution, focus fallback, and Codex conversation-state synchronization.
+ [Fixed] Images uploaded to Local Agent can correctly create canvas image nodes and connect them to generation flows.
+ [Fixed] Canvas prompt-library search works across sources and preserves prompt titles when inserting nodes.

## v0.9.0 - 2026-07-17

+ [Added] The left Assets tab supports uploading image/video assets and removing asset cards on hover.
+ [Added] The left canvas panel can be resized by dragging and expanded/collapsed with animation; the top menu includes a panel toggle.
+ [Added] Added Export Current Canvas to the top menu, producing an archive containing all resources.
+ [Added] The left canvas element list supports multi-selection and bulk export of selected elements to an archive.
+ [Added] Optional site analytics with Google Analytics 4 and Baidu Analytics.
+ [Changed] Canvas node names are hidden by default and appear only on selection, hover, or edit for a cleaner canvas.
+ [Optimized] The Canvas/Assets switch uses an animated underline and removes gray backgrounds behind non-image element icons.
+ [Optimized] Image references inserted with `@` in node prompt panels now display real thumbnails directly inside the input.
+ [Optimized] Removed top-right “Image N/Text N” resource badges from canvas nodes; references are selected directly with `@` in the conversation panel.
+ [Fixed] Fixed crashes caused by high-frequency edits such as border resizing after connecting the local Codex Agent.

## v0.8.2 - 2026-07-16

+ [Added] Image settings added a Transparent Background switch for generating images without a background.
+ [Optimized] Removed gray fill and border from canvas node input areas and refined their styling.
+ [Fixed] Added the text cursor on hover to canvas node prompt inputs.

## v0.8.1 - 2026-07-16

+ [Added] Extended the plugin SDK with AI-generation and panel-control capabilities.
+ [Optimized] 3D Panorama 1.1.0 added upload and AI generation and upgraded its viewer.
+ [Optimized] HTML Node 1.2.0 migrated to the unified interaction toggle.
+ [Optimized] Sticky Note 1.1.0 became directly draggable and color-customizable and removed resource badges/derived-node behavior.
+ [Optimized] SVG Node 1.1.0 now blends into the canvas with a transparent background, supports dragging, and removes default content.
+ [Optimized] Canvas node rendering performance improved by memoizing node callbacks and avoiding full rerenders during interaction.
+ [Fixed] Fixed Markdown Node rerendering on clicks or viewport movement, which caused embedded images to be requested repeatedly.
+ [Fixed] Fixed plugin version labels not updating and added a green update indicator in the plugin panel.

## v0.8.0 - 2026-07-15

+ [Added] Added the canvas node plugin system with dynamic install, enable, update, and uninstall by URL.
+ [Added] Added a TypeScript plugin development SDK for canvas node plugins.
+ [Added] Added example Markdown, SVG, HTML, 3D Panorama, and Sticky Note plugins.
+ [Added] Added the official plugin registry so the Node Plugins panel can load an official plugin list and install entries with one click.
+ [Added] Added a Node Plugins entry to the top-right canvas toolbar.
+ [Added] Added custom image/video API invocation scripts for compatibility with different gateway services.

## v0.7.1 - 2026-07-15

+ [Fixed] Fixed a blank-page startup error.

## v0.7.0 - 2026-07-14

+ [Added] Agent conversation messages now use streamdown for streaming rendering and improved Markdown presentation.
+ [Added] Agent added site-level tools for canvas, workbenches, prompt library, and assets.
+ [Added] Agent panel became a site-wide persistent right sidebar that shifts the top bar and page content when toggled.
+ [Added] Agent added `site_navigate` for page navigation.
+ [Added] Running Agent conversations can stop the current Codex turn with one action.
+ [Added] Canvas nodes now maintain a unified name field shown above the node by default and editable by double-click.
+ [Added] Added group nodes with drag-in/drag-out grouping, drop highlighting, and child movement when the group moves.
+ [Added] Double-clicking blank canvas space opens the node-selection menu and creates a node at the clicked position.
+ [Changed] Codex conversation state is now a site-level continuous thread shared across pages and canvases.
+ [Changed] Removed frontend-only OpenAI Responses calls and standardized on MCP plus the local Codex path.
+ [Changed] The top node toolbar now appears after selecting a node instead of on hover, avoiding frequent popup behavior.
+ [Optimized] Local Agent connection docs now clarify that only plugin/manual MCP installation adds Codex tool context and associated token usage.
+ [Optimized] Improved Local Agent connection docs to distinguish Codex plugin startup from directly running the Agent.
+ [Fixed] Fixed false aspect-ratio validation failures when generating images in Gemini format.

## v0.6.0 - 2026-07-09

+ [Added] Added Codex App plugin support.
+ [Added] Added standalone Configuration and User Preferences pages plus a Codex connection tab.
+ [Added] Added a GitHub Pages static frontend publishing workflow.
+ [Added] Image slicing supports directly dragging equal-division guides and adding, deleting, or resetting horizontal/vertical cut lines.
+ [Changed] Docker runtime image now uses nginx static hosting.
+ [Changed] Removed website Agent mode and focused on connecting a Codex Agent to operate the canvas.
+ [Fixed] Fixed successful image-workbench retry results disappearing after refresh.
+ [Fixed] Fixed Gemini image generation not receiving configured size/aspect ratio.
+ [Fixed] Fixed frontend TypeScript build errors.
+ [Fixed] Fixed generation-config nodes showing image models after switching to text/video/audio modes.
+ [Fixed] Added compatibility for gateway video tasks that return a direct video URL without a `/content` endpoint and improved failure messages.

## v0.5.0 - 2026-07-05

+ [Added] Added Gemini-format channel compatibility.
+ [Changed] Migrated the frontend from Next.js to Vite and changed the project to a static frontend build.
+ [Changed] Removed the EvoLinkAI prompt source after its endpoint began returning 404.

## v0.4.0 - 2026-06-16

+ [Added] Added a web Agent Loop mode.
+ [Added] Added one-click Vercel deployment support.
+ [Changed] Removed the backend and repositioned the project as a personal canvas tool.

## v0.3.0 - 2026-06-15

+ [Added] Added canvas-agent support for operating the canvas through Codex.

## v0.2.5 - 2026-06-08

+ [Added] Added image slicing.
+ [Added] Added WebDAV data synchronization.
+ [Fixed] Fixed canvas text-node errors.

## v0.2.4 - 2026-06-04

+ [Added] Added reverse prompt extraction from images.

## v0.2.3 - 2026-06-04

+ [Added] Added local image modification with masking.
+ [Optimized] Improved `@` image references in configuration nodes.

## v0.2.2 - 2026-06-04

+ [Added] Added image enlargement tools.
+ [Optimized] Improved image toolbars and added customization.
+ [Fixed] Fixed port conflicts and uninitialized PostgreSQL/MySQL issues.

## v0.2.1 - 2026-06-03

+ [Added] Added the documentation site.
+ [Optimized] Improved canvas connection interactions.
+ [Optimized] Improved user preferences for model selection.

## v0.2.0 - 2026-06-01

+ [Added] Added integration through Volcengine Ark AgentPlan.
+ [Added] Video generation supports audio, watermarking, and image/video/audio reference inputs.
+ [Added] Added audio nodes to the canvas.
+ [Optimized] Image/video assets can be inserted into prompts with numbered “Image N” references.

## v0.1.1 - 2026-05-30

+ [Added] Added New API redirect/import support that automatically fills Base URL and API Key configuration.

## v0.1.0 - 2026-05-26

+ [Optimized] Improved My Canvas and My Assets export.
+ [Fixed] Fixed canvas undo and configuration-node issues.

## v0.0.9 - 2026-05-26

+ [Added] Added the video creation workbench.
+ [Fixed] Fixed image-node `size` parameter forwarding.

## v0.0.8 - 2026-05-24

+ [Added] Added user accounts and compute credits with password registration/login and Linux.do OAuth.
+ [Added] Admin public configuration supports model compute-credit pricing and billing queries.
+ [Added] The canvas top-right area shows the user's compute-credit balance, and generation buttons show estimated cost.
+ [Added] Added video-generation nodes.

## v0.0.7 - 2026-05-23

+ [Added] Admin prompt management supports multi-select batch deletion.
+ [Added] Added configurable GitHub prompt-source fetching.
+ [Added] Added the awesome-gpt-image2-prompts prompt source.
+ [Optimized] Improved model dropdown styling and image-generation edit settings.

## v0.0.6 - 2026-05-22

+ [Added] Admin can configure model channels, and the frontend can currently use backend channel capabilities without authentication.
+ [Optimized] Consolidated backend error messages, AI proxy behavior, image-node generation/retry handling, and missing-reference-image handling.
+ [Optimized] Changed backend model proxy paths to an OpenAI-style layout.

## v0.0.5 - 2026-05-20

+ [Added] The top-right version number opens a version-update modal showing current version, latest version, and a timeline changelog.
+ [Added] Settings support a system prompt automatically included with AI image generation, image editing, and text requests.

## v0.0.4 - 2026-05-20

+ [Changed] Docker entrypoint changed to Next.js serving pages externally while `/api/*` is proxied to the internal Go service.
+ [Fixed] Fixed text copy sometimes failing when the site is accessed through a LAN IP address.

## v0.0.3 - 2026-05-19

+ [Fixed] Updated the nanoid dependency and ID generation to avoid failures on other IPs where the crypto module was unavailable.

## v0.0.2 - 2026-05-19

+ [Added] Added the image-generation workbench with text-to-image, image-to-image, history, and mobile support.
+ [Fixed] Canvas generation-size controls now support more common aspect ratios and direct custom-ratio input.
+ [Fixed] Restored dragging for generation-config nodes so panel controls no longer block dragging the whole node.
+ [Docs] Added Render deployment documentation.

## v0.0.1 - 2026-05-19

+ [Added] First open-source release with infinite-canvas capabilities: multiple canvases, node drag/resize, connections, minimap, undo/redo, import, and export.
+ [Added] AI creation capabilities with OpenAI-compatible text-to-image, image-to-image, reference-image editing, and text Q&A.
+ [Added] Canvas assistant capabilities for conversations and image generation around selected/upstream nodes, with results inserted back into the canvas.
+ [Added] Prompt-library capability that collects examples from multiple open-source GitHub projects and organizes hundreds of image prompts.
