import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/batch'))
from transcripts import compare, tokens


def verdict(src, clean, slow, flags=()):
    return compare("en:"+src,dict(flags=flags,asr=[dict(text=t) for t in (clean,slow)]))


class DecoderChecks(unittest.TestCase):
    def test_numbers_only_when_same(self):
        for x,y in [('fifty dollars','$50'),('twelve dollars','$12.00'),('three o’clock','3:00'),
                    ('two hundred grams','200 grams'),('one dollar','$1'),('the thirteenth','the 13th'),
                    ('one thousand','1,000'), ('eighty percent','80%'), ('thirty-first','31st')]:
            self.assertEqual(tokens(x),tokens(y))
            self.assertEqual(verdict(x,y,y,['recognition'])['kind'],'notation')
        for raw in ['$5.10','50','$15','5:09','$50.40','056','$5','$60']:
            self.assertNotEqual(tokens(raw),tokens('fifty dollars'))
        self.assertNotEqual(tokens('10th'),tokens('ten'))

    def test_no_homophones_or_ignored_tiny_word_changes(self):
        self.assertEqual(verdict('turned to','turn 2','turn two')['kind'],'same-difference')
        g=verdict('I can get this book today.','I can get this look today','I can get this look today')
        self.assertIn(('book','look'),g['common'])
        self.assertEqual(g['kind'],'same-difference')
        self.assertEqual(verdict('in math','in math','in mass')['kind'],'one-speed-differs')
        self.assertEqual(verdict('to thaw','to saw','to saw',['recognition'])['kind'],'large-both')
        self.assertEqual(verdict('five','5','5',['reported'])['kind'],'signal-or-feedback')
        self.assertEqual(verdict('three','3','3',['edge'])['kind'],'signal-or-feedback')
        self.assertEqual(verdict('two taps','two taps two taps','two taps two taps')['kind'],'decoder-repeat')
        self.assertEqual(verdict('lead|lid','Lead','lead')['kind'],'same')
        with self.assertRaises(ValueError):
            verdict('...','','')


if __name__=='__main__':
    unittest.main()
