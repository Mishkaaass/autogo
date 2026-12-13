# Replaces the AWS provider for every run. No AWS calls or resources.
mock_provider "aws" {}

run "reject_unapproved_cloud" {
  command         = plan
  expect_failures = [terraform_data.paid_deployment_guard]
}

run "private_cloud_foundation" {
  command = plan

  variables {
    confirm_paid_deployment = true
  }

  assert {
    condition     = length(aws_subnet.app) == 2 && length(aws_subnet.db) == 2
    error_message = "Use two isolated app subnets and two isolated database subnets."
  }
  assert {
    condition = alltrue(concat(
      [for s in aws_subnet.app : !s.map_public_ip_on_launch],
      [for s in aws_subnet.db : !s.map_public_ip_on_launch]
    ))
    error_message = "Subnets must not auto-assign public IPv4 addresses."
  }
  assert {
    condition     = length(toset([for s in aws_subnet.db : s.availability_zone])) == 2
    error_message = "The database subnet group must span two availability zones."
  }
  assert {
    condition     = !aws_db_instance.main.publicly_accessible && aws_db_instance.main.storage_encrypted && aws_db_instance.main.multi_az
    error_message = "Database must be private, encrypted and configured for Multi-AZ."
  }
  assert {
    condition     = aws_db_instance.main.manage_master_user_password && aws_db_instance.main.backup_retention_period >= 7 && aws_db_instance.main.deletion_protection && !aws_db_instance.main.skip_final_snapshot
    error_message = "Use managed credentials, backups, deletion protection and a final snapshot."
  }
  assert {
    condition     = alltrue([for p in aws_db_parameter_group.postgres.parameter : p.name == "rds.force_ssl" && p.value == "1"]) && length(aws_db_parameter_group.postgres.parameter) == 1
    error_message = "Require TLS for PostgreSQL."
  }
  assert {
    condition     = aws_vpc_security_group_ingress_rule.web_to_api.from_port == 3000 && aws_vpc_security_group_ingress_rule.web_to_api.to_port == 3000 && aws_vpc_security_group_ingress_rule.api_to_db.from_port == 5432 && aws_vpc_security_group_ingress_rule.api_to_db.to_port == 5432
    error_message = "Only the intended internal application and database ports are allowed."
  }
  assert {
    condition     = length(aws_ecr_repository.app) == 2 && alltrue([for r in aws_ecr_repository.app : r.image_tag_mutability == "IMMUTABLE" && !r.force_delete])
    error_message = "Protect both image repositories from mutable tags and forced deletion."
  }
  assert {
    condition     = alltrue([for g in aws_cloudwatch_log_group.app : g.retention_in_days == 30])
    error_message = "Application logs require explicit retention."
  }
}
