# Sydney deployment runbook

Run only after AWS verification clears and the project owner approves the budget and deployment. These commands are prepared for the existing `sahaara-demo` stack. They have not been executed during release preparation. Use the `sahaara` profile and Sydney (`ap-southeast-2`).

## Verify access and prepare an artifact

```bash
set -euo pipefail
export AWS_PROFILE=sahaara AWS_REGION=ap-southeast-2 AWS_PAGER=""
test "$(aws configure get region --profile "$AWS_PROFILE")" = "$AWS_REGION"
aws sts get-caller-identity
aws freetier get-account-plan-state
aws cloudformation describe-stacks --stack-name sahaara-demo \
  --query 'Stacks[0].{Status:StackStatus,Parameters:Parameters[].ParameterKey}'
aws polly describe-voices --language-code hi-IN --include-additional-language-codes \
  --query 'Voices[?Id==`Kajal` || Id==`Aditi`].[Id,SupportedEngines]'

npm ci
npm run check
sam validate --lint --template-file infra/template.yaml --region "$AWS_REGION"

export SAHAARA_RELEASE_DIR="$(mktemp -d)"
chmod 700 "$SAHAARA_RELEASE_DIR"
trap 'rm -rf -- "$SAHAARA_RELEASE_DIR"' EXIT
artifact_bucket="$(aws cloudformation list-stack-resources --stack-name aws-sam-cli-managed-default \
  --query 'StackResourceSummaries[?ResourceType==`AWS::S3::Bucket`].PhysicalResourceId | [0]' --output text)"
test -n "$artifact_bucket" && test "$artifact_bucket" != None
test "$(aws s3api get-bucket-location --bucket "$artifact_bucket" --query LocationConstraint --output text)" = "$AWS_REGION"
aws cloudformation package --template-file infra/template.yaml --s3-bucket "$artifact_bucket" \
  --output-template-file "$SAHAARA_RELEASE_DIR/template.yaml"
```

If the original stack or artifact bucket is missing, stop and confirm recovery scope and the replacement-resource estimate first. Check billing and applicable credits in AWS Settings. Reprice with family polling and transaction usage included. Keep the USD 100 ceiling.

## Prepare secure inputs and review the change set

Supply the hosted frontend’s exact HTTPS origin, or use `http://localhost:5173` for local browser verification. Reuse the same 64-hex-character family secret on future updates. Generate it once in your password manager or with `openssl rand -hex 32` in a private terminal. The commands below read secrets without echo and store parameters in a private temporary directory. For tomorrow’s recovery, leave Telegram blank unless you have completed the local recipient test and have a separate hosted bot ready.

```bash
python3 - <<'PY'
from getpass import getpass
from pathlib import Path
from urllib.parse import urlsplit
import json
import os
import re

origin = input('Exact frontend origin [http://localhost:5173]: ').strip() or 'http://localhost:5173'
url = urlsplit(origin)
if not (origin == 'http://localhost:5173' or (
        url.scheme == 'https' and url.hostname and not url.username and not url.password
        and not url.path and not url.query and not url.fragment)):
    raise SystemExit('Provide an exact HTTPS origin without a path, or localhost.')
secret = getpass('Stable family secret (64 hex characters): ')
if not re.fullmatch(r'[0-9a-fA-F]{64}', secret):
    raise SystemExit('Invalid family secret')
username = input('Hosted Telegram bot username, or blank: ').strip()
token = getpass('Hosted Telegram bot token: ') if username else ''
webhook = getpass('Hosted Telegram webhook secret: ') if username else ''
if username and not (re.fullmatch(r'[A-Za-z0-9_]{5,32}', username)
                     and re.fullmatch(r'\d+:[A-Za-z0-9_-]+', token)
                     and re.fullmatch(r'[A-Za-z0-9_-]{32,256}', webhook)):
    raise SystemExit('Invalid Telegram configuration')
parameters = dict(FrontendOrigin=origin, FamilyStateSecret=secret,
                  TelegramBotUsername=username, TelegramBotToken=token, TelegramWebhookSecret=webhook)
path = Path(os.environ['SAHAARA_RELEASE_DIR']) / 'parameters.json'
fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'w') as output:
    json.dump([{'ParameterKey': key, 'ParameterValue': value} for key, value in parameters.items()], output)
PY

changeset="sahaara-release-$(date -u +%Y%m%d%H%M%S)"
aws cloudformation create-change-set --stack-name sahaara-demo --change-set-name "$changeset" \
  --change-set-type UPDATE --template-body "file://$SAHAARA_RELEASE_DIR/template.yaml" \
  --parameters "file://$SAHAARA_RELEASE_DIR/parameters.json" --capabilities CAPABILITY_IAM
aws cloudformation wait change-set-create-complete --stack-name sahaara-demo --change-set-name "$changeset"
aws cloudformation describe-change-set --stack-name sahaara-demo --change-set-name "$changeset" \
  --query 'Changes[].ResourceChange.{Action:Action,Resource:LogicalResourceId,Replacement:Replacement}'
```

