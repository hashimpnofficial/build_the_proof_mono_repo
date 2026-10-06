#!/usr/bin/env python3
"""Generate the uploadable CloudFormation JSON with bootstrap embedded."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def ref(name):
    return {"Ref": name}


def sub(value):
    return {"Fn::Sub": value}


def att(name, attribute):
    return {"Fn::GetAtt": [name, attribute]}


def resource(kind, properties, **extra):
    return {"Type": kind, "Properties": properties, **extra}


def statement(actions, resources, **extra):
    return {"Effect": "Allow", "Action": actions, "Resource": resources, **extra}


def build():
    parameters = {
        "GitHubOwner": {"Type": "String", "AllowedPattern": "[A-Za-z0-9-]+", "Description": "GitHub organization or username"},
        "GitHubRepository": {"Type": "String", "AllowedPattern": "[A-Za-z0-9_.-]+", "Description": "Monorepo name"},
        "AlertEmail": {"Type": "String", "AllowedPattern": "[^ @]+@[^ @]+\\.[^ @]+"},
        "AgeRecipient": {"Type": "String", "AllowedPattern": "age1[0-9a-z]{58}", "Description": "age PUBLIC recipient; never enter the private recovery key"},
        "InstanceType": {"Type": "String", "Default": "t3.large", "AllowedValues": ["t3.large", "t3.xlarge"]},
        "UbuntuAmi": {"Type": "AWS::SSM::Parameter::Value<AWS::EC2::Image::Id>", "Default": "/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id"},
        "ExistingGitHubOidcProviderArn": {"Type": "String", "Default": "", "Description": "If GitHub OIDC already exists in this AWS account, enter its ARN"},
    }
    resources = {}
    resources["Vpc"] = resource("AWS::EC2::VPC", {"CidrBlock": "10.42.0.0/16", "EnableDnsSupport": True, "EnableDnsHostnames": True})
    resources["InternetGateway"] = resource("AWS::EC2::InternetGateway", {})
    resources["GatewayAttachment"] = resource("AWS::EC2::VPCGatewayAttachment", {"VpcId": ref("Vpc"), "InternetGatewayId": ref("InternetGateway")})
    resources["Subnet"] = resource("AWS::EC2::Subnet", {"VpcId": ref("Vpc"), "CidrBlock": "10.42.1.0/24", "MapPublicIpOnLaunch": True,
                                                             "AvailabilityZone": {"Fn::Select": [0, {"Fn::GetAZs": ""}]}})
    resources["RouteTable"] = resource("AWS::EC2::RouteTable", {"VpcId": ref("Vpc")})
    resources["InternetRoute"] = resource("AWS::EC2::Route", {"RouteTableId": ref("RouteTable"), "DestinationCidrBlock": "0.0.0.0/0", "GatewayId": ref("InternetGateway")}, DependsOn="GatewayAttachment")
    resources["SubnetRoute"] = resource("AWS::EC2::SubnetRouteTableAssociation", {"SubnetId": ref("Subnet"), "RouteTableId": ref("RouteTable")})
    resources["SecurityGroup"] = resource("AWS::EC2::SecurityGroup", {"GroupDescription": "Public HTTP/HTTPS only; administration through SSM", "VpcId": ref("Vpc"),
        "SecurityGroupIngress": [{"IpProtocol": protocol, "FromPort": port, "ToPort": port, "CidrIp": "0.0.0.0/0"} for protocol, port in [("tcp", 80), ("tcp", 443), ("udp", 443)]]})
    resources["Alerts"] = resource("AWS::SNS::Topic", {"Subscription": [{"Protocol": "email", "Endpoint": ref("AlertEmail")}]})
    resources["ContainerLogs"] = resource("AWS::Logs::LogGroup", {"LogGroupName": "/buildtheproof/prod/containers", "RetentionInDays": 30}, DeletionPolicy="Retain", UpdateReplacePolicy="Retain")
    buckets = {"UploadsBucket": "uploads", "OperationsBucket": "operations"}
    for name, suffix in buckets.items():
        properties = {
            "BucketName": sub(f"buildtheproof-{suffix}-${{AWS::AccountId}}-${{AWS::Region}}"),
            "PublicAccessBlockConfiguration": {"BlockPublicAcls": True, "BlockPublicPolicy": True, "IgnorePublicAcls": True, "RestrictPublicBuckets": True},
            "OwnershipControls": {"Rules": [{"ObjectOwnership": "BucketOwnerEnforced"}]},
            "BucketEncryption": {"ServerSideEncryptionConfiguration": [{"ServerSideEncryptionByDefault": {"SSEAlgorithm": "AES256"}}]},
            "VersioningConfiguration": {"Status": "Enabled"},
        }
        if name == "UploadsBucket":
            properties["CorsConfiguration"] = {"CorsRules": [{"AllowedOrigins": ["https://buildtheproof.in", "https://company.buildtheproof.in", "https://proof-builder.buildtheproof.in"],
                "AllowedMethods": ["PUT", "GET", "HEAD"], "AllowedHeaders": ["Content-Type", "x-amz-*"], "ExposedHeaders": ["ETag"], "MaxAge": 300}]}
        else:
            properties.update({"ObjectLockEnabled": True, "ObjectLockConfiguration": {"ObjectLockEnabled": "Enabled", "Rule": {"DefaultRetention": {"Mode": "GOVERNANCE", "Days": 35}}},
                "LifecycleConfiguration": {"Rules": [{"Id": "BackupRetention", "Status": "Enabled", "Prefix": "backups/", "ExpirationInDays": 40,
                                                       "NoncurrentVersionExpiration": {"NoncurrentDays": 40}}]}})
        resources[name] = resource("AWS::S3::Bucket", properties, DeletionPolicy="Retain", UpdateReplacePolicy="Retain")
        resources[name + "Policy"] = resource("AWS::S3::BucketPolicy", {"Bucket": ref(name), "PolicyDocument": {"Version": "2012-10-17", "Statement": [
            {"Effect": "Deny", "Principal": "*", "Action": "s3:*", "Resource": [att(name, "Arn"), sub(f"${{{name}.Arn}}/*")], "Condition": {"Bool": {"aws:SecureTransport": "false"}}}]}})
    repo_arns = []
    for service in ("backend", "migrate", "public", "builder", "company", "postgres", "caddy"):
        name = service.title() + "Repository"
        resources[name] = resource("AWS::ECR::Repository", {"RepositoryName": "buildtheproof/" + service, "ImageTagMutability": "IMMUTABLE",
            "ImageScanningConfiguration": {"ScanOnPush": True}, "EncryptionConfiguration": {"EncryptionType": "AES256"},
            "LifecyclePolicy": {"LifecyclePolicyText": json.dumps({"rules": [{"rulePriority": 1, "description": "Remove old untagged build layers only; retain tagged releases for recovery",
                "selection": {"tagStatus": "untagged", "countType": "sinceImagePushed", "countUnit": "days", "countNumber": 7}, "action": {"type": "expire"}}]})}},
            DeletionPolicy="Retain", UpdateReplacePolicy="Retain")
        repo_arns.append(att(name, "Arn"))
    resources["GitHubOidc"] = resource("AWS::IAM::OIDCProvider", {"Url": "https://token.actions.githubusercontent.com", "ClientIdList": ["sts.amazonaws.com"]}, Condition="CreateGitHubOidc")
    oidc = {"Fn::If": ["CreateGitHubOidc", ref("GitHubOidc"), ref("ExistingGitHubOidcProviderArn")]}
    trust = {"Version": "2012-10-17", "Statement": [{"Effect": "Allow", "Principal": {"Federated": oidc}, "Action": "sts:AssumeRoleWithWebIdentity",
        "Condition": {"StringEquals": {"token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
            "token.actions.githubusercontent.com:sub": sub("repo:${GitHubOwner}/${GitHubRepository}:ref:refs/heads/main")}}}]}
    resources["DeployRole"] = resource("AWS::IAM::Role", {"AssumeRolePolicyDocument": trust, "Policies": [{"PolicyName": "PublishAndDeploy", "PolicyDocument": {"Version": "2012-10-17", "Statement": [
        statement(["ecr:GetAuthorizationToken"], "*"),
        statement(["ecr:BatchCheckLayerAvailability", "ecr:InitiateLayerUpload", "ecr:UploadLayerPart", "ecr:CompleteLayerUpload", "ecr:PutImage", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:DescribeImages"], repo_arns),
        statement(["s3:PutObject", "s3:GetObject"], sub("${OperationsBucket.Arn}/releases/*")),
        statement(["s3:ListBucket"], att("OperationsBucket", "Arn"), Condition={"StringLike": {"s3:prefix": ["releases/*"]}}),
        statement(["ssm:SendCommand"], [sub("arn:${AWS::Partition}:ssm:${AWS::Region}::document/AWS-RunShellScript"), sub("arn:${AWS::Partition}:ec2:${AWS::Region}:${AWS::AccountId}:instance/${Instance}")]),
        statement(["ssm:GetCommandInvocation", "ssm:ListCommandInvocations"], "*"),
    ]}}]})
    resources["InstanceRole"] = resource("AWS::IAM::Role", {"AssumeRolePolicyDocument": {"Version": "2012-10-17", "Statement": [{"Effect": "Allow", "Principal": {"Service": "ec2.amazonaws.com"}, "Action": "sts:AssumeRole"}]},
        "ManagedPolicyArns": [sub("arn:${AWS::Partition}:iam::aws:policy/AmazonSSMManagedInstanceCore"), sub("arn:${AWS::Partition}:iam::aws:policy/CloudWatchAgentServerPolicy")],
        "Policies": [{"PolicyName": "ApplicationResources", "PolicyDocument": {"Version": "2012-10-17", "Statement": [
            statement(["ecr:GetAuthorizationToken"], "*"), statement(["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer", "ecr:BatchCheckLayerAvailability"], repo_arns),
            statement(["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], sub("${UploadsBucket.Arn}/*")), statement(["s3:ListBucket"], att("UploadsBucket", "Arn")),
            statement(["s3:GetObject"], sub("${OperationsBucket.Arn}/*")), statement(["s3:PutObject"], sub("${OperationsBucket.Arn}/backups/*")),
            statement(["s3:ListBucket"], att("OperationsBucket", "Arn")),
            statement(["ssm:GetParameter"], sub("arn:${AWS::Partition}:ssm:${AWS::Region}:${AWS::AccountId}:parameter/buildtheproof/prod/config")),
            statement(["kms:Decrypt"], sub("arn:${AWS::Partition}:kms:${AWS::Region}:${AWS::AccountId}:key/*"), Condition={"StringEquals": {"kms:ViaService": sub("ssm.${AWS::Region}.amazonaws.com")}}),
            statement(["sns:Publish"], ref("Alerts")),
        ]}}]})
    resources["InstanceProfile"] = resource("AWS::IAM::InstanceProfile", {"Roles": [ref("InstanceRole")]})
    resources["DataVolume"] = resource("AWS::EC2::Volume", {"AvailabilityZone": att("Subnet", "AvailabilityZone"), "Encrypted": True, "Size": 80, "VolumeType": "gp3",
                                                          "Tags": [{"Key": "Name", "Value": "buildtheproof-prod-data"}]}, DeletionPolicy="Retain", UpdateReplacePolicy="Retain")
    resources["BootstrapHandle"] = {"Type": "AWS::CloudFormation::WaitConditionHandle"}
    header = """#!/usr/bin/env bash
