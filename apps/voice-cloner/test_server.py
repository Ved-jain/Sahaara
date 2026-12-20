import base64
import importlib
import struct
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import MagicMock

from fastapi.testclient import TestClient


def _make_wav_bytes(samples: int = 1600, amplitude: int = 1000) -> bytes:
    pcm = struct.pack(f"<{samples}h", *([amplitude] * samples))
    hdr = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + len(pcm),
        b"WAVE",
        b"fmt ",
        16,
        1,
        1,
        16000,
        32000,
        2,
        16,
        b"data",
        len(pcm),
    )
    return hdr + pcm


class FakeTensor:
    def __init__(self, data: list[float]):
        self._data = data

    def squeeze(self, _dim: int = 0) -> "FakeTensor":
        return self

    def detach(self) -> "FakeTensor":
        return self

    def cpu(self) -> "FakeTensor":
        return self

    def numpy(self) -> list[float]:
        return self._data


def _load_server_with_mocks():
    sys.path.insert(0, str(Path(__file__).resolve().parent))

    fake_chatterbox = types.ModuleType("chatterbox")
    fake_mtl = types.ModuleType("chatterbox.mtl_tts")

    class StubChatterbox:
        sr = 24000
        conds = None

        @classmethod
        def from_local(cls, *_args, **_kwargs):
            return cls()

        @classmethod
        def from_pretrained(cls, *_args, **_kwargs):
            return cls()

        def prepare_conditionals(self, _path: str, exaggeration: float = 0.5):
            self.conds = {"exaggeration": exaggeration}

        def generate(self, **_kwargs):
            return FakeTensor([0.05] * 2400)

    fake_mtl.ChatterboxMultilingualTTS = StubChatterbox
    sys.modules["chatterbox"] = fake_chatterbox
    sys.modules["chatterbox.mtl_tts"] = fake_mtl

    fake_perth = types.ModuleType("perth")
    fake_perth.DummyWatermarker = object
    fake_perth.PerthImplicitWatermarker = None
    sys.modules["perth"] = fake_perth

    fake_torch = types.ModuleType("torch")
    fake_torch.cuda = types.SimpleNamespace(
        is_available=lambda: False,
        get_device_name=lambda _idx: "cpu",
    )
    sys.modules["torch"] = fake_torch

    fake_sf = types.ModuleType("soundfile")

    def _write(buf, audio_np, sr, format="WAV", subtype="PCM_16"):
        buf.write(_make_wav_bytes(len(audio_np)))

    fake_sf.write = _write
    sys.modules["soundfile"] = fake_sf

    if "server" in sys.modules:
        del sys.modules["server"]
    return importlib.import_module("server")


class VoiceServerTests(unittest.TestCase):
    def test_health_prepare_and_speak_with_conditional_cache(self):
        srv = _load_server_with_mocks()
        stub = srv.get_model()
        stub.prepare_conditionals = MagicMock(side_effect=stub.prepare_conditionals)
        stub.generate = MagicMock(side_effect=stub.generate)

        client = TestClient(srv.app)
        health = client.get("/health")
        self.assertEqual(health.status_code, 200)
        self.assertTrue(health.json()["ok"])

        bad_prepare = client.post("/prepare", json={"refAudioBase64": "not-base64-invalid-data!!!"})
        self.assertEqual(bad_prepare.status_code, 400)

        def _reject_corrupt(_path: str, exaggeration: float = 0.5):
            raise RuntimeError("sf.LibsndfileError: unrecognised format")

        orig_prepare = stub.prepare_conditionals
        stub.prepare_conditionals = _reject_corrupt
        corrupt_b64 = base64.b64encode(b"NOT_A_VALID_AUDIO_STREAM_00000000000000000000").decode("ascii")
        bad_codec = client.post("/prepare", json={"refAudioBase64": corrupt_b64})
        self.assertEqual(bad_codec.status_code, 400)
        stub.prepare_conditionals = orig_prepare

        wav_b64 = base64.b64encode(_make_wav_bytes()).decode("ascii")
        prep = client.post("/prepare", json={"refAudioBase64": wav_b64})
        self.assertEqual(prep.status_code, 200)
        self.assertEqual(prep.json(), {"ok": True})
        self.assertEqual(stub.prepare_conditionals.call_count, 1)

        speak1 = client.post(
            "/speak",
            json={"text": "सुप्रभात, बाहर हल्का कोहरा है।", "language": "hi", "refAudioBase64": wav_b64},
        )
        self.assertEqual(speak1.status_code, 200)
        data = speak1.json()
        self.assertEqual(data["contentType"], "audio/wav")
        raw_out = base64.b64decode(data["audioBase64"])
        self.assertTrue(raw_out.startswith(b"RIFF"))
        # Second /speak reuses cached speaker conditionals without re-running prepare_conditionals.
        self.assertEqual(stub.prepare_conditionals.call_count, 1)
        self.assertEqual(stub.generate.call_count, 1)


if __name__ == "__main__":
    unittest.main()
