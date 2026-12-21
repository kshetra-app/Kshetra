import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from eci_wrapped_names import column_name

class ColumnRead(unittest.TestCase):
    def setUp(self):
        self.words=[(45,90,0,0,'2'),(60,90,0,0,'PARADAKE'),(110,90,0,0,'VIJAYSING'),
                    (210,90,0,0,'M'),(500,90,0,0,'49714'),(60,101,0,0,'RUPSING'),
                    (330,101,0,0,'Rickshaw'),(45,114,0,0,'3'),(60,114,0,0,'PADVI')]
        self.person=dict(name='PARADAKE VIJAYSING',rank=2,votes=49714)

    def test_name_only(self):
        self.assertEqual(column_name(self.words,self.person),'PARADAKE VIJAYSING RUPSING')

    def test_mismatch(self):
        for field,value in [('rank',3),('votes',49713),('name','PARADAKE')]:
            self.assertIsNone(column_name(self.words,{**self.person,field:value}))

    def test_ambiguous(self):
        self.assertIsNone(column_name(self.words+self.words,self.person))

if __name__=='__main__':
    unittest.main()
