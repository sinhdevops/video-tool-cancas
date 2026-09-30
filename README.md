<p align="center">
  <img src="web/public/logo.svg" width="96" alt="Infinite Canvas logo">
</p>

<h1 align="center">Infinite Canvas · emsinhkay local</h1>

<p align="center">MIT · Vite 7 · React 19</p>

A local edition of **Infinite Canvas**, maintained by **emsinhkay**. This guide covers the complete Windows setup for story automation with a Codex account for story analysis and Google Flow for image generation.

## Requirements

- Windows 10 version 2004 or later, or Windows 11, with CPU virtualization enabled in BIOS/UEFI.
- WSL 2 with Ubuntu. WSL is used only for the Flowboard bridge.
- Node.js **20.19+** or **22.12+** and npm on Windows.
- Python **3.10+** inside Ubuntu (Python 3.11 or newer is recommended).
- Google Chrome, a Google account with access to Flow, and a Flow project.
- A Codex account and local Codex CLI OAuth session if Codex will analyze stories. Canvas Agent bundles its app-server; a globally installed CLI is only needed to establish OAuth when the machine has no Codex login yet.

## 1. Install and verify WSL 2

Open **PowerShell as Administrator** and install the WSL platform:

~~~powershell
wsl --install --no-distribution
~~~

Restart Windows when prompted. Then install Ubuntu:

~~~powershell
wsl --install -d Ubuntu
~~~

Launch Ubuntu from the Start menu and create its Linux username and password. In PowerShell, update WSL and confirm Ubuntu is version 2:

~~~powershell
wsl --update
wsl --set-default-version 2
wsl --list --verbose
~~~

