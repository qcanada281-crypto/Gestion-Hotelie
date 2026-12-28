param([Parameter(Mandatory)][int]$Port, [Parameter(Mandatory)][string]$Certificate, [Parameter(Mandatory)][ValidateSet('Get','Put')][string]$Mode, [string]$Value = '')
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
# This separate test-only process connects exclusively to loopback. It pins the
# ephemeral lab certificate, never changes the Windows trust store, and exits.
$encoded = [IO.File]::ReadAllText($Certificate) -replace '-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s', ''
$testCert = New-Object Security.Cryptography.X509Certificates.X509Certificate2 (,[Convert]::FromBase64String($encoded))
Add-Type -TypeDefinition @'
using System;
using System.Net;
using System.Net.Security;
using System.Security.Cryptography.X509Certificates;
public static class MiaLocalTestCertificate {
    public static string Thumbprint;
    public static void Install() { ServicePointManager.ServerCertificateValidationCallback = Verify; }
    public static bool Verify(object sender, X509Certificate cert, X509Chain chain, SslPolicyErrors errors) {
        var request = sender as FtpWebRequest;
        return request != null && request.RequestUri.IsLoopback && cert != null && cert.GetCertHashString() == Thumbprint;
    }
}
'@
[MiaLocalTestCertificate]::Thumbprint = $testCert.Thumbprint
[MiaLocalTestCertificate]::Install()
$request = [Net.FtpWebRequest]::Create([Uri]("ftp://127.0.0.1:$Port/test.txt"))
$request.EnableSsl = $true; $request.UseBinary = $true; $request.UsePassive = $true; $request.KeepAlive = $false
$request.Timeout = 10000; $request.ReadWriteTimeout = 10000
$request.Credentials = New-Object Net.NetworkCredential('local-test', 'local-test')
if ($Mode -eq 'Put') {
    $request.Method = [Net.WebRequestMethods+Ftp]::UploadFile
    $bytes = [Text.Encoding]::UTF8.GetBytes($Value)
    $stream = $request.GetRequestStream(); try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
    $response = $request.GetResponse(); $response.Close()
} else {
    $request.Method = [Net.WebRequestMethods+Ftp]::DownloadFile
    $response = $request.GetResponse()
    try { $reader = New-Object IO.StreamReader($response.GetResponseStream()); try { Write-Output $reader.ReadToEnd() } finally { $reader.Dispose() } }
    finally { $response.Close() }
}
