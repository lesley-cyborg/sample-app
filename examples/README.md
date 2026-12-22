# Evidence

Screenshots and logs proving the controls work — not just that the happy path is green.
A green pipeline proves the code is clean. These prove the gates bite.

| File | Must show | Status |
|---|---|---|
| `01-local-hardening-before.png` | Trivy on the unhardened runtime: 39 findings, incl. the CRITICAL in npm's bundled `cross-spawn` | PENDING |
| `02-local-hardening-after.png` | Trivy after stripping npm + `apk upgrade`: total 0 | PENDING |
| `03-nonroot-and-modes.png` | `uid=1000(node)`; `/app` files `-r--r--r--` | PENDING |
| `04-health.png` | `health=200` and `"healthy"` | PENDING |
| `05-release-green.png` | Full release run: gates → build → Trivy → push → sign → attest, with the digest visible | PENDING |
| `06-trivy-blocked-release.png` | Trivy failing and **no push step executed** — nothing published | PENDING |
| `07-cosign-verify.png` | `cosign verify` output showing `optional.Issuer` and `optional.Subject` | PENDING |
| `08-sbom-attestation.png` | `verify-attestation` returning the SPDX predicate type | PENDING |
| `09-provenance.png` | `gh attestation verify` success with commit SHA | PENDING |
| `10-tag-mutation.png` | Same `:latest` tag, two different digests; old digest verifies, new one fails | PENDING |
| `11-no-idtoken.png` | `id-token: write` removed from caller → cosign cannot obtain a token | PENDING |
| `12-trivy-install-regression.png` | `setup-trivy … exit code 1`, all later steps skipped — the fail-closed gate | PENDING |

## Capture notes

- Redact nothing that isn't secret. Client IDs, tenant IDs, digests and workflow
  identities are non-sensitive identifiers.
- **Never** screenshot Terraform state, plan files, `ALERT_EMAIL`, `ENTRA_ADMIN_LOGIN`,
  or any token. State and plans contain plaintext credentials.
- Prefer full-step screenshots over cropped lines — reviewers want to see which steps
  were *skipped*, not just which failed.
- Log files beat screenshots for text: save `cosign verify` JSON as
  `07-cosign-verify.json` alongside the PNG.

## Break-test commands

```bash
# 06 — vulnerable base: temporarily unpin and downgrade the runtime FROM, push, observe
#      Trivy fail and confirm no new package version appears in ghcr

# 10 — tag mutation
docker pull ghcr.io/lesley-cyborg/sample-app:latest
docker inspect --format='{{index .RepoDigests 0}}' ghcr.io/lesley-cyborg/sample-app:latest
# rebuild with a trivial change, re-push :latest, pull again, compare digests

# 11 — remove `id-token: write` from .github/workflows/release.yml on a scratch branch
```