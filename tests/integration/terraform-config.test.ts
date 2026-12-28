import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("v3 Task 7: Terraform AWS ECS Fargate Configuration", () => {
  const tfDir = path.join(process.cwd(), "infra", "terraform");

  it("backend.tf configures encrypted S3 remote state with native lockfile", () => {
    const backend = fs.readFileSync(path.join(tfDir, "backend.tf"), "utf-8");
    expect(backend).toContain('backend "s3"');
    expect(backend).toContain("encrypt");
    expect(backend).toContain("use_lockfile = true");
  });

  it("main.tf provisions ECR, VPC/subnets, security groups, ALB (/api/health), CloudWatch logs, IAM role, and ECS Fargate", () => {
    const main = fs.readFileSync(path.join(tfDir, "main.tf"), "utf-8");
    expect(main).toContain('resource "aws_ecr_repository"');
    expect(main).toContain('resource "aws_vpc"');
    expect(main).toContain('resource "aws_subnet"');
    expect(main).toContain('resource "aws_security_group"');
    expect(main).toContain('resource "aws_lb"');
    expect(main).toContain('resource "aws_lb_target_group"');
    expect(main).toContain('path                = "/api/health"');
    expect(main).toContain('resource "aws_cloudwatch_log_group"');
    expect(main).toContain('resource "aws_iam_role"');
    expect(main).toContain('resource "aws_ecs_cluster"');
    expect(main).toContain('resource "aws_ecs_task_definition"');
    expect(main).toContain('resource "aws_ecs_service"');
  });

  it("variables.tf and outputs.tf expose region, image tag, ALB DNS, ECR URL, cluster, and service names", () => {
    const variables = fs.readFileSync(path.join(tfDir, "variables.tf"), "utf-8");
    const outputs = fs.readFileSync(path.join(tfDir, "outputs.tf"), "utf-8");

    expect(variables).toContain('variable "aws_region"');
    expect(variables).toContain('variable "image_tag"');
    expect(outputs).toContain('output "alb_dns_name"');
    expect(outputs).toContain('output "ecr_repository_url"');
    expect(outputs).toContain('output "ecs_cluster_name"');
    expect(outputs).toContain('output "ecs_service_name"');
  });
});

