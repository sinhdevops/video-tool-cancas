# Local image pipeline

This folder connects Infinite Canvas to a dedicated local ComfyUI instance. It does not replace the Codex chat agent or the existing GPT/API provider.

## Hardware and defaults

- Initial target: RTX 4050 Laptop with 6 GB VRAM and 16 GB RAM. Offloading is required when the workflow does not fit entirely in VRAM; 8 GB or more provides more headroom. This is a starting configuration, not a measured memory guarantee.
- Default checkpoint: SDXL-Lightning 4-step, 768x768, Euler / sgm_uniform / CFG 1. The optional 8-step checkpoint uses its own required step count.
- One GPU generation at a time, with batch size one. Selecting multiple models repeats the same prompt for each model; it does not merge their weights.
- No automatic retry, resize, fallback to GPT, or model download during generation.
- Checkpoints require several GB each, plus disk space for Python, PyTorch and ComfyUI. `download.ps1` prints the exact published checkpoint size and checks available space before downloading.
- Model licenses: see the `license` link for each entry in `catalog.json` before downloading.

## Install

Requires Git, Python 3.11 (including the Windows `py` launcher), and an NVIDIA driver compatible with the selected PyTorch CUDA wheel. Run from the repository root. These scripts install into `model-ai/.venv`; they do not modify global Python packages.

```powershell
.\model-ai\setup.ps1
.\model-ai\install-comfy.ps1 -TorchIndexUrl https://download.pytorch.org/whl/cu128
.\model-ai\download.ps1
```

Choose the CUDA wheel index using the [official PyTorch instructions](https://pytorch.org/get-started/locally/). The example uses CUDA 12.8 wheels. Installing a CUDA wheel does not update your NVIDIA driver. The ComfyUI installer checks out the latest stable release on first installation and leaves an existing checkout unchanged.

`setup.ps1` installs the small API/download dependencies; `install-comfy.ps1` installs the GPU engine and its dependencies. Installation and downloads need internet; generating with these checkpoints does not require a cloud API.

Optional second model:

```powershell
.\model-ai\download.ps1 -Model sdxl-lightning-8step
```

The downloader resolves an immutable Hugging Face revision, uses the official download library, verifies the published SHA-256, and writes a readiness manifest only after verification. Do not run two downloads for the same model simultaneously. Re-run the download command to verify a changed file. A hash mismatch leaves the checkpoint unavailable; inspect the file before retrying.

## Run

Terminal 1, repository root:

```powershell
.\model-ai\start-comfy.ps1 -ComfyDirectory .\model-ai\ComfyUI -PythonExe .\model-ai\.venv\Scripts\python.exe
```

Terminal 2, repository root:

```powershell
.\model-ai\start.ps1
```

Terminal 3:

```powershell
cd web
npm run dev
```

You can reuse a separately installed ComfyUI by passing its directory and Python executable to `start-comfy.ps1`. The script adds this project's checkpoint directory through a separate model-path configuration and does not rewrite the existing ComfyUI configuration. Do not run two instances on port 8188. The dedicated instance binds to loopback and disables paid API nodes.

## Connect in the web app

1. Open **Settings → Local models**.
2. Enter `http://127.0.0.1:8189` and the connection token printed by `start.ps1`.
3. Check the connection. The panel distinguishes the API being online from ComfyUI being online and shows installed/verified checkpoints and reported free VRAM.
4. Select installed checkpoints and press **Add local models**.
5. Next to the image prompt, choose **Local**, then one or more models. **GPT / API** keeps the existing provider flow.
6. Start with one image per model at 768x768. The local size is separate from GPT quality/size and can be changed in image settings or the Local models tab. Width and height must be divisible by 8.

The image workbench and the main canvas image generation flow retain the model for each result, including per-image retries. Local models must be selected explicitly; adding a model does not replace the GPT provider or default model. Display-only plugin nodes still use their existing single-result generation behavior.

## API and storage

```text
Browser → http://127.0.0.1:8189/v1/images/generations
        → ComfyUI :8188 /prompt + WebSocket events
        → /history/{prompt_id} → /view
        → base64 image → existing browser image storage
```

- `GET /v1/models`: catalog availability, ComfyUI connectivity and device memory.
- `POST /v1/images/generations`: OpenAI-shaped text-to-image requests.
- `POST /v1/images/edits`: explicit unsupported response in this first version.
- Requests require the generated bearer token. Browser origins and the HTTP host must be loopback. Do not expose these services publicly.
- `runtime.json` stores the local token and is ignored by Git. The web app stores the token with its other provider credentials; exported app configuration contains those credentials.
- Checkpoints and verification records live under `models/`, ignored by Git. ComfyUI also saves output files in its own output directory; clearing browser history does not delete those files.

## Failure behavior and current limits

- This workflow supports text-to-image only. Image references, inpainting and transparent backgrounds are rejected rather than silently ignored.
- A failed GPU job returns an error. Reduce resolution or close other GPU applications after an out-of-memory error, then retry manually.
- The web app retains its existing ten-minute request timeout. Queued requests count toward that timeout. Large batches can outlast it; start with one image per model.
- Browser cancellation/disconnection stops waiting and skips jobs that have not yet acquired the local generation lock. A job already submitted to ComfyUI can continue; use ComfyUI's queue controls to stop it. The adapter holds the generation lock until that job finishes or reports an error.
- Requests are not persisted across adapter restarts. After an adapter restart, inspect ComfyUI's queue before submitting new work.
- The starter catalog includes full SDXL-Lightning checkpoints only. Additional compatible full SDXL checkpoints require a reviewed catalog entry with the correct repository, filename, steps, CFG, sampler, scheduler and license. FLUX/GGUF and LoRA-only files require a different workflow and are not supported by this SDXL loader.
- No model download, GPU generation, build or automated test has been performed as part of adding this pipeline. Follow the pending-test checklist before relying on it.

## Sources

- [SDXL-Lightning model and ComfyUI parameters](https://huggingface.co/ByteDance/SDXL-Lightning)
- [ComfyUI API](https://docs.comfy.org/development/comfyui-server/comms_routes)
- [ComfyUI installation](https://github.com/Comfy-Org/ComfyUI#installing)
