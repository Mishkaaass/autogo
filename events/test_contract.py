import unittest,json
from datetime import datetime,timezone
from contract import encode,decode,delay
class ContractTest(unittest.TestCase):
 def test_round_trip(self):
    ts=datetime.now(timezone.utc);self.assertEqual(decode(encode(42,'accepted',ts),b'42'),(42,'accepted',ts))
 def test_reject_key(self):
    with self.assertRaises(ValueError):decode(encode(42,'accepted',datetime.now(timezone.utc)),b'43')
 def test_reject_pii(self):
    v=json.loads(encode(42,'accepted',datetime.now(timezone.utc)));v['phone']='123';self.assertRaises(ValueError,decode,json.dumps(v).encode(),b'42')
 def test_reject_invalid(self):
    for raw in [b'{}',b'x'*1025,b'null',b'[]',b'\xff',None]:self.assertRaises(ValueError,decode,raw,b'42')
 def test_retry(self):
    self.assertEqual([delay(x) for x in [1,2,3,100000]],[2,4,8,60])
if __name__=='__main__':unittest.main()
