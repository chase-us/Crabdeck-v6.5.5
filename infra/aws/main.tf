# Crabdeck Claw Cloud City v6.6.3 — Core AWS Terraform Stack
# Copyright (c) 2026 Christopher Clark, Fast Chase LLC | License: MIT OR Apache-2.0

terraform {
  required_version = ">= 1.7.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.60"
    }
  }
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "environment" {
  type    = string
  default = "prod"
}

provider "aws" {
  region = var.aws_region
}

# 1. VPC & Private Subnets (Zero NAT Egress Architecture via PrivateLink)
resource "aws_vpc" "crabdeck" {
  cidr_block           = "10.48.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "crabdeck-city-${var.environment}-vpc" }
}

resource "aws_subnet" "private_a" {
  vpc_id            = aws_vpc.crabdeck.id
  cidr_block        = "10.48.10.0/24"
  availability_zone = "${var.aws_region}a"
  tags              = { Name = "crabdeck-private-a" }
}

resource "aws_subnet" "private_b" {
  vpc_id            = aws_vpc.crabdeck.id
  cidr_block        = "10.48.20.0/24"
  availability_zone = "${var.aws_region}b"
  tags              = { Name = "crabdeck-private-b" }
}

resource "aws_security_group" "ecs_tasks" {
  name   = "crabdeck-ecs-tasks-${var.environment}"
  vpc_id = aws_vpc.crabdeck.id
  ingress {
    from_port   = 8080
    to_port     = 8081
    protocol    = "tcp"
    cidr_blocks = ["10.48.0.0/16", "10.47.3.0/24"]
  }
  egress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["10.48.0.0/16"]
  }
}

# 2. VPC Interface Endpoints (PrivateLink) — Zero NAT Gateway Charges
locals {
  privatelink_services = [
    "secretsmanager",
    "ecr.api",
    "ecr.dkr",
    "logs",
    "monitoring"
  ]
}

resource "aws_vpc_endpoint" "interface" {
  for_each            = toset(local.privatelink_services)
  vpc_id              = aws_vpc.crabdeck.id
  service_name        = "com.amazonaws.${var.aws_region}.${each.value}"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = [aws_subnet.private_a.id, aws_subnet.private_b.id]
  security_group_ids  = [aws_security_group.ecs_tasks.id]
  private_dns_enabled = true
}

resource "aws_vpc_endpoint" "s3_gateway" {
  vpc_id            = aws_vpc.crabdeck.id
  service_name      = "com.amazonaws.${var.aws_region}.s3"
  vpc_endpoint_type = "Gateway"
}

# 3. Dedicated KMS CMK (Annual Rotation Enabled)
resource "aws_kms_key" "crabdeck_cmk" {
  description             = "Crabdeck Claw Cloud City v6.6.3 CMK for Parquet & Secrets"
  deletion_window_in_days = 14
  enable_key_rotation     = true
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "AllowECSKeyUse"
        Effect    = "Allow"
        Principal = { AWS = [aws_iam_role.ecs_task.arn, aws_iam_role.ecs_execution.arn] }
        Action    = ["kms:Decrypt", "kms:GenerateDataKey", "kms:DescribeKey"]
        Resource  = "*"
      }
    ]
  })
}

# 4. S3 Cold Parquet Archive & Secrets Buckets (KMS-Encrypted)
resource "aws_s3_bucket" "parquet_archive" {
  bucket_prefix = "crabdeck-city-${var.environment}-parquet-"
}

resource "aws_s3_bucket_server_side_encryption_configuration" "parquet_enc" {
  bucket = aws_s3_bucket.parquet_archive.id
  rule {
    apply_server_side_encryption_by_default {
      kms_master_key_id = aws_kms_key.crabdeck_cmk.arn
      sse_algorithm     = "aws:kms"
    }
  }
}

resource "aws_s3_bucket" "secrets_vault" {
  bucket_prefix = "crabdeck-city-${var.environment}-secrets-"
}

resource "aws_s3_bucket_server_side_encryption_configuration" "secrets_enc" {
  bucket = aws_s3_bucket.secrets_vault.id
  rule {
    apply_server_side_encryption_by_default {
      kms_master_key_id = aws_kms_key.crabdeck_cmk.arn
      sse_algorithm     = "aws:kms"
    }
  }
}