export AWS_REGION='${AWS::Region}'
export DATA_VOLUME_ID='${DataVolume}'
export UPLOADS_BUCKET='${UploadsBucket}'
export OPERATIONS_BUCKET='${OperationsBucket}'
export ECR_REGISTRY='${AWS::AccountId}.dkr.ecr.${AWS::Region}.amazonaws.com'
export AGE_RECIPIENT='${AgeRecipient}'
export ALERT_TOPIC='${Alerts}'
export WAIT_HANDLE='${BootstrapHandle}'
"""
    bootstrap = (ROOT / "scripts/bootstrap.sh").read_text().replace("${", "${!")
    resources["Instance"] = resource("AWS::EC2::Instance", {"ImageId": ref("UbuntuAmi"), "InstanceType": ref("InstanceType"), "IamInstanceProfile": ref("InstanceProfile"),
        "SubnetId": ref("Subnet"), "SecurityGroupIds": [ref("SecurityGroup")],
        "MetadataOptions": {"HttpTokens": "required", "HttpPutResponseHopLimit": 2, "HttpEndpoint": "enabled", "HttpProtocolIpv6": "disabled"},
        "CreditSpecification": {"CPUCredits": "unlimited"},
        "BlockDeviceMappings": [{"DeviceName": "/dev/sda1", "Ebs": {"VolumeSize": 30, "VolumeType": "gp3", "Encrypted": True, "DeleteOnTermination": True}}],
        "UserData": {"Fn::Base64": sub(header + bootstrap)}, "Tags": [{"Key": "Name", "Value": "buildtheproof-prod"}]}, DependsOn=["InternetRoute", "SubnetRoute", "ContainerLogs"])
    resources["DataAttachment"] = resource("AWS::EC2::VolumeAttachment", {"InstanceId": ref("Instance"), "VolumeId": ref("DataVolume"), "Device": "/dev/sdf"})
    resources["BootstrapReady"] = resource("AWS::CloudFormation::WaitCondition", {"Handle": ref("BootstrapHandle"), "Timeout": "1800", "Count": 1}, DependsOn="DataAttachment")
    resources["ElasticIp"] = resource("AWS::EC2::EIP", {"Domain": "vpc"}, DependsOn="GatewayAttachment")
    resources["ElasticIpAssociation"] = resource("AWS::EC2::EIPAssociation", {"InstanceId": ref("Instance"), "AllocationId": att("ElasticIp", "AllocationId")})
    dimensions = [{"Name": "InstanceId", "Value": ref("Instance")}]
    alarms = [("Readiness", "ReadinessFailure", 1, 2, "Maximum"), ("BackupAge", "BackupAgeSeconds", 93600, 2, "Maximum"),
              ("EmailExhausted", "ExhaustedEmail", 1, 1, "Maximum"), ("EmailPending", "PendingEmailAgeSeconds", 300, 5, "Maximum"),
              ("Restarts", "ContainerRestartCount", 5, 2, "Maximum"), ("Memory", "mem_used_percent", 85, 5, "Average"),
              ("Disk", "disk_used_percent", 80, 2, "Maximum")]
    for name, metric, threshold, periods, statistic in alarms:
        resources[name + "Alarm"] = resource("AWS::CloudWatch::Alarm", {"AlarmDescription": "BuildTheProof " + name, "Namespace": "BuildTheProof", "MetricName": metric,
            "Dimensions": dimensions, "Period": 60, "EvaluationPeriods": periods, "Statistic": statistic, "Threshold": threshold,
            "ComparisonOperator": "GreaterThanOrEqualToThreshold", "TreatMissingData": "missing", "AlarmActions": [ref("Alerts")]})
    resources["InstanceStatusAlarm"] = resource("AWS::CloudWatch::Alarm", {"Namespace": "AWS/EC2", "MetricName": "StatusCheckFailed", "Dimensions": dimensions,
        "Period": 60, "EvaluationPeriods": 2, "Statistic": "Maximum", "Threshold": 1, "ComparisonOperator": "GreaterThanOrEqualToThreshold", "AlarmActions": [ref("Alerts")]})
    resources["CpuCreditAlarm"] = resource("AWS::CloudWatch::Alarm", {"Namespace": "AWS/EC2", "MetricName": "CPUCreditBalance", "Dimensions": dimensions,
        "Period": 300, "EvaluationPeriods": 3, "Statistic": "Average", "Threshold": 20, "ComparisonOperator": "LessThanThreshold", "AlarmActions": [ref("Alerts")]})
    resources["CpuSurplusAlarm"] = resource("AWS::CloudWatch::Alarm", {"Namespace": "AWS/EC2", "MetricName": "CPUSurplusCreditsCharged", "Dimensions": dimensions,
        "Period": 300, "EvaluationPeriods": 1, "Statistic": "Sum", "Threshold": 0, "ComparisonOperator": "GreaterThanThreshold", "AlarmActions": [ref("Alerts")]})
    outputs = {
        "InstanceId": {"Value": ref("Instance")}, "ElasticIp": {"Value": ref("ElasticIp")}, "DataVolumeId": {"Value": ref("DataVolume")},
        "UploadsBucket": {"Value": ref("UploadsBucket")}, "OperationsBucket": {"Value": ref("OperationsBucket")},
        "EcrRegistry": {"Value": sub("${AWS::AccountId}.dkr.ecr.${AWS::Region}.amazonaws.com")}, "DeployRoleArn": {"Value": att("DeployRole", "Arn")},
        "AlertTopicArn": {"Value": ref("Alerts")},
    }
    return {"AWSTemplateFormatVersion": "2010-09-09", "Description": "BuildTheProof production: EC2, private S3, ECR and GitHub OIDC. No application secrets.",
            "Parameters": parameters, "Conditions": {"CreateGitHubOidc": {"Fn::Equals": [ref("ExistingGitHubOidcProviderArn"), ""]}}, "Resources": resources, "Outputs": outputs}


if __name__ == "__main__":
    content = json.dumps(build(), indent=2) + "\n"
    output = ROOT / "cloudformation.json"
    if sys.argv[1:] == ["--check"]:
        if not output.exists() or output.read_text() != content:
            raise SystemExit("Regenerate deployment/aws/cloudformation.json with generate-template.py")
    else:
        output.write_text(content, encoding="utf-8", newline="\n")
