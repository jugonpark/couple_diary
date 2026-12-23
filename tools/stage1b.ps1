# Run from PowerShell 7. No Windows certificate store changes.
param([ValidateSet('prepare','start','test','open')][string]$Mode = 'start')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$stage = Join-Path $root '.artifacts/stage1b'
$app = Join-Path $stage 'app'
$tls = Join-Path $stage 'tls'
$env:DIARY_LOCAL_TLS_DIR = $tls
$env:DIARY_TEST_OWNER = (Resolve-Path "$root/.diary/diary_test-owner.json").Path
$env:DIARY_TEST_CONFIG = (Resolve-Path "$root/.diary/diary_test.json").Path
if ($Mode -eq 'prepare') {
  if (!(Test-Path "$tls/cert.pem")) {
    New-Item -ItemType Directory -Force $tls | Out-Null
    $rsa = [Security.Cryptography.RSA]::Create(3072)
    $req = [Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=127.0.0.1',$rsa,'SHA256',[Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $san = [Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $san.AddIpAddress([Net.IPAddress]::Loopback)
    $req.CertificateExtensions.Add($san.Build())
    $cert = $req.CreateSelfSigned([DateTimeOffset]::Now.AddMinutes(-5),[DateTimeOffset]::Now.AddDays(90))
    [IO.File]::WriteAllText("$tls/key.pem",$rsa.ExportPkcs8PrivateKeyPem())
    [IO.File]::WriteAllText("$tls/cert.pem",$cert.ExportCertificatePem())
    $cert.Dispose()
    $rsa.Dispose()
  }
  Push-Location $root
  try {
    $files = git -c core.quotepath=false ls-files --cached --others --exclude-standard -- src public server tests admin tools index.html package.json tsconfig.json vite.config.ts docs/design/storybook.png
    if ($LASTEXITCODE -ne 0) { throw 'git ls-files failed' }
    foreach ($f in $files) {
      $dest = Join-Path $app $f
      [IO.Directory]::CreateDirectory((Split-Path $dest)) | Out-Null
      Copy-Item -LiteralPath $f -Destination $dest
    }
    Set-Location $app
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'build failed' }
  } finally { Pop-Location }
  return
}
Push-Location $app
try {
  if ($Mode -eq 'test') { node tests/stageHttps.mjs }
  else { node tools/stage1b.mjs $Mode }
  if ($LASTEXITCODE -ne 0) { throw "stage1b $Mode failed" }
} finally { Pop-Location }
