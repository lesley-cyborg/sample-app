# Supply chain — sample-app container image

Image: `ghcr.io/lesley-cyborg/sample-app`
Built by: `lesley-cyborg/cicd-platform/.github/workflows/container-release.yml` (pinned tag)

## What each artifact proves

| Artifact | Question it answers |
|---|---|
| Image **digest** `sha256:…` | *Exactly which bits are running?* Immutable; tags are not |
| **cosign signature** | *Who built it?* Bound to a workflow identity via Fulcio |
| **SBOM attestation** (SPDX JSON) | *What's inside?* Answers "are we affected by CVE X?" without rebuilding |
| **GitHub provenance attestation** | *From which commit, by which workflow run?* |
| **Trivy scan gate** | *Was it checked before publication?* Scan runs before push; failure publishes nothing |

## Pipeline order (and why)

```
lint + test + security gates
  → build (load locally, NOT pushed)
  → Trivy image scan          ← GATE
  → push to ghcr
  → capture digest
  → cosign sign (keyless, OIDC)
  → attest SBOM + provenance
```

Scan-before-push means a vulnerable image never reaches the registry. The gate fails
closed: if Trivy cannot run, nothing is published.

## Verify this image

Substitute the digest from the release run's `push` step output.

```bash
IMAGE=ghcr.io/lesley-cyborg/sample-app
DIGEST=sha256:PENDING_FROM_RELEASE_RUN
```

### Step 1 — discover the certificate identity (do this first)

Do not guess the identity. Read it:

```bash
cosign verify "$IMAGE@$DIGEST" \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity-regexp '.*' \
  | jq '.[0].optional | {Issuer, Subject}'
```

Expected `Subject` (PENDING empirical confirmation):

```
https://github.com/lesley-cyborg/cicd-platform/.github/workflows/container-release.yml@refs/tags/v1.3.1
```

Note it is the **platform** workflow, not `sample-app/.github/workflows/release.yml`.
In a reusable-workflow call the OIDC token's `job_workflow_ref` names the *called*
workflow. Pinning the caller's path will fail verification.

### Step 2 — verify with a tight identity policy

Replace the regexp with the exact value observed in step 1:

```bash
cosign verify "$IMAGE@$DIGEST" \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity-regexp '^https://github\.com/lesley-cyborg/cicd-platform/\.github/workflows/container-release\.yml@refs/tags/v1\.3\.1$'
```

A bare `cosign verify` without `--certificate-identity*` proves only that *someone* in
Sigstore signed it. That is not authorisation. Always pin the identity.

### Step 3 — verify the SBOM attestation

```bash
cosign verify-attestation "$IMAGE@$DIGEST" --type spdxjson \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity-regexp '^https://github\.com/lesley-cyborg/cicd-platform/\.github/workflows/container-release\.yml@refs/tags/v1\.3\.1$' \
  | jq -r '.payload' | base64 -d | jq '{predicateType, subject}'
```

### Step 4 — verify GitHub-native provenance

```bash
gh attestation verify "oci://$IMAGE@$DIGEST" --repo lesley-cyborg/sample-app
```

### Step 5 — inspect the SBOM

```bash
gh release download <tag> --repo lesley-cyborg/sample-app --pattern 'sbom*' 2>/dev/null \
  || echo "SBOM is attached to the workflow run as artifact 'sbom'"

jq '.packages[] | {name, versionInfo}' sbom.spdx.json | head -40
```

## Why digest, not tag

Reproduce it:

```bash
docker pull "$IMAGE:latest"
docker inspect --format='{{index .RepoDigests 0}}' "$IMAGE:latest"
# re-push a different build to :latest, then pull again — same tag, different digest
```

`cosign verify` on the original digest still passes. On the new digest it fails. A tag is
a mutable pointer; the digest is the identity. Deploy by digest only.

This is the third appearance of the same principle in this project:

| Layer | Mutable | Immutable |
|---|---|---|
| Reusable workflow ref | `@main` | `@v1.3.1` |
| Third-party action | `@v4` | `@11bd7190…` |
| Container image | `:latest` | `@sha256:…` |

## Image hardening applied

- Base pinned by digest: `node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400`
- Multi-stage: a `test` stage runs lint + tests and is never published
- **npm, corepack and yarn removed from runtime.** They are build-time tooling capable of
  fetching and executing arbitrary code. npm's bundled dependencies produced 36 of 39
  Trivy findings, including the only CRITICAL. Entrypoint is `node app.js` directly, so
  nothing depends on npm
- `apk upgrade --no-cache` patches Alpine base packages (busybox CVEs)
- Runs as `uid=1000(node)`, not root
- App code mode `0444`, directories `0555`, owned by root — the running user cannot
  rewrite its own code
- `.dockerignore` excludes `.git`, `.env`, `node_modules`, state and plan files

## Known limits (accepted, not hidden)

| Limit | Why accepted | Production change |
|---|---|---|
| Trivy binary version floats with the apt repo | `setup-trivy`'s downloader fails intermittently on hosted runners; apt install is deterministic | Pin `trivy=<version>` via apt, or vendor the binary with a checksum |
| `apk upgrade` at build time | Keeps base CVEs patched between base-image republishes | Re-pin to a newer base digest instead; fully reproducible |
| Apply/publish uses a cache-warm rebuild after the scan | Same context and lockfile, so identical in practice | Push by digest only, scan the pushed digest, then promote tags |
| SBOM and Rekor entries are public | Public repo; SBOM reveals dependency names, not secrets | Private transparency log for proprietary products |
| Signature proves builder identity, not code review | Signing is one control among several | Require branch protection + CODEOWNERS + required checks (already in place) |
| No admission-time verification yet | Nothing consumes the image in production yet | M5: verify signature before deploy; refuse unsigned digests |

## Incident log

| Symptom | Root cause | Fix |
|---|---|---|
| `COPY --from=deps /app/node_modules … not found` | Zero runtime deps means `npm ci --omit=dev` creates no `node_modules` | `&& mkdir -p node_modules` in the deps stage |
| App files mode `0777` in the image | Source on a Windows/WSL mount carries no Unix mode bits; `COPY` preserves them | `COPY --chmod=0444` + `chmod -R a-w` |
| 36 HIGH/CRITICAL Node findings in a dependency-free app | npm's own bundled dependencies shipped in the base image | Remove npm/corepack/yarn from runtime |
| `setup-trivy … found version … exit code 1`, all later steps skipped | Flaky binary downloader; re-enabled by `skip-setup-trivy: false` in `container-release.yml` after being fixed in `security-scan.yml` | apt install + `skip-setup-trivy: true`. Root cause was **duplicated install logic**; refactor to one composite action |

## Verification status

Verified locally:
- `health=200`, container health `"healthy"`
- `uid=1000(node) gid=1000(node)`
- `/app` contains only `app.js`, `package.json`, `node_modules`
- Trivy before hardening: **39 findings** (3 HIGH Alpine/busybox, 35 HIGH + 1 CRITICAL from npm's bundle)

PENDING (requires a green release run):
- Image digest
- Observed certificate identity
- `cosign verify` and `verify-attestation` output
- Trivy total after hardening
- Break-tests 1–3