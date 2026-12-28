"""Local isolated tests. Run python -B tests/batch_assembly_test.py."""
import json,sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path("scripts/batch").resolve()))
from assemble import Proof,copy_once,reconcile,verify_output,run
from ledger import digest,packed,put
from guard import check_upgrade


class Assembly(unittest.TestCase):
    def setUp(self):
        Path(".local").mkdir(exist_ok=True)
        self.tmp=tempfile.TemporaryDirectory(dir=".local")
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name).resolve()
        self.src=self.root/"voice.mp3"
        self.cache=self.root/"cache"
        self.src.write_bytes(b"example input")
        self.proof=Proof(digest(self.src.read_bytes()),self.src,"inspect",())
        self.key="en:dear"
        self.recipe="ipa3:dɪɹ"
        self.addr=digest(self.recipe.encode())
        self.row=[self.addr,self.key,self.recipe]
        self.refs={self.addr:self.proof}

    def result(self,proofs):
        return reconcile([self.row],{}, {},proofs,self.refs,self.cache)

    def test_no_sharing_decisions_across_homophones(self):
        report,missing,need_checks,aliases,files,_=self.result({"en:deer":self.proof})
        self.assertEqual((report["needAliasQA"],missing,files),(1,[],[]))
        self.assertEqual(aliases[0]["id"],self.key)
        wrong=self.proof._replace(sha="0"*64)
        self.assertEqual(self.result({self.key:wrong})[0]["needAliasQA"],1)
        self.assertEqual(self.result({self.key:self.proof})[0]["checked-word"],1)

    def test_cache_addition_and_tamper_failure(self):
        _,_,_,_,files,_=self.result({self.key:self.proof})
        self.assertEqual(len(files),1)
        self.assertTrue(copy_once(*files[0]))
        self.assertFalse(copy_once(*files[0]))
        files[0][1].unlink()
        files[0][1].write_bytes(b"user-preserved")
        with self.assertRaises(ValueError):
            copy_once(*files[0])
        self.assertEqual(files[0][1].read_bytes(),b"user-preserved")
        self.assertEqual(self.result({self.key:self.proof})[0]["missing"],1)
        self.src.write_bytes(b"corrupt")
        self.assertEqual(self.result({self.key:self.proof})[0]["missing"],1)

    def test_replaced_k3_or_missing_entry_and_proof_change(self):
        replaced=[self.addr,self.key,"ipa3:changed"]
        replaced[0]=digest(replaced[-1].encode())
        self.assertEqual(check_upgrade([self.row],[replaced])["protected"],[self.key])
        self.assertEqual(check_upgrade([self.row],[])["missing"],[self.key])
        signature=digest(["fp","out",packed({"tested":True})])
        self.assertTrue(verify_output("fp","out",'{"tested":true}',signature)["tested"])
        with self.assertRaises(ValueError):
            verify_output("fp","out","{}",signature)

    def test_draft_never_promotes(self):
        file=self.root/"sample.json"
        put(file,{"preview":True})
        with self.assertRaisesRegex(ValueError,"preview"):
            run(dict(candidate=str(file)),True)


if __name__=="__main__":
    unittest.main()
