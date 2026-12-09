$ErrorActionPreference = 'Stop'
$package = Join-Path $PSScriptRoot 'vc_redist.x64.exe'
try {
    Invoke-WebRequest -UseBasicParsing -Uri 'https://aka.ms/vc14/vc_redist.x64.exe' -OutFile $package
    # Check the Microsoft publisher signature before requesting elevation.
    $signature = Get-AuthenticodeSignature -LiteralPath $package
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.GetNameInfo('SimpleName', $false) -ne 'Microsoft Corporation') {
        throw 'Microsoft Visual C++ installer signature verification failed.'
    }
    $installer = Start-Process -FilePath $package -Verb RunAs -ArgumentList '/install', '/passive', '/norestart' -Wait -PassThru
    if ($installer.ExitCode -notin @(0, 3010, 1638)) {
        throw "Microsoft Visual C++ installer exited with code $($installer.ExitCode)."
    }
    if ($installer.ExitCode -eq 3010) { exit 3010 }
} catch {
    Write-Error $_ -ErrorAction Continue
    exit 1
} finally {
    if (Test-Path -LiteralPath $package) { Remove-Item -LiteralPath $package -ErrorAction SilentlyContinue }
}