Review the operations, especially any replacement or deletion. Execute only after the review and spending approval. [AWS CloudFormation change-set workflow](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-changesets.html)

```bash
aws cloudformation execute-change-set --stack-name sahaara-demo --change-set-name "$changeset"
aws cloudformation wait stack-update-complete --stack-name sahaara-demo
export SAHAARA_API_URL="$(aws cloudformation describe-stacks --stack-name sahaara-demo \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue | [0]" --output text)"
printf 'API base: %s\n' "$SAHAARA_API_URL"
curl -sS -o /dev/null -w 'Unauthenticated preferences HTTP %{http_code}\n' "$SAHAARA_API_URL/preferences"
VITE_API_BASE_URL="$SAHAARA_API_URL" npm --workspace apps/web run build
```

Expect HTTP 401 without a device token. Publish the frontend build to the agreed origin through your approved hosting workflow. Verify the HTTPS browser preflight, forecast source timestamps, signed Hindi MP3, pairing and revocation across two devices, server stale state, and a consenting Telegram receipt if enabled. Register a Telegram webhook only after the HTTPS route is verified. See [the Telegram guide](telegram.md).

### Register the optional hosted Telegram webhook

After authorization and deployment, run this in the same terminal as the change-set commands. It reads the protected temporary configuration and reports the registration result without displaying the bot token. It changes the webhook for the configured bot, which is why the hosted bot must be separate from the locally polled bot.

```bash
python3 - <<'PY'
from pathlib import Path
from urllib.request import Request, urlopen
import json
import os

items = json.loads((Path(os.environ['SAHAARA_RELEASE_DIR']) / 'parameters.json').read_text())
params = {item['ParameterKey']: item['ParameterValue'] for item in items}
token, secret = params['TelegramBotToken'], params['TelegramWebhookSecret']
if not token or not secret:
    raise SystemExit('Hosted Telegram credentials were omitted.')
hook = os.environ['SAHAARA_API_URL'].rstrip('/') + '/telegram/webhook'
body = json.dumps({'url': hook, 'secret_token': secret, 'allowed_updates': ['message']}).encode()
request = Request('https://api.telegram.org/bot' + token + '/setWebhook',
                  data=body, headers={'Content-Type': 'application/json'})
try:
    with urlopen(request, timeout=12) as response:
        result = json.load(response)
except Exception:
    raise SystemExit('Webhook registration could not be confirmed. Check the hosted URL and bot settings.') from None
if result.get('ok') is not True:
    raise SystemExit('Telegram rejected webhook registration.')
print('Telegram webhook registered.')
PY
```

Complete a private-chat Start link and verify exactly one receipt for a sustained shared departure. A successful webhook registration alone does not verify message delivery.

## Teardown after the demo

After the owner approves teardown, obtain the stack’s audio bucket output. Confirm it holds only demo audio, then clear its `voice/` prefix so CloudFormation can remove the bucket. The SAM artifact bucket can be shared with other deployments and is outside this teardown.

```bash
voice_bucket="$(aws cloudformation describe-stacks --stack-name sahaara-demo \
  --query "Stacks[0].Outputs[?OutputKey=='VoiceBucket'].OutputValue | [0]" --output text)"
test -n "$voice_bucket" && test "$voice_bucket" != None
aws s3 rm "s3://$voice_bucket/voice/" --recursive
sam delete --stack-name sahaara-demo --region ap-southeast-2 --profile sahaara
```
