"""Optional rendering checks. No model download, microphone or GPU required."""
from pathlib import Path
import hashlib
import runpy
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from ipa_voice import phones
import numpy as np

renderer = runpy.run_path(str(ROOT / "scripts" / "render-voice.py"))


class PronunciationTest(unittest.TestCase):
    def test_korean_retake_uses_the_korean_model_and_the_selected_pace(self):
        from unittest.mock import Mock
        speak = renderer["speak"]
        model = Mock(sample_rate=24000)
        model.synthesize.return_value = (np.ones(10), None)
        with patch.dict(speak.__globals__, {"engine": model, "voice": "F1"}):
            for key, pace in [("ko", 1.0), ("ko-short", .84), ("ko-90", .90),
                              ("ko-92", .92), ("ko-94", .94)]:
                samples, rate = speak(key, "한국어")
                self.assertEqual((len(samples), rate), (10, 24000))
                model.synthesize.assert_called_with("한국어", "F1", lang="ko", total_steps=5, speed=pace)

    def test_retake_styles_keep_english_and_korean_separate(self):
        from unittest.mock import Mock
        function = renderer["speak"]
        engine = Mock(sample_rate=24000)
        engine.get_voice_style.side_effect = lambda name: name
        engine.synthesize.return_value = (np.ones(2500), None)
        with patch.dict(function.__globals__, {"engine": engine, "voice": "F1"}):
            for key, style, lang in [("en-F2", "F2", "en"), ("ko", "F1", "ko"), ("en-F5", "F5", "en"), ("en", "F1", "en")]:
                function(key, "word")
                engine.synthesize.assert_called_with("word", style, lang=lang, total_steps=5, speed=1.0)

    def test_retakes_reject_unlisted_speakers(self):
        render = renderer["render"]
        with tempfile.TemporaryDirectory() as folder:
            with patch.dict(render.__globals__, {"BASE": Path(folder)}):
                key = "en-F0:Focus."
                digest = hashlib.sha256(key.encode()).hexdigest()
                self.assertIn("invalid text", render((digest, key, False))[2][1])

    def test_sentence_variants_use_the_pinned_speaker(self):
        from unittest.mock import Mock
        speak = renderer["speak"]
        reader = Mock()
        with patch.dict(speak.__globals__, {"reader": reader}):
            for key in ["us2", "us3", "us2"]:
                _, rate = speak(key, "ˈbæk æn ˈfɔɹθ.")
                self.assertEqual(rate, 24000)
                reader.say.assert_called_with("ˈbæk æn ˈfɔɹθ.", alternate=key == "us3")

    def test_final_stop_is_not_a_syllable_divider(self):
        self.assertEqual(phones("ðə ˈdɔɹ.", True), "ðə dˈɔɹ.")
        self.assertEqual(phones("ˈtʃeɪndʒ.", True), "ʧˈAnʤ.")
        self.assertEqual(phones("ˈfæm.ə.li.", True), "fˈæməli.")
        self.assertEqual(phones("ˈɹɛ.di?", True), "ɹˈɛdi?")
        self.assertEqual(phones("tʃeɪndʒ"), "ʧˈAndʒ.")
        self.assertEqual(phones("t͡ʃuz"), "tʃˈuz.")
        self.assertEqual(phones("tə ˈtʃeɪnd͡ʒ.", True), "tə ʧˈAndʒ.")
        self.assertEqual(phones("peɪdʒ"), "pˈAdʒ.")
        self.assertEqual(phones("dʒʌdʒ"), "ʤˈʌdʒ.")
        self.assertEqual(phones("ˈtʃeɪndʒ.", True), "ʧˈAnʤ.")

    def test_stress_and_diphthongs(self):
        self.assertEqual(phones("ˈaʊɚ ˈhoʊm.", True), "ˈWəɹ hˈOm.")
        self.assertEqual(phones("ˈsɛlˌfoʊn"), "sˈɛlfˌOn.")
        self.assertNotEqual(phones("baʊ"), phones("boʊ"))
        self.assertNotEqual(phones("ɹid"), phones("ɹɛd"))

    def test_silence_and_invalid_samples_cannot_pass(self):
        for samples in (np.zeros(7200), np.full(7200, np.nan)):
            with self.assertRaises(ValueError):
                renderer["encode"](samples, 24000)

    def test_accelerated_batches_release_memory_and_retry_only_allocation_errors(self):
        run = renderer["render_rows"]
        scope = run.__globals__
        rows = [(str(i) * 64, "us2:" + "a" * i, False) for i in range(1, 6)]
        calls, sessions = [], []

        def model(**kwargs):
            self.assertEqual(kwargs, {"sentence": True, "cuda": True})
            sessions.append(len(sessions) + 1)
            return sessions[-1]

        def record(row):
            calls.append((row[0][0], scope["reader"]))
            if row == rows[0] and scope["reader"] == 1:
                return 0, 0, [row[0], "BFCArena allocation failed"], None
            if row == rows[-1]:
                return 0, 0, [row[0], "invalid catalog"], None
            return 12, 1, None, None

        with tempfile.TemporaryDirectory() as folder, patch.dict(scope, Words=model, render=record, BASE=Path(folder)):
            results = list(run(rows, jobs=1, cuda=True, batch_size=3))
            self.assertEqual(len(results), len(rows))
            self.assertEqual([r[2] for r in results if r[2]], [[rows[-1][0], "invalid catalog"]])
            self.assertEqual(calls, [("3", 1), ("2", 1), ("1", 1), ("1", 2), ("5", 3), ("4", 3)])
            self.assertIsNone(scope["reader"])
            with self.assertRaises(ValueError):
                list(run([("a", "us2:a", True)], jobs=1, cuda=True))
            for key, _, _ in rows:
                dest = Path(folder) / key[:2]
                dest.mkdir()
                (dest / (key + ".mp3")).write_bytes(b"exists")
            self.assertEqual(len(list(run(rows, jobs=1, cuda=True))), len(rows))
            self.assertEqual(len(sessions), 3)

    def test_real_decoding_and_ordered_hash_inputs(self):
        render = renderer["render"]
        original = render.__globals__["BASE"]
        key = "us2:ˈtʃeɪndʒ."
        digest = hashlib.sha256(key.encode()).hexdigest()
        sample = (ROOT / "src" / "media" / "preview.mp3").read_bytes()
        with tempfile.TemporaryDirectory() as folder:
            try:
                render.__globals__["BASE"] = Path(folder)
                path = Path(folder) / digest[:2] / (digest + ".mp3")
                self.assertEqual(render((digest, key, True))[2], [digest, "missing"])
                path.parent.mkdir()
                path.write_bytes(sample)
                length, duration, error, checksum = render((digest, key, True))
                self.assertIsNone(error)
                self.assertEqual(length, len(sample))
                self.assertGreater(duration, 0.5)
                self.assertEqual(checksum, hashlib.sha256(sample).digest())
                self.assertEqual(render((digest, key + "?", True))[2], [digest, "invalid catalog"])
                path.write_bytes(b"broken")
                self.assertIsNotNone(render((digest, key, True))[2])
            finally:
                render.__globals__["BASE"] = original


if __name__ == "__main__":
    unittest.main()
