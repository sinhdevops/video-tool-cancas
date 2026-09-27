"""Download a catalog checkpoint at an immutable revision and verify its SHA-256."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

from huggingface_hub import HfApi, hf_hub_download

ROOT = Path(__file__).resolve().parent


def download(model_id: str) -> None:
    catalog = json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))
    if model_id not in catalog:
        raise ValueError(f"Unknown model: {model_id}. Available: {', '.join(catalog)}")
    model = catalog[model_id]
    filename = model["filename"]
    if Path(filename).name != filename or not filename.endswith(".safetensors"):
        raise ValueError("Catalog checkpoints must be plain .safetensors filenames.")
    info = HfApi().model_info(model["repo"], files_metadata=True)
    remote = next(file for file in info.siblings if file.rfilename == filename)
    expected_hash = remote.lfs.sha256 if remote.lfs else None
    if not expected_hash or not remote.size:
        raise ValueError("Checkpoint has no published LFS size/SHA-256; refusing an unverified download.")
    target_dir = ROOT / "models" / "checkpoints"
    target_dir.mkdir(parents=True, exist_ok=True)
    target = target_dir / filename
    print(f"Model: {model['name']}\nVRAM: {model['vramNote']}\nLicense: {model['license']}")
    print(f"Download size: {remote.size / 1024**3:.2f} GiB; revision: {info.sha}")
    if not target.exists() and shutil.disk_usage(target_dir).free < remote.size:
        raise OSError("Not enough free disk space for the checkpoint.")
    downloaded = Path(hf_hub_download(model["repo"], filename, revision=info.sha, local_dir=target_dir))
    with downloaded.open("rb") as stream:
        actual_hash = hashlib.file_digest(stream, "sha256").hexdigest()
    if actual_hash != expected_hash:
        raise ValueError("SHA-256 mismatch. File was not marked ready; inspect/remove the damaged checkpoint before retrying.")
    manifest = ROOT / "models" / f"{model_id}.json"
    temp = manifest.with_suffix(".tmp")
    temp.write_text(json.dumps({"id": model_id, "revision": info.sha, "sha256": actual_hash, "size": remote.size, "mtime_ns": downloaded.stat().st_mtime_ns, "filename": filename}, indent=2), encoding="utf-8")
    temp.replace(manifest)
    print(f"Verified and ready: {downloaded}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("model", choices=json.loads((ROOT / "catalog.json").read_text(encoding="utf-8")))
    download(parser.parse_args().model)
