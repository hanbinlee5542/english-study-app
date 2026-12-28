"""Small counter-examples. The production catalog is never modified by these tests."""
import sys, tempfile, unittest
from pathlib import Path

sys.path.insert(0,str(Path("scripts/batch").resolve()))
from ledger import digest, file_sha, put
from content import compare, inspect, index_rows, read_catalog
from voice import catalog, file_for


def word(en,ko,**fields):
    key = en+"|"+ko
    return dict(dict(id=key,iid=en,ko=ko,en=en,level=1,grade=1,edition=0,group=ko,part="명사",ipa="ˈfʊd",
                     primary=ko,meanings=[ko],answers=[en],record=key,state="verified",proof=True,
                     valid=True,example="My "+en+".",translation="내 "+ko), **fields)


def table(*items):
    return {i["id"]:i for i in items}


class Integrity(unittest.TestCase):
    def setUp(self):
        Path(".local").mkdir(exist_ok=True)
        self.scratch=tempfile.TemporaryDirectory(dir=".local")
        self.base=Path(self.scratch.name)

    def tearDown(self):
        self.scratch.cleanup()

    def test_phrasing_dependency_and_duplicate_answer(self):
        a,b = word("play","놀이"),word("game","놀이")
        baseline=table(a)
        rows=table(a,b)
        problems,groups,linked=compare(baseline,rows,{})
        self.assertIn("놀이",groups)
        self.assertNotEqual(index_rows(baseline)[1][a["id"]],linked[a["id"]])
        self.assertIn("grading",problems[0]["reason"])
        # No implicit synonym matching. Distinct prompts or explicit approvals.
        self.assertFalse(compare(baseline,table(a,dict(b,group="규칙이있는놀이")),{})[0])
        both=["game","play"]
        self.assertFalse(compare(baseline,table(dict(a,answers=both),dict(b,answers=both)),{})[0])

    def test_same_display_must_have_the_same_reviewed_key_even_across_tasks(self):
        a=word("subway","지하철",answers=["subway","metro","underground"])
        b=word("metro","지하철",level=2,answers=["metro","subway"])
        old=table(a)
        mismatch=table(a,b)
        errors,conflicts,_=compare(old,mismatch,{})
        self.assertEqual(conflicts,{"지하철":{b["id"]:["underground"]}})
        self.assertTrue(errors)
        self.assertEqual(b["answers"],["metro","subway"])
        self.assertTrue(compare(old,table(a,dict(b,answers=b["answers"]+["Underground"])),{})[0])
        self.assertFalse(compare(old,table(a,dict(b,answers=list(reversed(a["answers"])))),{})[0])
        self.assertFalse(compare(old,table(a,dict(b,group="지하철(특정도시)")),{})[0])

    def test_new_spelling_pairs_do_not_pad_counts(self):
        for a, b in (("earplug","earplugs"),("key-card","keycard"),
                     ("party","parties"),("shelf","shelves"),("dish","dishes")):
            single=word(a,"같은 뜻",meanings=["같은 뜻","단수"],group="단수")
            plural=word(b,"복수",meanings=["같은뜻","복수"])
            both=table(single,plural)
            self.assertIn("overlapping noun forms",[v["reason"] for v in compare(table(plural),both,{})[0]])
            self.assertFalse(compare(both,both,{})[0])
            self.assertFalse(compare(table(single),table(single,word(b,"다른 의미")),{})[0])
            self.assertFalse(compare(table(single),table(single,dict(plural,part="동사")),{})[0])

    def test_missing_progress_and_unapproved_coverage(self):
        old=word("pear","배")
        self.assertFalse(inspect(old))
        self.assertTrue(inspect(dict(old,record="other")))
        self.assertTrue(inspect(dict(old,proof=False)))
        self.assertTrue(inspect(dict(old,valid=False)))
        for field in ("answers","meanings"):
            self.assertIn("duplicate registered answer",inspect(dict(old,**{field:old[field]*2})))
        for new in (dict(old,primary="other"),dict(old,level=2),dict(old,alias="gone"),
                    dict(old,answers=["new"]),dict(old,id="other")):
            self.assertTrue(compare(table(old),table(new),{})[0])
        self.assertFalse(compare(table(old),table(dict(old,grade=0)),{})[0])

    def test_snapshot_and_audio_pinning(self):
        path = self.base/"catalog.json"
        record=word("bike","자전거")
        put(path,dict(schema=1,rows=[record,record]))
        with self.assertRaises(ValueError):
            read_catalog(dict(issued=2,catalog=path,sha256=file_sha(path)))
        def row(key,recipe):
            return [digest(recipe.encode()),key,recipe]
        clips=[row("en:now.","us2:naʊ."),row("en:now!","us3:naʊ."),
               row("en:bike","ipa3:baɪk"),row("ko:배","ko:배")]
        put(path,clips)
        plan=dict(catalog=path,sha256=file_sha(path),upgrade=True,links=2,unique=1)
        self.assertEqual([r["input"] for r in catalog(plan)],["us4:naʊ."]*2)
        put(path,clips+clips)
        with self.assertRaises(ValueError):
            catalog(plan)
        with self.assertRaises(ValueError):
            catalog(dict(plan,sha256=file_sha(path)))
        with self.assertRaises(ValueError):
            file_for(self.base,"../","invalid")


if __name__=="__main__":
    unittest.main()
