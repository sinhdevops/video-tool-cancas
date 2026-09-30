<p align="center">
  <img src="web/public/logo.svg" width="96" alt="Infinite Canvas logo">
</p>

<h1 align="center">Infinite Canvas · emsinhkay local</h1>

<p align="center">MIT · Vite 7 · React 19</p>

A local edition of **Infinite Canvas**, maintained by **emsinhkay**. This guide covers the Windows setup for story automation with a Codex account for story analysis and Google Flow for image generation. The Flowboard bridge runs with a Windows Python virtual environment; WSL is not required.

## Requirements

- Windows 10 or Windows 11.
- Node.js **20.19+** or **22.12+** and npm.
- Python **3.10+** with the Windows `py` launcher (Python 3.11 or newer is recommended).
- Google Chrome, a Google account with access to Flow, and a Flow project.
- A Codex account and local Codex CLI OAuth session if Codex will analyze stories. Canvas Agent bundles its app-server; a globally installed CLI is only needed to establish OAuth when the machine has no Codex login yet.

Virtualization, WSL, and Ubuntu are not needed for this project workflow.

## 1. Check Python and Node.js

Open PowerShell at the repository root and check the installed tools:

~~~powershell
py --version
node --version
npm --version
~~~

Python must be 3.10 or newer. If `py` is not recognized but `python` works, the Flowboard scripts also support the `python` command.

## 2. Configure and start Google Flow's local bridge

