<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/Core/ChatAttachment.php';

$files=[];
function temporaryFile(array &$files, string $content): string {
    $path=tempnam(sys_get_temp_dir(),'mia-chat-file-');
    if ($path===false) throw new RuntimeException('Cannot create test file');
    $files[]=$path; file_put_contents($path,$content); return $path;
}
function check(bool $condition, string $message): void { if (!$condition) throw new RuntimeException($message); }
function rejected(callable $fn, string $message): void {
    try { $fn(); } catch (InvalidArgumentException) { return; }
    throw new RuntimeException($message);
}
try {
    $png=temporaryFile($files,base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aS8AAAAASUVORK5CYII=',true));
    $valid=ChatAttachment::inspect($png,'../../photo.png');
    check($valid['original_name']==='photo.png' && $valid['mime_type']==='image/png' && $valid['kind']==='image','Valid image rejected');
    check(ChatAttachment::inspect(dirname(__DIR__).'/public/assets/images/mia-platform-showcase.jpg','photo.jpg')['mime_type']==='image/jpeg','JPEG rejected');
    $text=temporaryFile($files,"Bonjour\n");
    check(ChatAttachment::inspect($text,'note.txt')['kind']==='document','Text rejected');
    check(ChatAttachment::inspect($text,'rapport.csv')['mime_type']==='text/csv','CSV rejected');
    $pdf=temporaryFile($files,"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");
    check(ChatAttachment::inspect($pdf,'rapport.pdf')['mime_type']==='application/pdf','PDF rejected');
    $office=temporaryFile($files,'');
    $zip=new ZipArchive(); check($zip->open($office,ZipArchive::CREATE|ZipArchive::OVERWRITE)===true,'Cannot create test DOCX');
    $zip->addFromString('[Content_Types].xml','<Types/>'); $zip->addFromString('_rels/.rels','<Relationships/>'); $zip->addFromString('word/document.xml','<document/>'); $zip->close();
    check(ChatAttachment::inspect($office,'document.docx')['kind']==='document','DOCX rejected');
    rejected(fn()=>ChatAttachment::inspect($office,'document.xlsx'),'Wrong Office type accepted');
    $spreadsheet=temporaryFile($files,'');
    $zip=new ZipArchive(); check($zip->open($spreadsheet,ZipArchive::CREATE|ZipArchive::OVERWRITE)===true,'Cannot create test XLSX');
    $zip->addFromString('[Content_Types].xml','<Types/>'); $zip->addFromString('_rels/.rels','<Relationships/>'); $zip->addFromString('xl/workbook.xml','<workbook/>'); $zip->close();
    check(ChatAttachment::inspect($spreadsheet,'table.xlsx')['kind']==='document','XLSX rejected');
    $unsafe=temporaryFile($files,'');
    $zip=new ZipArchive(); $zip->open($unsafe,ZipArchive::CREATE|ZipArchive::OVERWRITE);
    $zip->addFromString('[Content_Types].xml','x'); $zip->addFromString('_rels/.rels','x'); $zip->addFromString('word/document.xml','x'); $zip->addFromString('../outside','x'); $zip->close();
    rejected(fn()=>ChatAttachment::inspect($unsafe,'document.docx'),'Unsafe archive path accepted');
    rejected(fn()=>ChatAttachment::inspect($text,'photo.jpg'),'Text disguised as image accepted');
    rejected(fn()=>ChatAttachment::inspect($text,'test.php'),'Executable extension accepted');
    rejected(fn()=>ChatAttachment::inspect($text,'drawing.svg'),'SVG accepted');
    $large=temporaryFile($files,'x'); $handle=fopen($large,'c'); ftruncate($handle,ChatAttachment::MAX_BYTES+1); fclose($handle);
    rejected(fn()=>ChatAttachment::inspect($large,'large.txt'),'Oversized file accepted');
    $name=ChatAttachment::inspect($text,"abc\u{202E}txt.txt")['original_name'];
    check(!str_contains($name,"\u{202E}"),'Bidirectional control was retained');
    echo "Passed: valid image and documents, file validation, filename safety and size limits.\n";
} finally { foreach ($files as $file) if (is_file($file)) unlink($file); }
