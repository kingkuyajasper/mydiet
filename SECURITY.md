# Security Policy

## Reporting a vulnerability

Do not publish exploitable details, credentials, private user data, or proof-of-concept payloads in a public issue. Use GitHub's private vulnerability reporting feature when enabled. If unavailable, contact the repository owner privately through a verified channel.

Include the affected component, impact, reproduction conditions, and suggested mitigation. Do not include real user meal images or production secrets.

## Secrets

- Store provider credentials only in Vercel environment variables or local ignored environment files.
- Never commit API keys, access tokens, service-role keys, database passwords, session cookies, or production data.
- Keep .env.example files limited to variable names and safe placeholder descriptions.
- Never expose server credentials through NEXT_PUBLIC_* variables.
- If a credential is suspected to have entered Git history, revoke/rotate it first. Removing the current file is not sufficient.

## Review requirements

Changes to authentication, provider calls, upload validation, persistence, rate limiting, environment handling, and CI workflows require explicit review and relevant tests.

## Scope

This policy documents repository practices. It does not claim GitHub secret scanning, push protection, or branch protection is enabled; those controls must be verified in repository settings.
