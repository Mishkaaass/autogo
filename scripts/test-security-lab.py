#!/usr/bin/env python3
import importlib.util, io, json, sys, tarfile, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
sys.dont_write_bytecode=True
ROOT=Path(__file__).resolve().parent.parent

def load(name,file):
    spec=importlib.util.spec_from_file_location(name,ROOT/'scripts'/file)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
lab=load('lab','security-lab.py');scan=lab.scan;stage=load('stage','security-stage.py')

class LabTests(unittest.TestCase):
    def test_isolation_fixtures_and_safe_diagnostics(self):
        sql,runner=lab.isolation_fixtures()
        self.assertIn(b'second-customer@fixture.invalid',sql)
        self.assertIn(b'unapproved-partner@fixture.invalid',sql)
        prefix=b'Object.assign(process.env,'
        self.assertTrue(runner.startswith(prefix))
        values=json.loads(runner[len(prefix):runner.index(b'); await import')])
        self.assertEqual(len(values),2);self.assertEqual(len(set(values.values())),2)
        self.assertTrue(all(len(x)==48 for x in values.values()))
        self.assertFalse(any(x.encode() in sql for x in values.values()))
        wrapper=load('ci_wrapper','ci-private-run.py')
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'log';ok='AUTOGO_FIXTURE_FAILURE check=42 line=81 actual=403 expected=404 kind=assertion'
            p.write_text('private diagnostic text\n'+ok+'\nAUTOGO_TEST_PHASE portable-api\nAUTOGO_TEST_PHASE arbitrary\n'+ok+' extra text\n')
            self.assertEqual(wrapper.safe_diagnostics(p),[ok,'AUTOGO_TEST_PHASE portable-api'])
    def test_snapshot_no_private_files(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)/'root';dst=Path(d)/'snapshot';root.mkdir();dst.mkdir();(root/'api').mkdir()
            for i in range(24):(root/'api'/f'file{i}.ts').write_text('export {};')
            for name in ('.env','secret.pem','data.dump'):(root/name).write_text('must-not-copy')
            (root/'api'/'secret.ts').symlink_to(root/'.env')
            (root/'node_modules').mkdir();(root/'node_modules'/'x.js').write_text('skip')
            with patch.object(lab,'ROOT',root):lab.snapshot(dst)
            self.assertEqual(len(list(dst.rglob('*.ts'))),24);self.assertFalse((dst/'.env').exists());self.assertFalse((dst/'api'/'secret.ts').exists());self.assertFalse((dst/'node_modules').exists())
    def test_candidate_preserves_user(self):
        tag='autogo-sec-123456789a-grafana:base'
        self.assertIn('RUN apk upgrade --no-cache',stage.dockerfile(tag,'grafana','472:0'))
        self.assertTrue(stage.dockerfile(tag,'grafana','472:0').endswith('USER 472:0\n'))
        self.assertIn('apt-get upgrade -y',stage.dockerfile('autogo-sec-123456789a-osrm:base','osrm','65534'))
        for base,user in [('other:latest','root'),(tag,'root\nRUN fake')]:
            with self.assertRaises(ValueError):stage.dockerfile(base,'grafana',user)
    def test_native_archive_and_missing_layers(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'image.tar';image='sha256:'+'a'*64
            for complete in (True,False):
                def fake(args,timeout=0,stdout=None):
                    self.assertEqual(args[-1],image);self.assertIn('save',args)
                    with tarfile.open(fileobj=stdout,mode='w') as t:
                        payloads={'manifest.json':json.dumps([{'Config':'config.json','Layers':['layer.tar']}]).encode(),'config.json':b'{}'}
                        if complete:payloads['layer.tar']=b'fixture'
                        for k,v in payloads.items():
                            m=tarfile.TarInfo(k);m.size=len(v);t.addfile(m,io.BytesIO(v))
                with patch.object(scan.check,'run',return_value='linux/amd64'),patch.object(scan,'call',side_effect=fake):
                    if complete:scan.export_image(['docker'],image,p)
                    else:
                        with self.assertRaises(ValueError):scan.export_image(['docker'],image,p)
    def test_blocking_vulnerability_policy_unchanged(self):
        c,_=scan.classify({'Results':[{'Vulnerabilities':[{'Severity':'CRITICAL'},{'Severity':'HIGH','FixedVersion':'1.1'},{'Severity':'HIGH'}]}]})
        self.assertEqual(c,{'critical':1,'fixable_high':1,'unfixed_high':1})
    def test_isolated_compose_source(self):
        s=(ROOT/'security/compose.lab.yaml').read_text()
        self.assertNotIn('ports:',s);self.assertNotIn('external:',s);self.assertNotIn('docker.sock',s);self.assertEqual(s.count('internal: true'),2)
    def test_security_gate_keeps_no_deploy_on_failure(self):
        s=(ROOT/'scripts/sre.sh').read_text();self.assertLess(s.index('--candidate "api=$candidate_api"'),s.index('===== Replace API and reload reverse proxy'));self.assertIn('BLOCKED: app candidate scan',s)
    def test_runtime_minimal_images(self):
        api=(ROOT/'api/Dockerfile').read_text();web=(ROOT/'web/Dockerfile').read_text()
        self.assertIn('\nENV NODE_ENV=production\n',api)
        self.assertNotIn('/*ENV',api)
        self.assertIn('COPY --from=build /usr/local/bin/node /usr/local/bin/node',api)
        self.assertIn('FROM debian:trixie-slim@sha256:',api)
        self.assertIn("'nginx>=1.28.3-r8'",web)
        self.assertIn('USER nginx',web)
    def test_db_candidate_guard(self):
        text=stage.dockerfile('autogo-sec-123456789a-db:base','db','',True)
        self.assertIn('apk add --no-cache su-exec',text)
        self.assertIn('su-exec postgres id -u',text)
        self.assertIn('docker-ensure-initdb.sh',text)
        with self.assertRaises(ValueError):stage.dockerfile('autogo-sec-123456789a-grafana:base','grafana','472',True)
    def test_api_only_does_not_pull_zap(self):
        with tempfile.TemporaryDirectory() as d,patch.object(lab,'ROOT',Path(d)):
            for name in ('api','web'):
                (Path(d)/name).mkdir();(Path(d)/name/'package-lock.json').write_text('{}')
            with patch.object(lab,'pull') as pull,patch.object(lab,'local_build',side_effect=RuntimeError('fixture stop')):
                with self.assertRaises(RuntimeError):lab.run_lab(['docker'],Path(d),api_only=True)
                pull.assert_not_called()
    def test_rollback_pinned_before_build(self):
        text=(ROOT/'scripts/sre.sh').read_text()
        self.assertLess(text.index('image tag "$old_id" "$rollback_api"'),text.index('build api web'))
        self.assertIn('old running image is not available for rollback',text)
    def test_gitleaks_exit_status_and_metadata_only(self):
        from types import SimpleNamespace
        with tempfile.TemporaryDirectory() as d:
            state=Path(d)
            def fake(cmd,**kw):
                report=state/'gitleaks-source'/'findings.json'
                report.write_text(json.dumps([{'File':'api/example.ts','StartLine':4,'RuleID':'test','Secret':'not-for-output'}]))
                self.assertIn('--exit-code=23',cmd)
                return SimpleNamespace(returncode=23)
            with patch.object(lab.subprocess,'run',side_effect=fake),patch('builtins.print') as out:
                self.assertFalse(lab.gitleaks_scan(['docker','run'],'fixture',state,'dir',state))
                text=str(out.call_args_list)
                self.assertIn('api/example.ts',text);self.assertNotIn('not-for-output',text)
    def test_missing_runtime_image_does_not_abort_other_scans(self):
        from types import SimpleNamespace
        import subprocess
        with tempfile.TemporaryDirectory() as d:
            state=Path(d);a='sha256:'+'a'*64;b='sha256:'+'b'*64
            scanned=[]
            def fake_run(cmd,**kw):
                if cmd[-1]==a:
                    kw['stderr'].write(b'missing image')
                    raise subprocess.CalledProcessError(1,cmd)
                return SimpleNamespace(stdout=b'1')
            def fake_call(cmd,**kw):
                if 'image.tar' in ' '.join(cmd) and 'trivy' in ' '.join(cmd):
                    scanned.append('ok');kw['stdout'].write(b'{"Results":[{"Vulnerabilities":[]}]}')
            with patch.object(scan.subprocess,'run',side_effect=fake_run),patch.object(scan,'call',side_effect=fake_call),patch.object(scan,'export_image'),patch.object(scan.shutil,'disk_usage',return_value=SimpleNamespace(free=10**10)):
                self.assertEqual(scan.scan_images(['docker'],{a:['missing'],b:['working']},state),1)
            self.assertEqual(scanned,['ok'])
            self.assertTrue(any(state.glob('scan-*/missing.error.txt')))
if __name__=='__main__':unittest.main(verbosity=2)
