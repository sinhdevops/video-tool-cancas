# Infinite Canvas Plugin

Lets Codex or ZCode open and operate Infinite Canvas.

## Installation

### Codex

macOS / Linux:

```bash
git clone https://github.com/emsinhkay/infinite-canvas.git
cd infinite-canvas
codex plugin marketplace add "$(pwd)"
codex plugin add infinite-canvas@infinite-canvas-local
```

Windows PowerShell:

```powershell
git clone https://github.com/emsinhkay/infinite-canvas.git
cd infinite-canvas
codex plugin marketplace add "$PWD"
codex plugin add infinite-canvas@infinite-canvas-local
```

In Windows CMD, replace `$PWD` with `%cd%`.

### ZCode

- Open **Settings → Plugin Management → Discover** and use the **+** button to add a marketplace.
- Select either the repository root or the `plugins/infinite-canvas` directory.
- You can also load the plugin directory directly as a local plugin in ZCode.

After installation, create a new task and enter:

```text
Open and connect to Infinite Canvas.
```