Create a project in [Google Flow](https://flow.google.com/) and copy its project ID from the URL. The URL has this form: `https://flow.google.com/project/<project-id>`.

Run the Flowboard setup script from the repository root:

~~~powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\flowboard\agent\setup-windows.ps1
~~~

The script creates `flowboard/agent/.venv` with Windows Python, installs the bridge dependencies, and copies `flowboard/.env.example` to `flowboard/.env` if no private config exists. If it detects the old Linux virtual environment created by WSL, it asks before removing only that `.venv` directory and recreating it for Windows.

Open the project configuration:

~~~powershell
notepad .\flowboard\.env
~~~

Set `FLOWBOARD_FLOW_PROJECT_ID` to the project ID from Google Flow. Keep `.env` private; Git ignores it. `FLOWBOARD_PAYGATE_TIER` selects the Flow video checkpoint; story image generation does not use that setting.

Start the bridge in a dedicated PowerShell terminal:

~~~powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\flowboard\agent\start-windows.ps1
~~~

The process-scoped execution policy change applies only to that PowerShell window.

Keep this terminal open. The HTTP bridge listens on `127.0.0.1:8434`; its Chrome extension socket listens on `127.0.0.1:8355`.

In Chrome, open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and choose this repository's `flowboard/extension` folder. Open Google Flow in the same Chrome profile, sign in, and leave a Flow tab open. After pulling extension changes, click its **Reload** button and refresh the Flow tab.

## 3. Install and start the Windows applications

Open a new PowerShell terminal at the repository root and install the web and Canvas Agent dependencies:

~~~powershell
npm --prefix web install
npm --prefix canvas-agent install
~~~

Run Canvas Agent in its own terminal:

~~~powershell
npm --prefix canvas-agent run dev
~~~

Wait for it to print a Local URL, normally `http://127.0.0.1:17371`, and a Connect token. Keep this terminal open. The Agent runs Codex app-server for Codex features; a message saying a separate local Codex installation was not found is informational when the bundled Codex version is available.

Run the web app in another PowerShell terminal:

~~~powershell
npm --prefix web run dev
~~~

Open the exact URL printed by Vite, normally `http://127.0.0.1:3333/`. If port 3333 is already occupied, Vite prints another port; use that URL. Keep using the same hostname: `localhost` and `127.0.0.1` have separate browser settings and canvas data.

## 4. Connect Codex and Google Flow in Settings

1. If this computer has not completed Codex CLI OAuth and PowerShell says `codex` is not recognized, install the CLI and sign in once:

   ~~~powershell
   npm install -g @openai/codex@latest
   codex login
   codex login status
   ~~~

   This global install creates the local OAuth session. Canvas Agent still runs the Codex app-server bundled with the project. Restart Canvas Agent after signing in.
2. Open **Settings → Preferences → Prompt improvement**. Choose **Codex account via Canvas Agent** for the Codex route. Open **Canvas Agent setup** if needed, connect it, and wait for the green **Canvas Agent · Connected** badge. Codex uses the account session available to the Agent on this computer; it does not use a provider API URL or key.
3. In the Google Flow connection section, set **Local Flowboard Agent** to `http://127.0.0.1:8434`.
4. Paste the same Flow project ID into **Google Flow project ID**, click **Save project ID**, then click **Check Flowboard connection**.
5. Confirm the three badges report **Flowboard Agent · Connected**, **Chrome extension · Connected**, and **Google Flow project · Configured**. A disconnected badge means the corresponding local process, extension/tab, or project needs attention.
6. Open **Settings → Providers** only if you also want a direct GPT/API provider. Add the endpoint and key, fetch its model list, assign Text/Image capabilities, save, and click **Test connection**. Only successfully checked providers appear in model selectors.

Codex and Google Flow are separate integrations: Codex can analyze the story, while Google Flow can generate the images. You can choose another connected text model or image provider in the story dialog. Provider API settings are not needed for the Codex + Flow route.

## 5. Generate a story as linked canvas nodes

1. In the app, open **Canvas → Create from story**.
2. Paste a short complete story. For example:

   > Minh has short black hair and a blue jacket. Lan has shoulder-length brown hair and a yellow dress. In the morning, Minh stands outside a café holding a book. Lan arrives and greets him. They talk by the café door. Later, Lan reads the book alone by the window.

3. Choose **Codex account (Canvas Agent)** as the story analysis model and **Nano Banana Pro (Google Flow)** as the image model.
4. Click **Create the full workflow**. The app analyzes the story, creates character reference tasks, builds scenes linked to the characters in them, and generates the images sequentially. Keep the Flowboard bridge, Canvas Agent, Chrome Flow tab, and web app running while generation is in progress.
5. Successful tasks are reused. **Continue pending tasks** runs pending work and rechecks scenes waiting for character references. For a failed or interrupted task, click **Retry** on that task (or on its failed story image node) to send it again. An explicit retry may use Flow credits if Google received the previous request before its response was lost.

## Troubleshooting

- **`NO_INJECTION_RESULT` / retry did nothing:** the extension did not return a result from the Flow page. Refresh the signed-in Flow tab, reload the Flowboard extension at `chrome://extensions`, open **Settings → Preferences → Check Flowboard connection**, then click **Retry** on the failed workflow task. Continue handles pending or reference-blocked tasks; it does not repeat failed requests.
- **Flowboard shows offline or extension disconnected:** keep the Flowboard Agent PowerShell process running, confirm Chrome has the unpacked extension enabled, and keep a signed-in `flow.google.com` tab open in that profile.
- **Codex is unavailable:** confirm `codex login status` succeeds for the Windows user running Canvas Agent, then restart Canvas Agent and reconnect it in the app. The global CLI is needed to establish OAuth if no local Codex login exists; Canvas Agent itself uses the bundled app-server.
- **A provider model is missing:** go to **Settings → Providers**, recheck the connection, then confirm the model has the required Text/Image capability.
- **A request fails after pulling an update:** run `npm --prefix web install` and `npm --prefix canvas-agent install` if package files changed, reload the unpacked Flowboard extension, and refresh the Flow tab.

## Start again after setup

Keep these four processes open:

- PowerShell: `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` followed by `.\flowboard\agent\start-windows.ps1` (Flowboard Agent, ports 8434 and 8355).
- PowerShell: `npm --prefix canvas-agent run dev` (Canvas Agent, port 17371).
- PowerShell: `npm --prefix web run dev` (Vite, normally port 3333).
- Chrome: the Flowboard extension enabled and a signed-in Google Flow tab open.

The optional local image pipeline is documented in [model-ai/README.md](model-ai/README.md). The local proxy is documented in [canvas-proxy/README.md](canvas-proxy/README.md).

## Data and local files

Canvas projects, provider settings, assets, and generation history are stored in the browser. Use the same app URL on each launch to see the same browser data. Provider API keys are stored in browser settings and direct API requests are sent from the browser. Google session credentials are not stored by this app. Flowboard's `.env`, virtual environment, database, and downloaded media are local machine data and are excluded from Git.

## Project layout

- `web/`: React/Vite frontend and Infinite Canvas.
- `canvas-agent/`: local Codex app-server and MCP bridge.
- `flowboard/agent/flowboard/`: Flowboard HTTP/WebSocket bridge runtime used by Google Flow integration.
- `flowboard/agent/setup-windows.ps1` and `start-windows.ps1`: create the Windows Python venv and run the Flowboard bridge.
- `flowboard/extension/`: Chrome extension source used to relay requests from the signed-in Google Flow tab.
- `flowboard/agent/scripts/`: optional Flowboard maintenance workers; the runtime references the Muse worker.
- `canvas-proxy/`: local CORS proxy for configured providers.
- `model-ai/`: optional local image pipeline.
- `docs/`: project documentation.

The unused Flowboard upstream test suite, packaging lockfiles, generated extension metadata, and duplicate Flowboard READMEs are not part of this app's runtime. The root `flowboard/.env.example` remains tracked as a safe configuration template.

## License

This project uses the MIT License. Keep the copyright notice in `LICENSE` when redistributing. The Flowboard bridge is adapted from the MIT-licensed [Flowboard project](https://github.com/crisng95/flowboard); retain that upstream attribution when redistributing its files.
