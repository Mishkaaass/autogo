# Phase 04B — AWS infrastructure foundation

**Status:** design and mocked plan only. No cloud resources, account, credentials, or public endpoint required. No changes to the running local application, secrets, database, Compose, or login screen.

## Run

```bash
bash scripts/cloud-lab.sh static  # Python standard library only
bash scripts/cloud-lab.sh verify  # Terraform >=1.7, downloads AWS provider
```

The second command runs in an isolated temporary workspace with a fresh HOME, no inherited cloud credentials, no backend, and the AWS provider replaced by a mock during both tests. Provider installation needs internet and disk space; it is not an AWS deployment. Keep `infra/aws/.terraform.lock.hcl` under version control after a successful run. No real plan/apply command is included. The built-in deployment guard also rejects the default configuration. This is a safety latch, not an AWS permission boundary.

Terraform JSON (`*.tf.json`) is the same Terraform resource configuration model as HCL (`*.tf`), using JSON syntax. The test file uses HCL. Separate files organize networking, data, runtime and outputs.

## Architecture

```
              No public access / no gateway / no deployed ECS tasks
                       VPC 10.42.0.0/16
       Availability zone a            Availability zone b
       app 10.42.10.0/24              app 10.42.11.0/24
       db  10.42.20.0/24              db  10.42.21.0/24

       future web task -> future API task -> RDS PostgreSQL
                  tcp/3000             tcp/5432
       ECR (web + api)     ECS cluster      CloudWatch log groups
```

- `network.tf.json`: two isolated app subnets, two isolated database subnets, no internet or NAT gateway, explicit route-table associations. Security-group flows allow only web to API and API to database. No workload uses the default security group.
- `database.tf.json`: PostgreSQL 16, encrypted storage, TLS required, private endpoint, managed master password, Multi-AZ, seven days of automated backups, final snapshot and deletion protections. The API must eventually use a separate restricted runtime identity, not the master password.
- `runtime.tf.json`: an empty ECS cluster, two immutable ECR repositories with scan-on-push, log groups with 30-day retention, and a narrowly scoped ECS execution role. No task definition, task role, service, or public listener is deployed. The execution role cannot read the database master secret.
- `versions.tf.json`: provider version constraint and default-off paid-deployment guard. The first successful verification resolves the exact provider version and checksums into a lock file.
- `tests/security.tftest.hcl`: a rejected-by-default mock plan, then positive mock plan with security assertions. These are not integration tests against AWS.

## Before a real deployment

1. Remove shared demo login and demo account seeding from the production build; use independent credentials and secure session cookies, HTTPS and correct WebSocket origin policy. The existing app still explicitly requires demo mode.
2. Add non-interactive schema migrations, bootstrap a least-privilege application DB role separately, use TLS with RDS certificate verification, and provision a runtime secret. A managed master password does not automatically create an application role.
3. Design private task networking (ECR API/DKR, S3, CloudWatch Logs and Secrets Manager endpoints or another controlled egress design), tasks/services, HTTPS ingress and a public-domain policy. The isolated subnets currently have no image-pull path and cannot run the application by themselves.
4. Configure a secured remote Terraform state backend, reviewed provider lockfile, short-lived CI identity, image digests, and deployment/rollback verification.
5. Review real region availability, AWS quotas, IAM, threat model, budget, backup restoration and load. The sample Multi-AZ DB, storage, secrets, logging, and future compute/endpoints can incur meaningful ongoing charges if deployed. ECR scan-on-push is not a replacement for CI vulnerability scanning.
6. Validate map tile usage and real payment/PII requirements before production. Demo payments are not commercial settlement.

The current local stack remains the working product. Phase 04C adds delivery automation; a public launch is a separate gated activity, not an automatic consequence of passing these tests.

## References

- https://developer.hashicorp.com/terraform/language/tests/mocking
- https://developer.hashicorp.com/terraform/language/syntax/json
- https://registry.terraform.io/providers/hashicorp/aws/latest/docs/resources/db_instance
