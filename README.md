## Verify this image

Every image is signed keylessly with Sigstore and carries an SPDX SBOM attestation.
No signing key exists anywhere — the signature is bound to the workflow that built it.

```bash
IMAGE=ghcr.io/lesley-cyborg/sample-app
DIGEST=sha256:PENDING_FROM_RELEASE_RUN   # from the release run's push step

# Who built this?
cosign verify "$IMAGE@$DIGEST" \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity-regexp '^https://github\.com/lesley-cyborg/cicd-platform/\.github/workflows/container-release\.yml@refs/tags/v1\.3\.1$'

# What's inside?
cosign verify-attestation "$IMAGE@$DIGEST" --type spdxjson \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity-regexp '^https://github\.com/lesley-cyborg/cicd-platform/\.github/workflows/container-release\.yml@refs/tags/v1\.3\.1$' \
  | jq -r '.payload' | base64 -d | jq '.predicateType'

# Which commit and run?
gh attestation verify "oci://$IMAGE@$DIGEST" --repo lesley-cyborg/sample-app
```

**Deploy by digest, never by tag.** `:latest` is a mutable pointer; the digest is the
identity. See [docs/supply-chain.md](docs/supply-chain.md) for the full model, the
identity-discovery procedure, and known limits.

The signing identity is the **platform** workflow (`cicd-platform`), not this repo's
caller — a consequence of reusable-workflow OIDC. Rationale:
[ADR 0004](https://github.com/lesley-cyborg/cicd-platform/blob/main/docs/adr/0004-keyless-signing-over-stored-keys.md).