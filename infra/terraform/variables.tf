variable "aws_region" {
  description = "AWS region for ECS Fargate, ALB, and ECR resources."
  type        = string
  default     = "ap-southeast-2"
}

variable "app_name" {
  description = "Application name prefix used across AWS resources."
  type        = string
  default     = "paper2colab"
}

variable "image_tag" {
  description = "Docker image tag deployed to ECS Fargate."
  type        = string
  default     = "latest"
}

variable "container_port" {
  description = "Container port exposed by Next.js standalone server."
  type        = number
  default     = 3000
}

variable "task_cpu" {
  description = "Fargate task CPU units (512 = 0.5 vCPU)."
  type        = string
  default     = "512"
}

variable "task_memory" {
  description = "Fargate task memory in MiB."
  type        = string
  default     = "1024"
}

variable "desired_count" {
  description = "Desired number of running Fargate tasks."
  type        = number
  default     = 1
}