# 5. Amazon EFS + Access Point for Shared SQLite WAL & ChromaDB (/var/lib/crabdeck)
resource "aws_efs_file_system" "crabdeck_state" {
  creation_token = "crabdeck-wal-chroma-${var.environment}"
  encrypted      = true
  kms_key_id     = aws_kms_key.crabdeck_cmk.arn
  tags           = { Name = "crabdeck-shared-state" }
}

resource "aws_efs_access_point" "crabdeck_ap" {
  file_system_id = aws_efs_file_system.crabdeck_state.id
  posix_user {
    gid = 1000
    uid = 1000
  }
  root_directory {
    path = "/var/lib/crabdeck"
    creation_info {
      owner_gid   = 1000
      owner_uid   = 1000
      permissions = "0750"
    }
  }
}

# 6. Split ElastiCache Redis Planes (:6379 Control vs :6380 Telemetry)
resource "aws_elasticache_replication_group" "control_redis" {
  replication_group_id       = "crabdeck-control-6379"
  description                = "Crabdeck Control Plane Redis (:6379) - Epoch & SETNX locks"
  node_type                  = "cache.t4g.micro"
  num_cache_clusters         = 2
  port                       = 6379
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
}

resource "aws_elasticache_replication_group" "telemetry_redis" {
  replication_group_id       = "crabdeck-telemetry-6380"
  description                = "Crabdeck Telemetry Plane Redis (:6380) - bHive HUD stream"
  node_type                  = "cache.t4g.small"
  num_cache_clusters         = 2
  port                       = 6380
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
}

# 7. ECS Cluster & Fargate Task Definition with EFS Mount + 60s Parquet Sync Sidecar
resource "aws_ecs_cluster" "crabdeck" {
  name = "crabdeck-claw-cloud-city-${var.environment}"
}

resource "aws_ecs_task_definition" "crabdeck_city" {
  family                   = "crabdeck-city-core"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "2048"
  memory                   = "4096"
  execution_role_arn       = aws_iam_role.ecs_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  volume {
    name = "crabdeck_efs_state"
    efs_volume_configuration {
      file_system_id     = aws_efs_file_system.crabdeck_state.id
      transit_encryption = "ENABLED"
      authorization_config {
        access_point_id = aws_efs_access_point.crabdeck_ap.id
        iam             = "ENABLED"
      }
    }
  }

  container_definitions = jsonencode([
    {
      name      = "crabdeck-fastapi"
      image     = "crabdeck/city-backend:6.6.3"
      essential = true
      portMappings = [
        { containerPort = 8080, protocol = "tcp" },
        { containerPort = 8081, protocol = "tcp" }
      ]
      environment = [
        { name = "CRABDECK_SAAS", value = "0" },
        { name = "CRABDECK_LEGACY_BILLING", value = "0" },
        { name = "CRABDECK_LLM_MODEL", value = "gemini-4-hydrogen" },
        { name = "CRABDECK_SQLITE_PATH", value = "/var/lib/crabdeck/crabdeck.db" }
      ]
      mountPoints = [
        { sourceVolume = "crabdeck_efs_state", containerPath = "/var/lib/crabdeck", readOnly = false }
      ]
    },
    {
      name      = "parquet-zstd-sync"
      image     = "crabdeck/parquet-exporter:6.6.3"
      essential = false
      environment = [
        { name = "SYNC_INTERVAL_SECONDS", value = "60" },
        { name = "S3_PARQUET_BUCKET", value = aws_s3_bucket.parquet_archive.bucket }
      ]
      mountPoints = [
        { sourceVolume = "crabdeck_efs_state", containerPath = "/var/lib/crabdeck", readOnly = true }
      ]
    }
  ])
}

# 8. AWS EventBridge Scheduler (1-Minute Deterministic Cron -> /api/city/tick)
resource "aws_scheduler_schedule" "city_minute_tick" {
  name                = "crabdeck-city-1min-tick-${var.environment}"
  schedule_expression = "rate(1 minute)"
  flexible_time_window {
    mode = "OFF"
  }
  target {
    arn      = "arn:aws:events:${var.aws_region}::api-destination/crabdeck-city-tick"
    role_arn = aws_iam_role.ecs_execution.arn
    input = jsonencode({
      node_id        = "aws-eventbridge-scheduler"
      epoch          = 1
      max_concurrent = 4
    })
  }
}
