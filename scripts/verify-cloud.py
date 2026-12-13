#!/usr/bin/env python3
"""Offline checks of the Terraform source, not a substitute for Terraform validate/test."""
import ipaddress
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'infra/aws'
FILES = ['versions.tf.json', 'network.tf.json', 'database.tf.json', 'runtime.tf.json', 'outputs.tf.json']
DOCS = {f: json.loads((ROOT/f).read_text()) for f in FILES}
RES = {}
for doc in DOCS.values():
    for kind, resources in doc.get('resource', {}).items():
        for name, config in resources.items():
            if (kind, name) in RES:
                raise ValueError(f'Duplicate resource: {kind}.{name}')
            RES[kind, name] = config

def get(kind, name): return RES[kind, name]

class CloudPolicy(unittest.TestCase):
    def test_guard(self):
        self.assertFalse(DOCS['versions.tf.json']['variable']['confirm_paid_deployment']['default'])
        self.assertEqual(get('terraform_data','paid_deployment_guard')['lifecycle']['precondition']['condition'], '${var.confirm_paid_deployment}')
        for kind, name in [('aws_vpc','main'),('aws_ecr_repository','app'),('aws_ecs_cluster','main'),('aws_cloudwatch_log_group','app'),('aws_iam_role','execution'),('aws_db_parameter_group','postgres')]:
            self.assertIn('terraform_data.paid_deployment_guard',get(kind,name)['depends_on'])

    def test_isolated_network(self):
        allowed = {'terraform_data','aws_vpc','aws_subnet','aws_route_table','aws_route_table_association','aws_security_group','aws_default_security_group','aws_vpc_security_group_ingress_rule','aws_vpc_security_group_egress_rule','aws_db_subnet_group','aws_db_parameter_group','aws_db_instance','aws_ecr_repository','aws_ecs_cluster','aws_cloudwatch_log_group','aws_iam_role','aws_iam_role_policy'}
        self.assertEqual({k for k,n in RES},allowed)
        for layer in ('app','db'):
            subnet=get('aws_subnet',layer)
            self.assertFalse(subnet['map_public_ip_on_launch'])
            self.assertEqual(subnet['for_each'],'${local.zones}')
            self.assertFalse(get('aws_route_table',layer).get('route'))
            self.assertEqual(get('aws_route_table_association',layer)['route_table_id'],f'${{aws_route_table.{layer}.id}}')
        default=get('aws_default_security_group','closed')
        self.assertEqual(default['ingress'],[])
        self.assertEqual(default['egress'],[])

    def test_subnet_ranges(self):
        zones=DOCS['versions.tf.json']['locals']['zones']
        self.assertEqual(set(zones),{'a','b'})
        self.assertEqual(len({z['az'] for z in zones.values()}),2)
        vpc=ipaddress.ip_network(get('aws_vpc','main')['cidr_block'])
        subnets=[ipaddress.ip_network(z[k]) for z in zones.values() for k in ('app_cidr','db_cidr')]
        self.assertTrue(all(s.subnet_of(vpc) for s in subnets))
        self.assertFalse(any(a.overlaps(b) for i,a in enumerate(subnets) for b in subnets[i+1:]))

    def test_only_expected_network_flows(self):
        for role in ('web','api','db'):
            self.assertFalse(get('aws_security_group',role).get('ingress'))
            self.assertFalse(get('aws_security_group',role).get('egress'))
        for direction in ('ingress','egress'):
            kind=f'aws_vpc_security_group_{direction}_rule'
            self.assertEqual({n for k,n in RES if k==kind},{'web_to_api','api_to_db'})
            for src,dst,port in [('web','api',3000),('api','db',5432)]:
                rule=get(kind,f'{src}_to_{dst}')
                owner,peer=(dst,src) if direction=='ingress' else (src,dst)
                self.assertEqual(rule['security_group_id'],f'${{aws_security_group.{owner}.id}}')
                self.assertEqual(rule['referenced_security_group_id'],f'${{aws_security_group.{peer}.id}}')
                self.assertEqual((rule['ip_protocol'],rule['from_port'],rule['to_port']),('tcp',port,port))
                self.assertFalse(set(rule)&{'cidr_ipv4','cidr_ipv6','prefix_list_id'})

    def test_database_protection(self):
        db=get('aws_db_instance','main')
        for key in ('storage_encrypted','multi_az','manage_master_user_password','deletion_protection'):
            self.assertTrue(db[key])
        for key in ('publicly_accessible','skip_final_snapshot','delete_automated_backups'):
            self.assertFalse(db[key])
        self.assertGreaterEqual(db['backup_retention_period'],7)
        self.assertTrue(db['lifecycle']['prevent_destroy'])
        self.assertNotIn('password',db)
        self.assertNotIn('password_wo',db)
        self.assertEqual(db['vpc_security_group_ids'],['${aws_security_group.db.id}'])
        self.assertEqual(db['db_subnet_group_name'],'${aws_db_subnet_group.private.name}')
        self.assertEqual(get('aws_db_subnet_group','private')['subnet_ids'],'${[for s in aws_subnet.db : s.id]}')
        self.assertEqual(get('aws_db_parameter_group','postgres')['parameter'][0]['value'],'1')

    def test_registry_and_logs(self):
        repo=get('aws_ecr_repository','app')
        self.assertEqual(repo['image_tag_mutability'],'IMMUTABLE')
        self.assertFalse(repo['force_delete'])
        self.assertTrue(repo['image_scanning_configuration']['scan_on_push'])
        self.assertEqual(repo['encryption_configuration']['encryption_type'],'AES256')
        self.assertEqual(get('aws_cloudwatch_log_group','app')['retention_in_days'],30)

    def test_execution_role_scope(self):
        trust=get('aws_iam_role','execution')['assume_role_policy']
        policy=get('aws_iam_role_policy','execution')['policy']
        self.assertIn('ecs-tasks.amazonaws.com',trust)
        self.assertIn('aws:SourceAccount',trust)
        self.assertIn('aws:SourceArn',trust)
        for denied in ('secretsmanager:', 'iam:', 'ecr:*', 'logs:*', 'rds:', 'AdministratorAccess'):
            self.assertNotIn(denied,policy)
        self.assertIn('aws_ecr_repository.app',policy)
        self.assertIn('aws_cloudwatch_log_group.app',policy)
        self.assertEqual(policy.count('Resource = "*"'),1)

    def test_mock_only(self):
        test=(ROOT/'tests/security.tftest.hcl').read_text()
        self.assertEqual(test.count('mock_provider "aws" {}'),1)
        self.assertEqual(test.count('command'),2)
        self.assertEqual(test.count('= plan'),2)
        self.assertNotIn('command = apply',test)
        self.assertNotIn('module {',test)
        self.assertNotIn('providers =',test)
        for output in DOCS['outputs.tf.json']['output']:
            self.assertFalse(any(x in output for x in ('password','secret','token')))
        self.assertNotIn('backend',DOCS['versions.tf.json']['terraform'])

if __name__ == '__main__': unittest.main(verbosity=2)
