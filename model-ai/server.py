"""Loopback-only OpenAI image adapter for the dedicated ComfyUI instance."""
import asyncio
import base64
import json
import secrets
import uuid
from pathlib import Path
from urllib.parse import urlparse

import httpx
import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from websockets.asyncio.client import connect

ROOT = Path(__file__).resolve().parent
COMFY = "http://127.0.0.1:8188"
CONFIG = ROOT / "runtime.json"
if not CONFIG.exists():
    CONFIG.write_text(json.dumps({"token": secrets.token_urlsafe(32)}), encoding="utf-8")
TOKEN = json.loads(CONFIG.read_text(encoding="utf-8"))["token"]
app = FastAPI(docs_url=None, redoc_url=None)
generation_lock = asyncio.Lock()


def catalog():
    return json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))


def is_installed(model_id, model):
    manifest = ROOT / "models" / f"{model_id}.json"
    checkpoint = ROOT / "models" / "checkpoints" / model["filename"]
    try:
        record = json.loads(manifest.read_text(encoding="utf-8"))
        stat = checkpoint.stat()
        return record["filename"] == model["filename"] and stat.st_size == record["size"] and stat.st_mtime_ns == record["mtime_ns"]
    except (OSError, ValueError, KeyError):
        return False


def error(message, status=400):
    return JSONResponse({"error": {"message": message}}, status_code=status)


@app.middleware("http")
async def local_access(request: Request, call_next):
    origin = request.headers.get("origin", "")
    parsed = urlparse(origin)
    host = request.url.hostname
    if host not in ("localhost", "127.0.0.1", "::1"):
        return error("Loopback host required.", 403)
    if origin and (parsed.scheme not in ("http", "https") or parsed.hostname not in ("localhost", "127.0.0.1", "::1")):
        return error("Local browser origin required.", 403)
    if request.method == "OPTIONS":
        response = JSONResponse({})
    elif request.headers.get("authorization") != f"Bearer {TOKEN}":
        response = error("Invalid local pipeline token.", 401)
    else:
        response = await call_next(request)
    if origin:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
    return response


@app.get("/v1/models")
async def models():
    available = [{"id": key, "name": value["name"], "installed": is_installed(key, value), "vramNote": value["vramNote"], "steps": value["steps"], "supportsEdit": False} for key, value in catalog().items()]
    try:
        async with httpx.AsyncClient(trust_env=False) as client:
            response = await client.get(f"{COMFY}/system_stats")
            response.raise_for_status()
            stats = response.json()
        return {"object": "list", "data": available, "comfyReady": True, "devices": stats.get("devices", []), "busy": generation_lock.locked()}
    except (httpx.HTTPError, ValueError):
        return {"object": "list", "data": available, "comfyReady": False, "devices": [], "busy": generation_lock.locked()}


class Generation(BaseModel):
    model: str
    prompt: str
    size: str = "768x768"
    n: int = 1
    background: str | None = None


def workflow(model, prompt, width, height, seed):
    return {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": model["filename"]}},
        "2": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["1", 1]}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": "", "clip": ["1", 1]}},
        "4": {"class_type": "EmptyLatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
        "5": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["2", 0], "negative": ["3", 0], "latent_image": ["4", 0], "seed": seed, "steps": model["steps"], "cfg": model["cfg"], "sampler_name": model["sampler"], "scheduler": model["scheduler"], "denoise": 1.0}},
        "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage", "inputs": {"images": ["6", 0], "filename_prefix": "InfiniteCanvas"}},
    }


async def render(model, prompt, width, height):
    client_id = str(uuid.uuid4())
    seed = secrets.randbits(32)
    # Keep the lock until ComfyUI finishes, even when a browser abandons its request.
    async with httpx.AsyncClient(timeout=None, trust_env=False) as client:
        async with connect(f"ws://127.0.0.1:8188/ws?clientId={client_id}", max_size=None) as ws:
            response = await client.post(f"{COMFY}/prompt", json={"prompt": workflow(model, prompt, width, height, seed), "client_id": client_id})
            response.raise_for_status()
            payload = response.json()
            if "prompt_id" not in payload:
                raise ValueError(f"Invalid workflow: {payload}")
            prompt_id = payload["prompt_id"]
            async for raw in ws:
                if not isinstance(raw, str):
                    continue
                event = json.loads(raw)
                data = event.get("data", {})
                if data.get("prompt_id") != prompt_id:
                    continue
                if event["type"] in ("execution_error", "execution_interrupted"):
                    raise ValueError(data.get("exception_message", "Generation interrupted in ComfyUI."))
                if event["type"] == "executing" and data.get("node") is None:
                    break
            history_response = await client.get(f"{COMFY}/history/{prompt_id}")
            history_response.raise_for_status()
            history = history_response.json().get(prompt_id, {})
            outputs = history.get("outputs", {}).get("7", {}).get("images", [])
            if not outputs:
                raise ValueError("ComfyUI returned no image. Check its console for memory or workflow errors.")
            image = await client.get(f"{COMFY}/view", params=outputs[0])
            image.raise_for_status()
            return {"b64_json": base64.b64encode(image.content).decode("ascii"), "seed": seed}


@app.post("/v1/images/generations")
async def generate(body: Generation, request: Request):
    model = catalog().get(body.model)
    if not model or not is_installed(body.model, model):
        return error("Model is not installed and verified. Run download.ps1 first.")
    if not body.prompt.strip() or body.n < 1:
        return error("A prompt and a positive image count are required.")
    if body.background == "transparent":
        return error("This local workflow does not support transparent backgrounds.")
    try:
        width, height = map(int, body.size.split("x"))
        if width <= 0 or height <= 0 or width % 8 or height % 8:
            raise ValueError()
    except ValueError:
        return error("Size must be WIDTHxHEIGHT, with positive dimensions divisible by 8.")
    try:
        result = []
        async with generation_lock:
            for _ in range(body.n):
                if await request.is_disconnected():
                    return error("Browser disconnected before generation.", 499)
                result.append(await render(model, body.prompt, width, height))
        return {"data": result}
    except Exception as exc:
        return error(f"Local generation failed: {exc}. If GPU memory is exhausted, reduce image size and close GPU applications; no automatic retry was performed.", 502)


@app.post("/v1/images/edits")
async def edits():
    return error("This local pipeline supports text-to-image only. Remove reference images or choose a GPT/API model.", 422)


if __name__ == "__main__":
    print("Local pipeline: http://127.0.0.1:8189", flush=True)
    print(f"Connect token: {TOKEN}", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=8189)
