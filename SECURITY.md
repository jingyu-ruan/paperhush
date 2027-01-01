# Security and privacy

Use the latest reviewed main revision for fixes. Older release archives are snapshots. A static host serves every uploaded file to anyone who can access it. Do not publish a personal library, generated indexes, notes, screenshots, credentials, or backup files. Browser storage can include a copy of an annotated entry.

## Reporting

Check the repository Security tab for a private reporting option. If unavailable, open a minimal issue titled “Private security contact requested” with no reproduction steps, affected URLs, logs or personal information. Wait for a verified private channel before sharing details. Use synthetic data. If a credential may have leaked, revoke it immediately and restrict access before investigating.

## Publishing

Run the [verification checks](docs/verification.md) before pushing. Only publish a fresh package made by scripts/package.py. It checks tracked paths, common credential patterns, the reviewed sample and media digests, and the output file list. Review text, SVGs and image contents manually. These checks do not detect every secret. CI runs after Git accepts a push and cannot prevent the initial upload.