The Ubuntu row must show <code>VERSION 2</code>. If it shows <code>1</code>, run <code>wsl --set-version Ubuntu 2</code> and check again. Microsoft documents the current installation and commands in [Install WSL](https://learn.microsoft.com/en-us/windows/wsl/install) and [Basic commands for WSL](https://learn.microsoft.com/en-us/windows/wsl/basic-commands).

If WSL still reports that the hypervisor is not installed after enabling **Virtual Machine Platform**, **Windows Subsystem for Linux**, and BIOS virtualization, run this in elevated PowerShell and restart:

~~~powershell
bcdedit /set hypervisorlaunchtype Auto
~~~

See Microsoft's [WSL troubleshooting guide](https://learn.microsoft.com/en-us/windows/wsl/troubleshooting) for other virtualization errors.

## 2. Configure Google Flow for the local bridge

Create a project in [Google Flow](https://flow.google.com/) and copy its project ID from the URL. The URL has this form: <code>https://flow.google.com/project/&lt;project-id&gt;</code>.

Open PowerShell at the repository root and enter the Flowboard Agent directory in WSL:

~~~powershell
$flowboardAgentDir = Join-Path $PWD.Path "flowboard\agent"
wsl --cd "$flowboardAgentDir"
~~~

If WSL opens in a different folder, start Ubuntu and <code>cd</code> to the Linux-mounted <code>flowboard/agent</code> directory under this repository. Install Python tooling and the bridge dependencies:

~~~bash
sudo apt update
sudo apt install -y python3 python3-venv python3-pip
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
~~~

The project configuration is in <code>flowboard/.env</code>, one directory above <code>agent</code>. If it does not exist, copy the example and edit it:

~~~bash
cd ..
if [ ! -f .env ]; then cp .env.example .env; fi
nano .env
~~~

Set <code>FLOWBOARD_FLOW_PROJECT_ID</code> to the project ID copied from Google Flow. Keep the <code>.env</code> file private; Git ignores it. <code>FLOWBOARD_PAYGATE_TIER</code> selects the Flow video checkpoint; story image generation does not use that setting. Save the file, return to the agent directory, and start the bridge:

~~~bash
cd agent
source .venv/bin/activate
python -m uvicorn flowboard.main:app --host 127.0.0.1 --port 8434
~~~

Leave this Ubuntu terminal open. The HTTP bridge listens on <code>127.0.0.1:8434</code>; its extension socket uses <code>127.0.0.1:8355</code>. WSL 2 forwards localhost services to Windows applications; see Microsoft's [Accessing network applications with WSL](https://learn.microsoft.com/en-us/windows/wsl/networking).

In Chrome, open <code>chrome://extensions</code>, enable **Developer mode**, click **Load unpacked**, and choose this repository's <code>flowboard/extension</code> folder. Open Google Flow in the same Chrome profile, sign in, and leave a Flow tab open. After pulling extension changes, click its **Reload** button and refresh the Flow tab.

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

Wait for it to print a Local URL, normally <code>http://127.0.0.1:17371</code>, and a Connect token. Keep this terminal open. The Agent runs Codex app-server for Codex features; a message saying that a separate local Codex installation was not found is informational when the bundled Codex version is available.

Run the web app in another PowerShell terminal:

~~~powershell
npm --prefix web run dev
~~~

Open the exact URL printed by Vite, normally <code>http://127.0.0.1:3333/</code>. If port 3333 is already occupied, Vite prints another port; use that URL. Keep using the same hostname: <code>localhost</code> and <code>127.0.0.1</code> have separate browser settings and canvas data.

## 4. Connect Codex and Google Flow in Settings

1. If this computer has not completed Codex CLI OAuth and PowerShell says <code>codex</code> is not recognized, install the CLI and sign in once:

   ~~~powershell
   npm install -g @openai/codex@latest
   codex login
   codex login status
   ~~~

   This global install is for creating the local OAuth session. Canvas Agent still runs the Codex app-server bundled with the project. Restart Canvas Agent after signing in.
2. Open **Settings → Preferences → Prompt improvement**. Choose **Codex account via Canvas Agent** for the Codex route. Open **Canvas Agent setup** if needed, connect it, and wait for the green **Canvas Agent · Connected** badge. Codex uses the account session available to the Agent on this computer; it does not use a provider API URL or key.
3. In the Google Flow connection section, set **Local Flowboard Agent** to <code>http://127.0.0.1:8434</code>.
4. Paste the same Flow project ID into **Google Flow project ID**, click **Save project ID**, then click **Check Flowboard connection**.
5. Confirm the three badges report **Flowboard Agent · Connected**, **Chrome extension · Connected**, and **Google Flow project · Configured**. A disconnected badge means the corresponding local process, extension/tab, or project needs attention.
6. Open **Settings → Providers** only if you also want a direct GPT/API provider. Add the endpoint and key, fetch its model list, assign Text/Image capabilities, save, and click **Test connection**. Only successfully checked providers appear in model selectors. Their successful verification is retained until the endpoint, key, or protocol changes.

Codex and Google Flow are separate integrations: Codex can analyze the story, while Google Flow can generate the images. You can choose another connected text model or image provider in the story dialog. Provider API settings are not needed for the Codex + Flow route.

## 5. Generate a story as linked canvas nodes

1. In the app, open **Canvas → Create from story**.
2. Paste a short complete story. For example:

   > Minh has short black hair and a blue jacket. Lan has shoulder-length brown hair and a yellow dress. In the morning, Minh stands outside a café holding a book. Lan arrives and greets him. They talk by the café door. Later, Lan reads the book alone by the window.

3. Choose **Codex account (Canvas Agent)** as the story analysis model and **Nano Banana Pro (Google Flow)** as the image model.
4. Click **Create the full workflow**. The app analyzes the story, creates character reference tasks, builds scenes linked to the characters in them, and generates the images sequentially. Keep the Flowboard bridge, Canvas Agent, Chrome Flow tab, and web app running while generation is in progress.
5. Successful tasks are reused. **Continue pending tasks** runs pending work and rechecks scenes waiting for character references. For a failed or interrupted task, click **Retry** on that task (or on its failed story image node) to send it again. An explicit retry may use Flow credits if Google received the previous request before its response was lost.

## Troubleshooting

- **<code>NO_INJECTION_RESULT</code> / retry did nothing:** this meant the extension did not return a result from the Flow page. Refresh the signed-in Flow tab, reload the Flowboard extension at <code>chrome://extensions</code>, open **Settings → Preferences → Check Flowboard connection**, then click **Retry** on the failed workflow task. Continue handles pending or reference-blocked tasks; it does not repeat failed requests.
- **Flowboard shows offline or extension disconnected:** keep the WSL uvicorn process running, confirm Chrome has the unpacked extension enabled, and keep a signed-in <code>flow.google.com</code> tab open in that profile.
- **Codex is unavailable:** confirm <code>codex login status</code> succeeds for the Windows user running Canvas Agent, then restart Canvas Agent and reconnect it in the app. The global CLI is needed to establish OAuth if no local Codex login exists; Canvas Agent itself uses the bundled app-server.
- **A provider model is missing:** go to **Settings → Providers**, recheck the connection, then confirm the model has the required Text/Image capability.
- **A request fails after pulling an update:** run <code>npm --prefix web install</code> and <code>npm --prefix canvas-agent install</code> if package files changed, reload the unpacked Flowboard extension, and refresh the Flow tab.

## Start again after setup

Keep three processes open:

- Ubuntu / WSL: Flowboard Agent (<code>uvicorn</code>, port 8434; extension socket port 8355).
- PowerShell: <code>npm --prefix canvas-agent run dev</code> (Canvas Agent, port 17371).
- PowerShell: <code>npm --prefix web run dev</code> (Vite, normally port 3333).

The optional local image pipeline is documented in [model-ai/README.md](model-ai/README.md). The local proxy is documented in [canvas-proxy/README.md](canvas-proxy/README.md).

## Data and local files

Canvas projects, provider settings, assets, and generation history are stored in the browser. Use the same app URL on each launch to see the same browser data. Provider API keys are stored in browser settings and direct API requests are sent from the browser. Google session credentials are not stored by this app. Flowboard's <code>.env</code>, virtual environment, database, and downloaded media are local machine data and are excluded from Git.

## Project layout

- <code>web/</code>: React/Vite frontend and Infinite Canvas.
- <code>canvas-agent/</code>: local Codex app-server and MCP bridge.
- <code>flowboard/agent/flowboard/</code>: Flowboard HTTP/WebSocket bridge runtime used by Google Flow integration.
- <code>flowboard/extension/</code>: Chrome extension source used to relay requests from the signed-in Google Flow tab.
- <code>flowboard/agent/scripts/</code>: optional Flowboard maintenance workers; the runtime references the Muse worker.
- <code>canvas-proxy/</code>: local CORS proxy for configured providers.
- <code>model-ai/</code>: optional local image pipeline.
- <code>docs/</code>: project documentation.

The unused Flowboard upstream test suite, packaging lockfiles, generated extension metadata, and duplicate Flowboard READMEs are not part of this app's runtime. The root <code>flowboard/.env.example</code> remains tracked as a safe configuration template.

## License

This project uses the MIT License. Keep the copyright notice in <code>LICENSE</code> when redistributing. The Flowboard bridge is adapted from the MIT-licensed [Flowboard project](https://github.com/crisng95/flowboard); retain that upstream attribution when redistributing its files.
