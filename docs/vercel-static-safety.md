# Temporary Vercel static deployment

The current Vercel deployment must be treated as a public static preview, not a
working PHP application. `scripts/build-vercel-static.js` creates a fresh
`vercel-public/` output containing allowed files from `public/`, excluding API
directories, uploads, hidden files and PHP. `vercel.json` selects this build.
It also denies API, uploads and PHP paths in deployments using the file. These
temporary deny routes must be revised when a real PHP backend is connected.
This does not configure the live project until a deployment uses this commit.
Login, guest reports and other PHP features remain unavailable until a real PHP
backend is connected securely.

The build only protects deployments created with it. Existing deployment URLs
can remain accessible. Apply Vercel project Firewall rules to deny requests to
`/uploads` and `.php` paths across all project deployments; verify rules on the
production domain and old deployment URLs. Do not rely on Apache `.htaccess`
on Vercel. Review other exposed sensitive paths and existing access logs.

The repository already tracks user uploads and employee photos. `.gitignore`
prevents new untracked copies from being added but does not remove already
tracked files or earlier Git history. Review GitHub access and plan a separate,
authorized removal and history remediation; do not delete the source files.

Run `node tests/vercel_static_build_test.js` before deploying. Use a preview
deployment and verify the public page, manifest, CSS and JavaScript, and that
uploaded files and PHP return 403 or 404. A green build alone is not proof of
security. Only then update the production domain. Keep `.env` values outside
Git and use a real PHP server, persistent storage, MySQL and secure sessions
before enabling authenticated application features.
