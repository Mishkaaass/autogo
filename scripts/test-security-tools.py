#!/usr/bin/env python3
"""Offline tests for the security gate. No real Docker/API operations."""
import importlib.util, os, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
sys.dont_write_bytecode=True
root=Path(__file__).resolve().parent

def load(name,file):
    spec=importlib.util.spec_from_file_location(name,root/file)
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
check=load('security_check','security-check.py')
scan=load('security_scan','security-scan.py')

class GateTests(unittest.TestCase):
    def test_port_policy(self):
        self.assertTrue(check.exposed_ports_ok('web',{'8080/tcp':[{'HostIp':'127.0.0.1'}]}))
        self.assertFalse(check.exposed_ports_ok('web',{'8080/tcp':[{'HostIp':'0.0.0.0'}]}))
        self.assertFalse(check.exposed_ports_ok('db',{'5432/tcp':[{'HostIp':'127.0.0.1'}]}))
        self.assertTrue(check.exposed_ports_ok('db',{'5432/tcp':None}))
    def test_mount_policy(self):
        self.assertTrue(check.mounts_ok([{'Source':'/var/lib/docker/volumes/a/_data','Destination':'/var/lib/postgresql/data'}]))
        self.assertFalse(check.mounts_ok([{'Source':'/var/run/docker.sock','Destination':'/tmp/socket'}]))
        self.assertFalse(check.mounts_ok([{'Source':'/proc/1','Destination':'/tmp/process'}]))
    def test_private_file(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'secret';p.write_text('fixture');p.chmod(0o600);self.assertTrue(check.private_file(p))
            p.chmod(0o644);self.assertFalse(check.private_file(p));p.chmod(0o600)
            link=Path(d)/'link';link.symlink_to(p);self.assertFalse(check.private_file(link))
    def test_scan_policy(self):
        counts,found=scan.classify({'Results':[{'Vulnerabilities':[{'Severity':'CRITICAL','FixedVersion':''},{'Severity':'HIGH','FixedVersion':'1.2'},{'Severity':'HIGH','FixedVersion':''},{'Severity':'MEDIUM','FixedVersion':'1.2'}]}]})
        self.assertEqual(counts,{'critical':1,'fixable_high':1,'unfixed_high':1});self.assertEqual(len(found),3)
    def test_scan_no_vulnerabilities(self):
        counts,_=scan.classify({'Results':[{'Vulnerabilities':None}]});self.assertEqual(sum(counts.values()),0)
    def test_missing_report_rejected(self):
        for r in ({},{'Results':[]}):
            with self.assertRaises(ValueError):scan.classify(r)
    def test_container_inventory(self):
        first, second = 'a' * 12, 'b' * 12
        with patch.object(check,'run',return_value=f'{first}\tapi\n{second}\tdb'):
            self.assertEqual(check.list_containers(['docker'],'autogo'),{'api':first,'db':second})
    def test_duplicate_service_rejected(self):
        first, second = 'a' * 12, 'b' * 12
        with patch.object(check,'run',return_value=f'{first}\tapi\n{second}\tapi'):
            with self.assertRaises(RuntimeError):check.list_containers(['docker'],'autogo')
    def test_readonly_catalog_queries(self):
        seen=[]
        def run(args,timeout=20):
            sql=args[-1];seen.append(sql)
            import re
            return '\n'.join(x+'|true' for x in re.findall(r"SELECT '([^']+)',",sql))
        c=check.Checks()
        with patch.object(check,'run',side_effect=run):check.db_checks(c,['docker'],'fixture',True)
        self.assertEqual(c.failed,0);self.assertEqual(c.passed,21)
        self.assertTrue(seen[0].startswith('SELECT '));self.assertIn('has_any_column_privilege',seen[0]);self.assertNotIn('SELECT password_hash',seen[0])

if __name__=='__main__':unittest.main(verbosity=2)
