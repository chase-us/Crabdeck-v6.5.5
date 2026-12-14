# Crabdeck Claw Cloud City v6.6.3 — CloudWatch Composite Alarm + SNS Webhook
# Copyright (c) 2026 Christopher Clark, Fast Chase LLC | License: MIT OR Apache-2.0

resource "aws_sns_topic" "cloudwatch_repair_crew" {
  name              = "crabdeck-cloudwatch-repair-crew-${var.environment}"
  kms_master_key_id = aws_kms_key.crabdeck_cmk.id
}

resource "aws_sns_topic_subscription" "repair_webhook" {
  topic_arn = aws_sns_topic.cloudwatch_repair_crew.arn
  protocol  = "https"
  endpoint  = "https://cognitive.crabdeck.internal/api/webhooks/cloudwatch-alarm"
}

resource "aws_cloudwatch_metric_alarm" "ecs_memory_high" {
  alarm_name          = "crabdeck-ecs-memory-over-85"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "MemoryUtilization"
  namespace           = "AWS/ECS"
  period              = 60
  statistic           = "Average"
  threshold           = 85
  dimensions = {
    ClusterName = aws_ecs_cluster.crabdeck.name
  }
}

resource "aws_cloudwatch_metric_alarm" "alb_5xx_spike" {
  alarm_name          = "crabdeck-alb-5xx-over-5"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 1
  metric_name         = "HTTPCode_Target_5XX_Count"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  statistic           = "Sum"
  threshold           = 5
}

resource "aws_cloudwatch_composite_alarm" "crabdeck_critical_composite" {
  alarm_name        = "crabdeck-composite-memory-and-5xx"
  alarm_description = "Triggers Sentinel Repair Crew when ECS Memory > 85% AND ALB 5XX > 5"
  alarm_rule        = "ALARM(${aws_cloudwatch_metric_alarm.ecs_memory_high.alarm_name}) AND ALARM(${aws_cloudwatch_metric_alarm.alb_5xx_spike.alarm_name})"
  alarm_actions     = [aws_sns_topic.cloudwatch_repair_crew.arn]
}
