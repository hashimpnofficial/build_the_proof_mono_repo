#!/usr/bin/env python3
"""Run the production release through SSM, then wait for its actual exit status."""
import json
import os
import re
import subprocess
import sys
import time


def aws(*args):
    return json.loads(subprocess.check_output(["aws", "--region", "ap-south-1", *args, "--output", "json"]))


def main():
    instance = os.environ["EC2_INSTANCE_ID"]
    sha = os.environ["RELEASE_SHA"]
    bucket = os.environ["OPERATIONS_BUCKET"]
    if not re.fullmatch(r"i-[0-9a-f]{8,17}", instance) or not re.fullmatch(r"[0-9a-f]{40}", sha) or not re.fullmatch(r"buildtheproof-operations-[0-9]{12}-ap-south-1", bucket):
        raise SystemExit("Invalid deployment identifiers")
    command = f"""set -eu
test -f /etc/buildtheproof/bootstrap.complete
install -d -m 0700 /opt/buildtheproof/incoming/{sha}
aws s3 cp s3://{bucket}/releases/{sha}/scripts/deploy.sh /opt/buildtheproof/incoming/{sha}/deploy.sh --region ap-south-1 --only-show-errors
bash /opt/buildtheproof/incoming/{sha}/deploy.sh {sha}
"""
    response = aws("ssm", "send-command", "--instance-ids", instance, "--document-name", "AWS-RunShellScript",
                   "--parameters", json.dumps({"commands": [command], "executionTimeout": ["3600"]}), "--timeout-seconds", "120", "--comment", "BuildTheProof " + sha)
    command_id = response["Command"]["CommandId"]
    print("SSM command:", command_id, flush=True)
    deadline = time.monotonic() + 3700
    while time.monotonic() < deadline:
        try:
            result = aws("ssm", "get-command-invocation", "--command-id", command_id, "--instance-id", instance)
        except subprocess.CalledProcessError:
            time.sleep(10)
            continue
        if result["Status"] in ("Pending", "InProgress", "Delayed"):
            time.sleep(10)
            continue
        print(result.get("StandardOutputContent", ""))
        print(result.get("StandardErrorContent", ""), file=sys.stderr)
        if result["Status"] != "Success" or result.get("ResponseCode") != 0:
            raise SystemExit("EC2 deployment failed: " + result["Status"])
        return
    raise SystemExit("Timed out waiting for EC2; inspect SSM before starting another deployment")


if __name__ == "__main__":
    main()
