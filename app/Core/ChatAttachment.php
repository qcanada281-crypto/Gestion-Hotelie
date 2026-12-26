<?php
declare(strict_types=1);

/** Validation and private storage for one attachment in an incident message. */
final class ChatAttachment
{
    public const MAX_BYTES = 5 * 1024 * 1024;

    /** @return array{original_name:string,mime_type:string,byte_size:int,kind:string} */
    public static function inspect(string $path, string $originalName): array
    {
        if (!is_file($path) || is_link($path) || !is_readable($path)) throw new InvalidArgumentException('Fichier invalide.');
        $size = filesize($path);
        if ($size === false || $size < 1 || $size > self::MAX_BYTES) throw new InvalidArgumentException('Fichier vide ou supérieur à 5 Mo.');
        if (!mb_check_encoding($originalName, 'UTF-8')) throw new InvalidArgumentException('Nom de fichier invalide.');
        $name = basename(str_replace('\\', '/', $originalName));
        $name = preg_replace('/[\x00-\x1F\x7F\x{202A}-\x{202E}\x{2066}-\x{2069}]/u', '', $name);
        $name = trim((string)$name, " .\t\n\r\0\x0B");
        if ($name === '' || mb_strlen($name, 'UTF-8') > 200) throw new InvalidArgumentException('Nom de fichier invalide.');
        $extension = strtolower((string)pathinfo($name, PATHINFO_EXTENSION));
        $detected = (new finfo(FILEINFO_MIME_TYPE))->file($path);
        $images = ['jpg'=>'image/jpeg','jpeg'=>'image/jpeg','png'=>'image/png','webp'=>'image/webp'];
        if (isset($images[$extension])) {
            $image = @getimagesize($path);
            if ($detected !== $images[$extension] || !is_array($image) || ($image['mime'] ?? '') !== $images[$extension] || ($image[0] ?? 0) < 1 || ($image[1] ?? 0) < 1 || $image[0] > 16000 || $image[1] > 16000 || $image[0] * $image[1] > 80000000) throw new InvalidArgumentException('Image invalide ou trop grande.');
            return ['original_name'=>$name,'mime_type'=>$images[$extension],'byte_size'=>(int)$size,'kind'=>'image'];
        }
        if ($extension === 'pdf') {
            $stream = fopen($path, 'rb');
            if (!$stream) throw new InvalidArgumentException('Fichier invalide.');
            try { $signature = fread($stream, 5); } finally { fclose($stream); }
            if ($detected !== 'application/pdf' || $signature !== '%PDF-') throw new InvalidArgumentException('PDF invalide.');
            return ['original_name'=>$name,'mime_type'=>'application/pdf','byte_size'=>(int)$size,'kind'=>'document'];
        }
        if (in_array($extension, ['txt','csv'], true)) {
            $data = file_get_contents($path);
            if (!in_array($detected, ['text/plain','text/csv','application/csv'], true) || !is_string($data) || str_contains($data, "\0") || !mb_check_encoding($data, 'UTF-8')) throw new InvalidArgumentException('Fichier texte invalide ou non UTF-8.');
            return ['original_name'=>$name,'mime_type'=>$extension === 'csv' ? 'text/csv' : 'text/plain','byte_size'=>(int)$size,'kind'=>'document'];
        }
        if (in_array($extension, ['docx','xlsx'], true)) {
            self::validateOfficeArchive($path, $extension);
            $mime = $extension === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
            return ['original_name'=>$name,'mime_type'=>$mime,'byte_size'=>(int)$size,'kind'=>'document'];
        }
        throw new InvalidArgumentException('Format non pris en charge.');
    }

    private static function validateOfficeArchive(string $path, string $extension): void
    {
        if (!class_exists(ZipArchive::class)) throw new RuntimeException('Validation des documents indisponible.');
        $zip = new ZipArchive();
        if ($zip->open($path, ZipArchive::CHECKCONS) !== true) throw new InvalidArgumentException('Document Office invalide.');
        try {
            if ($zip->numFiles > 1000 || $zip->locateName('[Content_Types].xml') === false || $zip->locateName('_rels/.rels') === false || $zip->locateName($extension === 'docx' ? 'word/document.xml' : 'xl/workbook.xml') === false) throw new InvalidArgumentException('Document Office invalide.');
            $total = 0;
            for ($i=0; $i<$zip->numFiles; $i++) {
                $entry = $zip->statIndex($i);
                if (!is_array($entry) || !isset($entry['name'], $entry['size'])) throw new InvalidArgumentException('Document Office invalide.');
                $name = (string)$entry['name'];
                if ($name === '' || str_contains($name, '\\') || str_starts_with($name, '/') || preg_match('#(?:^|/)\.\.(?:/|$)#', $name) || stripos($name, 'vbaProject.bin') !== false) throw new InvalidArgumentException('Document Office non pris en charge.');
                $total += (int)$entry['size'];
                if ($total > 50 * 1024 * 1024) throw new InvalidArgumentException('Document Office trop volumineux.');
            }
        } finally { $zip->close(); }
    }

    /** @return array{stored_name:string,path:string} */
    public static function storeUpload(string $temporaryPath): array
    {
        if (!is_uploaded_file($temporaryPath)) throw new InvalidArgumentException('Téléversement invalide.');
        $directory = dirname(__DIR__, 2) . '/storage/chat-attachments';
        if (is_link($directory)) throw new RuntimeException('Stockage des fichiers indisponible.');
        if (!is_dir($directory) && !mkdir($directory, 0700, true) && !is_dir($directory)) throw new RuntimeException('Stockage des fichiers indisponible.');
        $root = realpath($directory);
        if ($root === false) throw new RuntimeException('Stockage des fichiers indisponible.');
        $guard = $root . DIRECTORY_SEPARATOR . '.htaccess';
        if (is_link($guard) || (!is_file($guard) && file_put_contents($guard, "Require all denied\n", LOCK_EX) === false)) throw new RuntimeException('Protection du stockage indisponible.');
        $name = bin2hex(random_bytes(24));
        $path = $root . DIRECTORY_SEPARATOR . $name;
        if (file_exists($path) || is_link($path) || !move_uploaded_file($temporaryPath, $path)) throw new RuntimeException('Impossible de conserver le fichier.');
        @chmod($path, 0600);
        return ['stored_name'=>$name,'path'=>$path];
    }
}
