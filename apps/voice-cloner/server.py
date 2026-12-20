from __future__ import annotations

from contextlib import asynccontextmanager
import base64
import hashlib
import io
import os
import socket
import struct
import tempfile
import threading
import time
from typing import Literal

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

_orig_getaddrinfo = socket.getaddrinfo


def _ipv4_first_getaddrinfo(host, port, family=0, type=0, proto=0, flags=0):
    res = _orig_getaddrinfo(host, port, family, type, proto, flags)
    v4 = [r for r in res if r[0] == socket.AF_INET]
    return v4 or res


socket.getaddrinfo = _ipv4_first_getaddrinfo

import perth
import soundfile as sf
import torch
import uvicorn
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

if getattr(perth, "PerthImplicitWatermarker", None) is None:
    perth.PerthImplicitWatermarker = perth.DummyWatermarker

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
MAX_CONDS_CACHE = 12
_lock = threading.RLock()
_model: ChatterboxMultilingualTTS | None = None
_conds_cache: dict[str, object] = {}


def get_model() -> ChatterboxMultilingualTTS:
    global _model
    if _model is None:
        with _lock:
            if _model is None:
                local_dir = os.path.join(os.path.expanduser("~"), ".cache", "sahaara-chatterbox")
                required = (
                    "ve.pt",
                    "t3_mtl23ls_v2.safetensors",
                    "s3gen.pt",
                    "grapheme_mtl_merged_expanded_v1.json",
                    "Cangjie5_TC.json",
                )
                if all(os.path.exists(os.path.join(local_dir, f)) for f in required):
                    _model = ChatterboxMultilingualTTS.from_local(local_dir, DEVICE)
                else:
                    _model = ChatterboxMultilingualTTS.from_pretrained(DEVICE)
    return _model


class PrepareRequest(BaseModel):
    refAudioBase64: str = Field(min_length=16)


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=320)
    language: Literal["hi", "en"] = "hi"
    refAudioBase64: str = Field(min_length=16)


def _decode_and_cache_conditionals(model: ChatterboxMultilingualTTS, ref_bytes: bytes) -> object:
    ref_hash = hashlib.sha256(ref_bytes).hexdigest()
    conds = _conds_cache.get(ref_hash)
    if conds is not None:
        model.conds = conds
        return conds
    tmp_path: str | None = None
    try:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp.write(ref_bytes)
            tmp_path = tmp.name
        try:
            model.prepare_conditionals(tmp_path, exaggeration=0.5)
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail="Unsupported or unreadable audio format; record or upload WAV, MP3, or M4A.",
            ) from exc
        conds = model.conds
        if len(_conds_cache) >= MAX_CONDS_CACHE:
            oldest = next(iter(_conds_cache))
            _conds_cache.pop(oldest, None)
        _conds_cache[ref_hash] = conds
        return conds
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass


def _make_warmup_wav() -> bytes:
    import math
    sr = 16000
    n = sr
    pcm = b"".join(struct.pack("<h", int(1200 * math.sin(2 * math.pi * 220 * i / sr))) for i in range(n))
    hdr = struct.pack("<4sI4s4sIHHIIHH4sI", b"RIFF", 36 + len(pcm), b"WAVE", b"fmt ", 16, 1, 1, sr, sr * 2, 2, 16, b"data", len(pcm))
    return hdr + pcm


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    started = time.perf_counter()
    with _lock:
        model = get_model()
        _decode_and_cache_conditionals(model, _make_warmup_wav())
        model.generate(text="Hello.", language_id="en", exaggeration=0.5, cfg_weight=0.5, temperature=0.8)
        _conds_cache.clear()
    elapsed_ms = int((time.perf_counter() - started) * 1000)
    print(f"[chatterbox-rtx] startup warmup complete on {DEVICE} in {elapsed_ms}ms", flush=True)
    yield


app = FastAPI(title="Sahaara Local Custom Voice Engine", lifespan=_lifespan)


@app.get("/health")
def health() -> dict[str, object]:
    return {
        "ok": True,
        "device": DEVICE,
        "gpu": torch.cuda.get_device_name(0) if DEVICE == "cuda" else "cpu",
        "loaded": _model is not None,
    }


@app.post("/prepare")
def prepare(payload: PrepareRequest) -> dict[str, bool]:
    try:
        ref_bytes = base64.b64decode(payload.refAudioBase64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 reference audio.") from exc
    if len(ref_bytes) < 44:
        raise HTTPException(status_code=400, detail="Reference audio clip is too short.")
    with _lock:
        model = get_model()
        _decode_and_cache_conditionals(model, ref_bytes)
    return {"ok": True}


@app.post("/speak")
def speak(payload: SpeakRequest) -> dict[str, str]:
    try:
        ref_bytes = base64.b64decode(payload.refAudioBase64, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 reference audio.") from exc

    if len(ref_bytes) < 44:
        raise HTTPException(status_code=400, detail="Reference audio clip is too short.")

    started = time.perf_counter()

    with _lock:
        model = get_model()
        _decode_and_cache_conditionals(model, ref_bytes)

        wav_tensor = model.generate(
            text=payload.text.strip(),
            language_id=payload.language,
            exaggeration=0.5,
            cfg_weight=0.5,
            temperature=0.8,
        )

    audio_np = wav_tensor.squeeze(0).detach().cpu().numpy()
    out_buf = io.BytesIO()
    sf.write(out_buf, audio_np, model.sr, format="WAV", subtype="PCM_16")
    elapsed_ms = int((time.perf_counter() - started) * 1000)
    print(f"[chatterbox-rtx] synthesized {len(payload.text)} chars ({payload.language}) in {elapsed_ms}ms", flush=True)
    return {
        "audioBase64": base64.b64encode(out_buf.getvalue()).decode("ascii"),
        "contentType": "audio/wav",
    }


if __name__ == "__main__":
    port = int(os.getenv("VOICE_CLONER_PORT", "8008"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="info")
