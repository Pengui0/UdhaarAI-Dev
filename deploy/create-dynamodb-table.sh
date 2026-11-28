#!/usr/bin/env bash
# Creates the UdhaarAI single-table DynamoDB table with on-demand billing and 7-day TTL.
# Usage: AWS_REGION=ap-south-1 DYNAMODB_TABLE_NAME=udhaarai-data bash deploy/create-dynamodb-table.sh
set -euo pipefail

AWS_REGION="${AWS_REGION:-ap-south-1}"
TABLE_NAME="${DYNAMODB_TABLE_NAME:-udhaarai-data}"

echo "Creating DynamoDB table '${TABLE_NAME}' in region '${AWS_REGION}'..."

aws dynamodb create-table \
  --region "${AWS_REGION}" \
  --table-name "${TABLE_NAME}" \
  --attribute-definitions \
    AttributeName=PK,AttributeType=S \
    AttributeName=SK,AttributeType=S \
  --key-schema \
    AttributeName=PK,KeyType=HASH \
    AttributeName=SK,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST

echo "Waiting for table '${TABLE_NAME}' to become ACTIVE..."
aws dynamodb wait table-exists \
  --region "${AWS_REGION}" \
  --table-name "${TABLE_NAME}"

echo "Enabling TTL on attribute 'ttl'..."
aws dynamodb update-time-to-live \
  --region "${AWS_REGION}" \
  --table-name "${TABLE_NAME}" \
  --time-to-live-specification "Enabled=true,AttributeName=ttl"

echo "DynamoDB table '${TABLE_NAME}' is ready."
