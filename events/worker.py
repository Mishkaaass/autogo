"""Optional local event transport. At least once; durable receipt before offset commit."""
import sys,time,signal,json,logging
from pathlib import Path
from contract import TOPIC,DLQ,encode,decode,delay
import psycopg
from confluent_kafka import Producer,Consumer,KafkaException,KafkaError
from confluent_kafka.admin import AdminClient,NewTopic
BROKER='kafka:9092'
STOP=False
LOG=logging.getLogger('autogo.events')
def stop(*_):
    global STOP
    STOP=True

def connect():
    return psycopg.connect(host='db',dbname='autogo',user='autogo_event_worker',password=Path('/run/secrets/event_password').read_text().strip(),connect_timeout=5,autocommit=True,options='-c statement_timeout=5000 -c lock_timeout=3000')

def producer():return Producer({'bootstrap.servers':BROKER,'enable.idempotence':True,'acks':'all','delivery.timeout.ms':8000,'socket.timeout.ms':4000})
def publish(p,topic,key,payload):
    results=[]
    p.produce(topic,key=key,value=payload,on_delivery=lambda err,msg:results.append(err))
    if p.flush(10)!=0 or results!=[None]:raise RuntimeError('broker_ack_failed')

def topics():
    a=AdminClient({'bootstrap.servers':BROKER,'socket.timeout.ms':5000})
    for f in a.create_topics([NewTopic(TOPIC,3,1),NewTopic(DLQ,3,1)],request_timeout=15).values():
        try:f.result(20)
        except KafkaException as e:
            if e.args[0].code()!=KafkaError.TOPIC_ALREADY_EXISTS:raise
    print('PASS Kafka topics ready',flush=True)

def heartbeat(c,name):c.execute('INSERT INTO kafka_worker_status(worker,last_seen) VALUES(%s,now()) ON CONFLICT(worker) DO UPDATE SET last_seen=now()',(name,))

def relay(c):
    if not c.execute('SELECT pg_try_advisory_lock(783910423)').fetchone()[0]:raise RuntimeError('relay_already_running')
    p=producer()
    while not STOP:
        p.list_topics(topic=TOPIC,timeout=5)
        heartbeat(c,'relay')
        rows=c.execute('SELECT o.event_id,o.event_type,o.occurred_at,coalesce(d.attempts,0) FROM service_outbox o LEFT JOIN kafka_delivery d USING(event_id) WHERE d.published_at IS NULL AND (d.retry_at IS NULL OR d.retry_at<=now()) ORDER BY o.event_id LIMIT 10').fetchall()
        for eid,kind,ts,attempt in rows:
            if STOP:break
            try:publish(p,TOPIC,str(eid).encode(),encode(eid,kind,ts))
            except (RuntimeError,KafkaException,BufferError):
                c.execute("INSERT INTO kafka_delivery(event_id,attempts,retry_at,error_code) VALUES(%s,1,now()+%s*interval '1 second','broker_ack_failed') ON CONFLICT(event_id) DO UPDATE SET attempts=kafka_delivery.attempts+1,retry_at=excluded.retry_at,error_code=excluded.error_code",(eid,delay(attempt+1)))
                LOG.warning('relay publish failed; bounded backoff');break
            c.execute('INSERT INTO kafka_delivery(event_id,published_at) VALUES(%s,now()) ON CONFLICT(event_id) DO UPDATE SET published_at=now(),error_code=NULL',(eid,))
        time.sleep(1)

def consume(c,group):
    p=producer();consumer=Consumer({'bootstrap.servers':BROKER,'group.id':'autogo-'+group+'-v1','auto.offset.reset':'earliest','enable.auto.commit':False,'enable.auto.offset.store':False,'max.poll.interval.ms':120000})
    consumer.subscribe([TOPIC]);last=0
    try:
        while not STOP:
            if time.monotonic()-last>=5:
                consumer.list_topics(topic=TOPIC,timeout=5);heartbeat(c,group);last=time.monotonic()
            m=consumer.poll(1)
            if m is None:continue
            if m.error():raise KafkaException(m.error())
            try:
                eid,kind,ts=decode(m.value(),m.key())
                row=c.execute('SELECT event_type,occurred_at FROM service_outbox WHERE event_id=%s',(eid,)).fetchone()
                if row!=(kind,ts):raise ValueError('source_mismatch')
            except ValueError:
                exists=c.execute('SELECT 1 FROM kafka_dead_letters WHERE consumer=%s AND partition_id=%s AND broker_offset=%s',(group,m.partition(),m.offset())).fetchone()
                if not exists:
                    meta={'consumer':group,'partition':m.partition(),'offset':m.offset(),'reason':'invalid_contract_or_source'}
                    publish(p,DLQ,f'{group}:{m.partition()}:{m.offset()}'.encode(),json.dumps(meta).encode())
                    c.execute('INSERT INTO kafka_dead_letters(consumer,partition_id,broker_offset,reason) VALUES(%s,%s,%s,%s) ON CONFLICT DO NOTHING',(group,m.partition(),m.offset(),'invalid_contract_or_source'))
            else:
                c.execute('INSERT INTO kafka_receipts(consumer,event_id,partition_id,broker_offset) VALUES(%s,%s,%s,%s) ON CONFLICT(consumer,event_id) DO NOTHING',(group,eid,m.partition(),m.offset()))
            # autocommit above is synchronous; never acknowledge an uncommitted DB write.
            offsets=consumer.commit(message=m,asynchronous=False)
            if offsets and any(o.error is not None for o in offsets):raise RuntimeError('offset_commit_failed')
    finally:consumer.close()

def main():
    logging.basicConfig(level=logging.INFO,format='%(asctime)s %(levelname)s %(message)s')
    signal.signal(signal.SIGTERM,stop);signal.signal(signal.SIGINT,stop)
    name=sys.argv[1]
    if name=='topics':topics();return
    if name not in ('relay','audit','analytics'):raise SystemExit('Unknown worker')
    try:
        with connect() as c:
            if name=='relay':relay(c)
            else:consume(c,name)
    except Exception as exc:
        # Never log arbitrary broker messages, connection strings or payloads.
        LOG.error('worker=%s failure=%s; unacknowledged events will be retried',name,type(exc).__name__)
        sys.exit(1)
if __name__=='__main__':main()
