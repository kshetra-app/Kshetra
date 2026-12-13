[CmdletBinding()]
param(
    [string]$RepositoryPath = (Join-Path $PSScriptRoot '..'),
    [string]$OutputPath = (Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Poligram-Staging-Latest.apk'),
    [switch]$Check,
    [string]$VerifyArtifact
)

$ErrorActionPreference = 'Stop'
$branch = 'codex/release-poligram'
$railwayUrl = 'https://kshetra-api-staging.up.railway.app'
$supabaseUrl = 'https://fkpigozcqnmcvofuksar.supabase.co'
$repo = (Resolve-Path -LiteralPath $RepositoryPath).Path
$androidSdk = Join-Path $env:LOCALAPPDATA 'Android/Sdk'
$buildTools = Join-Path $androidSdk 'build-tools/36.0.0'

function Assert-StagingApk([string]$ApkPath) {
    $signer = Join-Path $buildTools 'apksigner.bat'
    $aligner = Join-Path $buildTools 'zipalign.exe'
    if (!(Test-Path -LiteralPath $signer) -or !(Test-Path -LiteralPath $aligner)) {
        throw 'Android Build Tools 36.0.0 are required.'
    }
    & $signer verify $ApkPath
    if ($LASTEXITCODE -ne 0) { throw 'The APK signature could not be verified.' }
    & $aligner -c -P 16 4 $ApkPath
    if ($LASTEXITCODE -ne 0) { throw 'The APK did not pass 16 KB archive alignment.' }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($ApkPath)
    try {
        $abis = @('arm64-v8a', 'armeabi-v7a')
        $libraries = @{}
        foreach ($abi in $abis) {
            $libraries[$abi] = @($archive.Entries |
                Where-Object { $_.FullName -like "lib/$abi/*.so" -and $_.Length -gt 0 } |
                ForEach-Object { [IO.Path]::GetFileName($_.FullName) })
            foreach ($required in 'libhermes.so', 'libexpo-modules-core.so') {
                if ($required -cnotin $libraries[$abi]) { throw "The APK is missing lib/$abi/$required." }
            }
        }
        $mismatch = @(Compare-Object $libraries[$abis[0]] $libraries[$abis[1]] -CaseSensitive)
        if ($mismatch.Count) {
            $names = ($mismatch | Select-Object -ExpandProperty InputObject) -join ', '
            throw "Native libraries differ between the supported Android architectures. Check $names."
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
}

if ($VerifyArtifact) {
    $artifact = (Resolve-Path -LiteralPath $VerifyArtifact).Path
    Assert-StagingApk $artifact
    Get-FileHash -Algorithm SHA256 -LiteralPath $artifact
    return
}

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

$env:ANDROID_HOME = $androidSdk
$env:EXPO_NO_DOTENV = '1'
$env:NODE_ENV = 'production'
$env:EXPO_PUBLIC_APP_ENV = 'staging'
$env:EXPO_PUBLIC_API_URL = $railwayUrl
$env:EXPO_PUBLIC_SUPABASE_URL = $supabaseUrl
$env:EXPO_PUBLIC_SUPABASE_ANON_KEY = $values['SUPABASE_ANON_KEY']
$env:EXPO_PUBLIC_GEMINI_API_KEY = ''

$buildLock = [Threading.Mutex]::new($false, 'Local\PoligramStagingApkBuild')
$originalBranch = $null
try {
    try {
        $locked = $buildLock.WaitOne(0)
    } catch [Threading.AbandonedMutexException] {
        $locked = $true
    }
    if (!$locked) { throw 'A Staging APK build is already running.' }
    $trackedChanges = Invoke-RepositoryGit status --porcelain --untracked-files=no
    $untrackedBuildInputs = Invoke-RepositoryGit ls-files --others --exclude-standard -- apps/mobile packages/shared
    if ($trackedChanges -or $untrackedBuildInputs) {
        throw 'Save the repository changes first so the Staging build can use a clean checkout.'
    }
    $originalBranch = Invoke-RepositoryGit rev-parse --abbrev-ref HEAD
    $originalCommit = Invoke-RepositoryGit rev-parse HEAD
    if ($originalCommit -ne $source) {
        if ($originalBranch -ne $branch) {
            Invoke-RepositoryGit switch $branch
        }
        Invoke-RepositoryGit merge --ff-only $source
    }
    if ((Invoke-RepositoryGit rev-parse HEAD) -ne $source) {
        throw 'The local Staging branch has unpublished commits. Publish them before creating the shared Staging APK.'
    }

    & (Join-Path $repo 'scripts/gen-android-icons.ps1') -AndroidOnly

    $gradleBytes = [IO.File]::ReadAllBytes($gradleFile)
    $gradleConfig = [Text.Encoding]::UTF8.GetString($gradleBytes)
    $rootGradle = Join-Path $androidRoot 'build.gradle'
    $nativeFirebase = Join-Path $androidRoot 'app/google-services.json'
    $stagingFirebase = Join-Path $repo 'apps/mobile/google-services.staging.json'
    $hasStagingFirebase = Test-Path -LiteralPath $stagingFirebase -PathType Leaf
    $rootGradleBytes = $null
    $nativeFirebaseBytes = $null
    $wroteNativeFirebase = $false
    $gradleNetworkMode = @('--offline')
    $abiFilter = "abiFilters 'arm64-v8a'"
    if (Select-String -LiteralPath $gradleFile -SimpleMatch $abiFilter -Quiet) {
        $dualAbi = $gradleConfig.Replace($abiFilter, "abiFilters 'arm64-v8a', 'armeabi-v7a'")
    } else {
        $dualAbi = $gradleConfig
    }
    try {
        if ($hasStagingFirebase) {
            $firebase = Get-Content -LiteralPath $stagingFirebase -Raw | ConvertFrom-Json
            $packageNames = @($firebase.client | ForEach-Object { $_.client_info.android_client_info.package_name })
            if ($firebase.project_info.project_id -notmatch '^poligram-staging-push-[a-z0-9]+$' -or 'in.kshetra.app' -notin $packageNames) {
                throw 'The Firebase file must identify the Poligram Android client in its Staging project.'
            }
            $rootGradleBytes = [IO.File]::ReadAllBytes($rootGradle)
            $rootConfig = [Text.Encoding]::UTF8.GetString($rootGradleBytes)
            if ($rootConfig -notmatch 'com\.google\.gms:google-services') {
                $classpath = [regex]'dependencies\s*\{'
                if (!$classpath.IsMatch($rootConfig)) { throw 'Could not locate Android build dependencies.' }
                $rootConfig = $classpath.Replace($rootConfig, "dependencies {`n    classpath 'com.google.gms:google-services:4.4.1'", 1)
                [IO.File]::WriteAllText($rootGradle, $rootConfig, [Text.UTF8Encoding]::new($false))
            }
            if ($dualAbi -notmatch 'com\.google\.gms\.google-services') {
                $dualAbi += "`napply plugin: 'com.google.gms.google-services'`n"
            }
            if (Test-Path -LiteralPath $nativeFirebase) {
                $nativeFirebaseBytes = [IO.File]::ReadAllBytes($nativeFirebase)
            }
            Copy-Item -LiteralPath $stagingFirebase -Destination $nativeFirebase -Force
            $wroteNativeFirebase = $true
            $gradleNetworkMode = @()
        } elseif ($dualAbi -match 'com\.google\.gms\.google-services') {
            throw 'Add the Staging Firebase client file before building from this Android configuration.'
        }
        if ($dualAbi -ne $gradleConfig) {
            [IO.File]::WriteAllText($gradleFile, $dualAbi, [Text.UTF8Encoding]::new($false))
        }
        Push-Location -LiteralPath $androidRoot
        try {
            .\gradlew.bat ':app:assembleRelease' '-PreactNativeArchitectures=arm64-v8a,armeabi-v7a' @gradleNetworkMode --console=plain --max-workers=3
            if ($LASTEXITCODE -ne 0) { throw 'The Android build failed.' }
        } finally {
            Pop-Location
        }
    } finally {
        if ($dualAbi -ne $gradleConfig) { [IO.File]::WriteAllBytes($gradleFile, $gradleBytes) }
        if ($null -ne $rootGradleBytes) { [IO.File]::WriteAllBytes($rootGradle, $rootGradleBytes) }
        if ($wroteNativeFirebase) {
            if ($null -ne $nativeFirebaseBytes) {
                [IO.File]::WriteAllBytes($nativeFirebase, $nativeFirebaseBytes)
            } else {
                Remove-Item -LiteralPath $nativeFirebase
            }
        }
    }

    $apk = Join-Path $androidRoot 'app/build/outputs/apk/release/app-release.apk'
    Assert-StagingApk $apk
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
