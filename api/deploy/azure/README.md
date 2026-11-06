# Deploying the API to Azure Container Apps

**Status: written, not run.** No Azure subscription has been attached to this
repo yet, and neither `az` nor Docker is installed on the machine this was
written on. Every command below is reviewed, not executed. Treat the first run
as a first run — expect to fix something.

The point of this target is that it's the *same container* that runs on Fly.
Nothing in `app/` knows which cloud it's on; the only image change this needed
was honouring `$PORT`.

## What moves cleanly, and what doesn't

The image moves cleanly. The state doesn't, and that's the whole story of this
deploy.

On Fly the SQLite file lives on a mounted volume. Container Apps has no
equivalent of that by default — the container filesystem is ephemeral and a
revision can be replaced at any time, so a volume-less deploy would quietly
lose every contact submission. The fix here is an Azure Files share mounted at
`/data`, with the app pinned to at most one replica, because SQLite over SMB
tolerates one writer and `alembic upgrade head` runs in the start command.

That cap is the honest limit: **this configuration demonstrates the deploy, it
doesn't scale**. The upgrade path is Azure Database for PostgreSQL and
`asyncpg`, at which point the replica cap and the share both go away. Doing
that now would be solving a problem this app doesn't have — it serves one
person's portfolio.

## One-time provisioning

```bash
export RG=mason-os
export LOCATION=westus2
export ENVIRONMENT=mason-os-env
export APP=mason-os-api
export STORAGE_ACCOUNT=masonosdata      # 3-24 lowercase alphanumerics, globally unique
export SHARE=mason-data
export STORAGE_NAME=mason-data          # the name the app refers to the share by

az extension add --name containerapp --upgrade
az provider register --namespace Microsoft.App
az provider register --namespace Microsoft.OperationalInsights

az group create -n "$RG" -l "$LOCATION"
az containerapp env create -n "$ENVIRONMENT" -g "$RG" -l "$LOCATION"

az storage account create -n "$STORAGE_ACCOUNT" -g "$RG" -l "$LOCATION" \
  --sku Standard_LRS --kind StorageV2
az storage share-rm create -n "$SHARE" --storage-account "$STORAGE_ACCOUNT" -g "$RG" --quota 1

STORAGE_KEY=$(az storage account keys list -n "$STORAGE_ACCOUNT" -g "$RG" --query "[0].value" -o tsv)
az containerapp env storage set -n "$ENVIRONMENT" -g "$RG" \
  --storage-name "$STORAGE_NAME" \
  --azure-file-account-name "$STORAGE_ACCOUNT" \
  --azure-file-account-key "$STORAGE_KEY" \
  --azure-file-share-name "$SHARE" \
  --access-mode ReadWrite
```

## The image

Built and pushed by `.github/workflows/deploy-api.yml` to
`ghcr.io/masonaviles/mason-os-api`. Run that workflow once (Actions → Deploy
API → Run workflow) before creating the app, so there's something to deploy.

**Make the package public** (GitHub → Packages → mason-os-api → Package
settings → Change visibility). Container Apps then pulls it with no credentials
at all. To keep it private instead, add a PAT with `read:packages`:

```bash
az containerapp registry set -n "$APP" -g "$RG" \
  --server ghcr.io --username masonaviles --password "$GHCR_TOKEN"
```

## First deploy

Secrets are substituted into the YAML at apply time and never written to the
repo. `/tmp/app.yaml` holds them in the clear for the length of the command —
delete it after.

```bash
export ENV_ID=$(az containerapp env show -n "$ENVIRONMENT" -g "$RG" --query id -o tsv)
export IMAGE=ghcr.io/masonaviles/mason-os-api:latest
set -a; source ../../.env; set +a      # ANTHROPIC_API_KEY, TURNSTILE_SECRET, RESEND_API_KEY

envsubst < containerapp.yaml > /tmp/app.yaml
az containerapp create -n "$APP" -g "$RG" --yaml /tmp/app.yaml
rm -f /tmp/app.yaml
```

Subsequent applies are the same with `update` in place of `create`. Note that
`update --yaml` replaces the secret list wholesale, so the environment must
carry every secret on every apply.

## Verify

```bash
FQDN=$(az containerapp show -n "$APP" -g "$RG" --query properties.configuration.ingress.fqdn -o tsv)
curl -s "https://$FQDN/health"          # {"ok":true,"db":"ok"} — "db":"down" means the mount failed
curl -s "https://$FQDN/"                # {"service":"mason.os api","version":"0.1.0"}
az containerapp logs show -n "$APP" -g "$RG" --tail 50
```

The projects table is empty on a fresh share, and `list_projects` is honest
about that — it will report no matches rather than inventing rows. Seed it
once (the app has to be awake, so hit `/health` first):

```bash
az containerapp exec -n "$APP" -g "$RG" \
  --command "python scripts/seed_projects.py"
```

`"db":"ok"` is the one that matters: it proves the volume mounted and the
migration ran. Then point the front end at it with
`NEXT_PUBLIC_API_BASE=https://$FQDN` in Netlify, and confirm
`ALLOWED_ORIGINS` in the YAML covers the site's origin.

## Rollback

```bash
az containerapp revision list -n "$APP" -g "$RG" -o table
az containerapp revision activate -n "$APP" -g "$RG" --revision <previous>
```

Single-revision mode, so a bad deploy is one command back. The database is on
the share, not in the revision, so a rollback doesn't take data with it — and
doesn't undo a migration either. Forward-only migrations.

## Cost

Scale-to-zero means an idle app costs essentially nothing beyond the storage
account, which holds a file measured in kilobytes. The trade is a cold start on
the first request after an idle stretch — image pull, then `alembic upgrade
head` before the server binds.

An always-on replica at 0.5 vCPU / 1 GiB runs well past Container Apps' monthly
free grant and into real money, more than the equivalent Fly machine. Check
current pricing before flipping `minReplicas` to 1; for a demo endpoint the
cold start is the better trade.

## Why this exists alongside Fly

Fly serves the live site. This proves the same container runs on Azure, which
is what the posting asked about. Running both is a deliberate choice, not an
unfinished migration — and "I didn't migrate production to prove a point" is
the honest version of that answer.
