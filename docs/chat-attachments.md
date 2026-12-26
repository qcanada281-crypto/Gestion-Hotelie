# Incident chat attachments

- Each message can contain one attachment, optionally with text. Images: JPG, PNG, WebP. Documents: PDF, DOCX, XLSX, UTF-8 TXT and CSV. The limit is 5 MiB per file.
- Files are validated server-side and stored with random names in `storage/chat-attachments`; the original name is metadata only. Downloads check the active session, establishment and conversation permissions. Documents are served as downloads; only validated images can be previewed inline. This validation is not malware scanning.
- The local XAMPP configuration denies direct HTTP access to `storage`, and the attachment directory also gets a deny rule. For any other hosting environment, serve the `public` directory as the document root and explicitly deny access to the entire `storage` directory; do not rely on Apache `.htaccess` for non-Apache servers. The authenticated endpoint is `public/api/mia_incident_attachment.php`.
- Set PHP `upload_max_filesize` to at least `5M` and `post_max_size` to at least `6M`. The application enforces its own 5 MiB limit. PHP needs `fileinfo`, `mbstring` and `zip` for Office documents.
- A complete backup requires both the database and the private file archive. `scripts/backup_uploads.php` includes `storage/chat-attachments`; `scripts/verify_file_restore.php` verifies an isolated restore. Do not publish backups or the attachment directory.
- Uploading requires an active connection; the PWA does not queue files while offline.
