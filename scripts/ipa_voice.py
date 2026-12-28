"""Turn US teaching IPA into phoneme input for the local Kokoro ONNX model."""
import json
import re
from pathlib import Path

import numpy as np
import onnxruntime as ort

VOICE = Path(".local/ipa-model")
# Misaki US input symbols. Stress goes immediately before the vowel.
VOWEL = r"[AIOWYiuæɑɔəɛɜɪʊʌ]"
RULES = (("ː", ""), (".", ""), ("ɝ", "ɜɹ"), ("ɚ", "əɹ"), ("r", "ɹ"),
         ("g", "ɡ"), ("tʃ", "ʧ"), ("t͡ʃ", "tʃ"), ("dʒ", "ʤ"), ("d͡ʒ", "dʒ"), ("eɪ", "A"), ("aɪ", "I"),
         ("oʊ", "O"), ("aʊ", "W"), ("ɔɪ", "Y"))


def phones(ipa: str, sentence=False) -> str:
    # A terminal stop drives final consonants and the last syllable.
    # Keep it separate from syllable boundaries found inside IPA.
    stop = "." if sentence and ipa.endswith(".") else ""
    for old, new in RULES:
        ipa = ipa.replace(old, new)
    ipa = ipa.replace("e", "ɛ")
    ipa = re.sub(r"([ˈˌ])([^AIOWYiuæɑɔəɛɜɪʊʌˈˌ]*)(" + VOWEL + r")", r"\2\1\3", ipa)
    if sentence:
        return ipa + stop
    # In isolation the single affricate token can disappear after a
    # stressed vowel (page) or a nasal (change). Give the closing stop
    # and fricative separate tokens. Connected speech keeps its own timing.
    if ipa.endswith("ʤ"):
        ipa = ipa[:-1] + "dʒ"
    if "ˈ" not in ipa and ipa != "ə":
        ipa = re.sub(VOWEL, r"ˈ\g<0>", ipa, count=1)
    return ipa + "."


class Words:
    def __init__(self, sentence=False, cuda=False):
        self.sentence = sentence
        self.symbols = json.loads((VOICE / "tokenizer.json").read_text("utf-8"))["model"]["vocab"]
        self.styles = np.fromfile(VOICE / "voices/af_heart.bin", dtype="<f4").reshape(-1, 256)
        self.alternate = None
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        model = "model.onnx" if sentence else "model_quantized.onnx"
        providers = ["CPUExecutionProvider"]
        if cuda:
            # One ONNX session serves concurrent phrases. Do not let the
            # accelerator silently fall back for an entire overnight batch.
            providers.insert(0, ("CUDAExecutionProvider", {
                "cudnn_conv_algo_search": "HEURISTIC", "gpu_mem_limit": 5 * 1024 ** 3,
                "arena_extend_strategy": "kSameAsRequested",
            }))
        self.model = ort.InferenceSession(str(VOICE / "onnx" / model), sess_options=opts, providers=providers)
        if cuda and "CUDAExecutionProvider" not in self.model.get_providers():
            raise RuntimeError("CUDA execution provider unavailable")

    def say(self, ipa: str, alternate=False) -> np.ndarray:
        return self.synthesize(phones(ipa, self.sentence), alternate)

    def synthesize(self, symbols: str, alternate=False, *, tempo: float | None = None) -> np.ndarray:
        """Run an already phonemized utterance with the same voice and timing."""
        styles = self.styles
        if alternate:
            if self.alternate is None:
                self.alternate = np.fromfile(VOICE / "voices/af_bella.bin", dtype="<f4").reshape(-1, 256)
            styles = self.alternate
        tokens = [self.symbols[c] for c in symbols]
        if not 1 < len(tokens) < len(styles):
            raise ValueError("invalid phoneme length")
        speed = tempo if tempo is not None else (0.98 if self.sentence else 0.96)
        data = dict(input_ids=np.array([[0, *tokens, 0]], dtype=np.int64),
                    style=styles[len(tokens)][None, :], speed=np.array([speed], dtype=np.float32))
        return self.model.run(None, data)[0].flatten()
