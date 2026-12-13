"""Small, versioned, deliberately PII-free business event contract."""
import json
from datetime import datetime
import re
TYPES = frozenset(('requested','accepted','en_route','in_service','completed','cancelled'))
TOPIC = 'autogo.booking.v1'
DLQ = 'autogo.booking.dlq.v1'

def encode(event_id, event_type, occurred_at):
    return json.dumps({'version':1,'event_id':str(event_id),'event_type':event_type,'occurred_at':occurred_at.isoformat()},separators=(',',':')).encode()

def decode(raw, key):
    if not isinstance(raw,bytes) or len(raw)>1024: raise ValueError('invalid_size')
    try:
        v=json.loads(raw)
        if not isinstance(v,dict) or set(v)!={'version','event_id','event_type','occurred_at'} or type(v['version']) is not int or v['version']!=1: raise ValueError('invalid_schema')
        eid=v['event_id']
        if not isinstance(eid,str) or not re.fullmatch(r'[1-9][0-9]{0,18}',eid) or int(eid)>2**63-1 or key!=eid.encode(): raise ValueError('invalid_key')
        if not isinstance(v['event_type'],str) or v['event_type'] not in TYPES: raise ValueError('invalid_type')
        ts=datetime.fromisoformat(v['occurred_at'])
        if ts.tzinfo is None: raise ValueError('invalid_time')
        return int(eid),v['event_type'],ts
    except (TypeError,KeyError,UnicodeError,ValueError,RecursionError,OverflowError) as exc: raise ValueError('invalid_contract') from exc

def delay(attempt): return min(60,2**min(6,max(0,attempt)))
