"""No service, credential or model required. Run with python -B tests/batch_ledger_test.py."""
import os, json, sys, subprocess, tempfile, time, unittest
from pathlib import Path

sys.path.insert(0,str(Path("scripts/batch").resolve()))
from ledger import Ledger,digest,exclusive,read


class CheckpointTests(unittest.TestCase):
    def setUp(self):
        Path(".local").mkdir(exist_ok=True)
        self.scratch=tempfile.TemporaryDirectory(dir=".local")
        self.home=Path(self.scratch.name)
        self.ledger=Ledger(self.home)

    def tearDown(self):
        self.ledger.close()
        self.scratch.cleanup()

    def test_data_dependencies_revisions_and_error_reports(self):
        initial=[{"id":id_,"input":x} for id_,x in zip("ABCDE",["start","mid","end","extra","extra"])]
        def run(items=initial,rules="r1",issues=None):
            jobs=self.ledger.plan("tag",items,rules,lambda r,h,p: h==digest(r["input"]),issues,
                                  {"B":["A"],"C":["B"]})
            self.ledger.finish("tag",[(k,"done",digest(i["input"]),{"ok":True}) for k,i in jobs.items()])
            return [i["id"] for i in jobs.values()]
        self.assertEqual(run(),list("ABCD"))
        self.assertEqual(run(),[])
        self.assertEqual(self.ledger.progress("tag")["ids"]["reused"],5)
        self.assertEqual(run(issues={"B":"review-1"}),["B","C"])
        self.assertEqual(run(issues={"B":"review-1"}),[])
        self.assertEqual(run(issues={"B":"review-2"}),["B","C"])
        self.assertEqual(run([dict(initial[0],input="changed")]+initial[1:]),["A","B","C"])
        self.assertEqual(run(rules="new"),list("ABCD"))
        self.ledger.db.execute("update proofs set proof='{}' where task='tag'")
        self.assertEqual(run(rules="new"),list("ABCD"))
        with self.assertRaises(ValueError):
            run(initial+initial)
        with self.assertRaises(ValueError):
            run(issues={"missing":"no"})
        with self.assertRaises(ValueError):
            self.ledger.plan("tag",initial,"x",lambda *a:True,None,{"B":["A"],"A":["B"]})

    def test_corrupt_output_and_failure_never_reused(self):
        items=[{"id":"audio:x","input":"raw"}]
        def ready():
            return self.ledger.plan("tts",items,["test",1],lambda i,h,p:(self.home/"data").read_text()=="ok")
        fp=next(iter(ready()))
        self.ledger.finish("tts",[(fp,"error","",{"error":"no output"})])
        self.assertIn(fp,ready())
        self.ledger.finish("tts",[(fp,"done","stamp",{})])
        self.assertIn(fp,ready())
        (self.home/"data").write_text("ok")
        self.assertFalse(ready())
        (self.home/"data").write_text("bad")
        self.assertIn(fp,ready())
        self.assertEqual(self.ledger.export("tts",self.home)["ids"],{"pending":1})

    def test_single_writer(self):
        with exclusive(self.home):
            with self.assertRaises(RuntimeError):
                with exclusive(self.home):
                    pass
        with exclusive(self.home):
            pass

    def test_real_hard_kill_recovery(self):
        root=self.home/"resume"
        def cmd(action):
            return [getattr(sys,"_base_executable",sys.executable),"-B","scripts/batch/flow.py",action,"--dir",str(root)]
        env=dict(os.environ,PYTHONUTF8="1")
        job=subprocess.Popen(cmd("sample")+["--count","12","--delay","0.12"],stdout=subprocess.DEVNULL,env=env)
        try:
            deadline=time.monotonic()+20
            while time.monotonic()<deadline:
                if (root/"status.json").exists() and read(root/"status.json")["phases"].get("make",{}).get("ids",{}).get("done",0)>=2:
                    break
                time.sleep(.015)
            self.assertIsNone(job.poll())
        finally:
            if job.poll() is None:
                job.kill()
            job.wait(timeout=15)
        state=json.loads(subprocess.check_output(cmd("status"),env=env))
        self.assertFalse(state["locked"])
        self.assertEqual(state["state"],"interrupted")
        for _ in range(2):
            subprocess.run(cmd("resume"),stdout=subprocess.DEVNULL,env=env,check=True)
            self.assertEqual(read(root/"status.json")["state"],"complete")
            files={p.stem for p in (root/"sample").glob("*.json")}
            self.assertEqual(len(files),12)
            lines=(root/"produced.txt").read_text().splitlines()
            # An atomic publish may be durable one instruction before the log.
            self.assertTrue(set(lines)<=files)
            self.assertEqual(len(lines),len(set(lines)))
            self.assertGreaterEqual(len(lines),11)
        self.assertEqual(read(root/"reports/inspect-summary.json")["ids"],{"reused":12})


if __name__=="__main__":
    unittest.main()
