[CmdletBinding()]
param(
    [string]$RepositoryPath = (Join-Path $PSScriptRoot '..'),
    [string]$OutputPath = (Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Poligram-Staging-Latest.apk'),
    [switch]$Check
)

$ErrorActionPreference = 'Stop'
$branch = 'codex/staging-schema-forward-20261114'
$railwayUrl = 'https://kshetra-api-staging.up.railway.app'
$supabaseUrl = 'https://fkpigozcqnmcvofuksar.supabase.co'
$repo = (Resolve-Path -LiteralPath $RepositoryPath).Path

function Invoke-RepositoryGit {
    & git -C $repo @args
    if ($LASTEXITCODE -ne 0) { throw "Git could not complete: $($args[0])" }
}

$remoteRef = "refs/remotes/origin/$branch"
Invoke-RepositoryGit fetch --no-tags origin "refs/heads/${branch}:$remoteRef"
$source = Invoke-RepositoryGit rev-parse $remoteRef
$values = @{}
foreach ($line in Get-Content -LiteralPath (Join-Path $repo '.env.staging')) {
    if ($line -match '^([A-Z0-9_]+)=(.*)$') {
        $values[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
}
if ($values['SUPABASE_URL'] -ne $supabaseUrl -or !$values['SUPABASE_ANON_KEY']) {
    throw 'The local Staging configuration does not identify the Poligram Staging database.'
}

Write-Host "Staging source: $source"
Write-Host "Staging API: $railwayUrl"
Write-Host "APK destination: $OutputPath"
if ($Check) { return }

$buildRoot = $repo
$shortPath = Get-Item -LiteralPath 'C:/K' -ErrorAction SilentlyContinue
if ($shortPath -and $shortPath.LinkType -eq 'Junction' -and @($shortPath.Target)[0] -eq $repo) {
    $buildRoot = $shortPath.FullName
}
$androidRoot = Join-Path $buildRoot 'apps/mobile/android'
$gradleFile = Join-Path $androidRoot 'app/build.gradle'
if (Test-Path -LiteralPath (Join-Path $androidRoot 'app/src/main/assets/index.android.bundle')) {
    throw 'A manually embedded Android bundle is present. The Staging release must embed the bundle generated from its checkout.'
}

$env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android/Sdk'
$env:EXPO_NO_DOTENV = '1'
$env:NODE_ENV = 'production'
$env:EXPO_PUBLIC_APP_ENV = 'staging'
$env:EXPO_PUBLIC_API_URL = $railwayUrl
$env:EXPO_PUBLIC_SUPABASE_URL = $supabaseUrl
$env:EXPO_PUBLIC_SUPABASE_ANON_KEY = $values['SUPABASE_ANON_KEY']
$env:EXPO_PUBLIC_GEMINI_API_KEY = ''
$signer = Join-Path $env:ANDROID_HOME 'build-tools/36.0.0/apksigner.bat'
if (!(Test-Path -LiteralPath $signer)) { throw 'Android Build Tools 36.0.0 are required.' }

$buildLock = [Threading.Mutex]::new($false, 'Local\PoligramStagingApkBuild')
$originalBranch = $null
try {
    try {
        $locked = $buildLock.WaitOne(0)
    } catch [Threading.AbandonedMutexException] {
        $locked = $true
    }
    if (!$locked) { throw 'A Staging APK build is already running.' }
    if (Invoke-RepositoryGit status --porcelain --untracked-files=normal) {
        throw 'Save the repository changes first so the Staging build can use a clean checkout.'
    }
    $originalBranch = Invoke-RepositoryGit rev-parse --abbrev-ref HEAD
    $originalCommit = Invoke-RepositoryGit rev-parse HEAD
    if ($originalBranch -ne $branch) {
        Invoke-RepositoryGit switch $branch
    }
    Invoke-RepositoryGit merge --ff-only $source
    if ((Invoke-RepositoryGit rev-parse HEAD) -ne $source) {
        throw 'The local Staging branch has unpublished commits. Publish them before creating the shared Staging APK.'
    }

    $gradleBytes = [IO.File]::ReadAllBytes($gradleFile)
    $gradleConfig = [Text.Encoding]::UTF8.GetString($gradleBytes)
    $abiFilter = "abiFilters 'arm64-v8a'"
    if (Select-String -LiteralPath $gradleFile -SimpleMatch $abiFilter -Quiet) {
        $dualAbi = $gradleConfig.Replace($abiFilter, "abiFilters 'arm64-v8a', 'armeabi-v7a'")
    } else {
        $dualAbi = $gradleConfig
    }
    try {
        if ($dualAbi -ne $gradleConfig) {
            [IO.File]::WriteAllText($gradleFile, $dualAbi, [Text.UTF8Encoding]::new($false))
        }
        Push-Location -LiteralPath $androidRoot
        try {
            .\gradlew.bat ':app:assembleRelease' '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a' --offline --console=plain --max-workers=3
            if ($LASTEXITCODE -ne 0) { throw 'The Android build failed.' }
        } finally {
            Pop-Location
        }
    } finally {
        if ($dualAbi -ne $gradleConfig) { [IO.File]::WriteAllBytes($gradleFile, $gradleBytes) }
    }

    $apk = Join-Path $androidRoot 'app/build/outputs/apk/release/app-release.apk'
    & $signer verify $apk
    if ($LASTEXITCODE -ne 0) { throw 'The APK signature could not be verified.' }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($apk)
    try {
        foreach ($entry in @('lib/arm64-v8a/libhermes.so', 'lib/armeabi-v7a/libhermes.so')) {
            if (!$archive.GetEntry($entry)) { throw "The APK is missing $entry" }
        }
        $bundle = $archive.GetEntry('assets/index.android.bundle')
        if (!$bundle) { throw 'The APK is missing its application bundle.' }
        $reader = [IO.StreamReader]::new($bundle.Open())
        try {
            $contents = $reader.ReadToEnd()
            if (!$contents.Contains($railwayUrl) -or !$contents.Contains($supabaseUrl)) {
                throw 'The application bundle did not contain both expected Staging endpoints.'
            }
        } finally {
            $reader.Dispose()
        }
    } finally {
        $archive.Dispose()
    }
    Copy-Item -LiteralPath $apk -Destination $OutputPath -Force
    Get-FileHash -Algorithm SHA256 -LiteralPath $OutputPath
} finally {
    try {
        if ($originalBranch -and (Invoke-RepositoryGit rev-parse --abbrev-ref HEAD) -ne $originalBranch) {
            if ($originalBranch -eq 'HEAD') {
                Invoke-RepositoryGit switch --detach $originalCommit
            } else {
                Invoke-RepositoryGit switch $originalBranch
            }
        }
    } finally {
        if ($locked) { $buildLock.ReleaseMutex() }
        $buildLock.Dispose()
    }
}
