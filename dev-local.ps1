param(
    [string[]]$Modules = @('sso', 'elearning', 'rapor', 'kesiswaan', 'perpus'),
    [switch]$SkipInfra,
    [switch]$Stop
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }

$envFile = Join-Path $root '.env.docker.local'
$composeMain = Join-Path $root 'docker-compose.yml'
$composeInfra = Join-Path $root 'docker-compose.infra.yml'
$pidFile = Join-Path $env:TEMP 'spenspra-dev-local-pids.json'

if ($Stop) {
    Write-Host 'Menghentikan seluruh proses dev lokal Spenspra...' -ForegroundColor Yellow
    if (Test-Path $pidFile) {
        try {
            $entries = Get-Content $pidFile -Raw | ConvertFrom-Json
            foreach ($entry in $entries) {
                if ($entry.pid) {
                    Write-Host ("  - Menghentikan {0} (PID {1})" -f $entry.name, $entry.pid)
                    & cmd /c "taskkill /PID $($entry.pid) /T /F >nul 2>&1"
                }
            }
        } catch {
            Write-Warning ("Gagal membaca file PID: {0}" -f $_.Exception.Message)
        }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    } else {
        Write-Host '  Tidak ada file PID lokal yang tercatat.' -ForegroundColor DarkGray
    }

    if (Test-Path $envFile) {
        Write-Host 'Menghentikan container Docker postgres & redis...' -ForegroundColor Yellow
        & docker compose --env-file $envFile -f $composeMain -f $composeInfra stop postgres redis
    }
    Write-Host 'Selesai.' -ForegroundColor Green
    exit 0
}

if (-not (Test-Path $envFile)) {
    Write-Error "File '.env.docker.local' tidak ditemukan. Salin dulu dari '.env.docker.local.example' (Copy-Item .env.docker.local.example .env.docker.local)."
    exit 1
}

# Parse .env.docker.local
$cfg = @{}
foreach ($rawLine in Get-Content $envFile) {
    $line = $rawLine.Trim()
    if (-not $line -or $line.StartsWith('#')) { continue }
    $eqIdx = $line.IndexOf('=')
    if ($eqIdx -le 0) { continue }
    $k = $line.Substring(0, $eqIdx).Trim()
    $v = $line.Substring($eqIdx + 1).Trim()
    if (($v.StartsWith('"') -and $v.EndsWith('"')) -or ($v.StartsWith("'") -and $v.EndsWith("'"))) {
        if ($v.Length -ge 2) { $v = $v.Substring(1, $v.Length - 2) }
    }
    $cfg[$k] = $v
}

function Get-Cfg {
    param([string]$Key, [string]$Default = '')
    if ($cfg.ContainsKey($Key) -and $cfg[$Key]) { return $cfg[$Key] }
    return $Default
}

$validModules = @('sso', 'elearning', 'rapor', 'kesiswaan', 'perpus')
$selected = @()
foreach ($m in $Modules) {
    foreach ($part in ($m -split ',')) {
        $clean = $part.Trim().ToLower()
        if ($clean -and ($selected -notcontains $clean)) {
            if ($validModules -notcontains $clean) {
                Write-Error "Modul tidak dikenal: '$clean'. Pilihan yang tersedia: $($validModules -join ', ')"
                exit 1
            }
            $selected += $clean
        }
    }
}
if ($selected.Count -eq 0) { $selected = $validModules }

$dbUser = Get-Cfg 'DB_USER' 'spenspra_local'
$dbPass = Get-Cfg 'DB_PASSWORD' 'spenspra_local_password'
$jwtSecret = Get-Cfg 'JWT_SECRET' 'spenspra-local-jwt-secret-change-this-32-chars'

$ssoDb = Get-Cfg 'SSO_DB_NAME' 'presdig_sso'
$raporDb = Get-Cfg 'RAPOR_DB_NAME' 'presdig_rapor'
$elearningDb = Get-Cfg 'ELEARNING_DB_NAME' 'presdig_elearning'
$kesiswaanDb = Get-Cfg 'KESISWAAN_DB_NAME' 'presdig_kesiswaan'
$perpusDb = Get-Cfg 'PERPUS_DB_NAME' 'perpusdig'

$ssoPort = Get-Cfg 'SSO_PORT' '3000'
$raporPort = Get-Cfg 'RAPOR_PORT' '3001'
$perpusPort = Get-Cfg 'PERPUS_PORT' '3002'
$elearningPort = Get-Cfg 'ELEARNING_PORT' '3004'
$kesiswaanPort = Get-Cfg 'KESISWAAN_PORT' '3005'

$ssoApiPort = Get-Cfg 'SSO_API_PORT' '8080'
$raporApiPort = Get-Cfg 'RAPOR_API_PORT' '8082'
$perpusApiPort = Get-Cfg 'PERPUS_API_PORT' '8083'
$elearningApiPort = Get-Cfg 'ELEARNING_API_PORT' '8084'
$kesiswaanApiPort = Get-Cfg 'KESISWAAN_API_PORT' '8085'

$aiProvider = Get-Cfg 'AI_PROVIDER' 'gemini'
$geminiApiKey = Get-Cfg 'GEMINI_API_KEY' ''
$aiApiKey = Get-Cfg 'AI_API_KEY' $geminiApiKey
$aiModelDoc = Get-Cfg 'AI_MODEL_DOC' 'gemini-2.5-flash'
$aiModelChat = Get-Cfg 'AI_MODEL_CHAT' 'gemini-2.5-flash-lite'
$aiModelBk = Get-Cfg 'AI_MODEL_BK' 'gemini-2.5-flash-lite'
$geminiModel = Get-Cfg 'GEMINI_MODEL' $aiModelBk
$waApiKey = Get-Cfg 'WA_API_KEY' ''

$privKeyFile = Join-Path $root 'shared\keys\jwt_private.pem'
$pubKeyFile = Join-Path $root 'shared\keys\jwt_public.pem'
$hasRsaKeys = (Test-Path $privKeyFile) -and (Test-Path $pubKeyFile)
$jwtPrivPath = if ($hasRsaKeys) { $privKeyFile } else { '' }
$jwtPubPath = if ($hasRsaKeys) { $pubKeyFile } else { '' }

function Get-NextDevCommand {
    param([string]$FeDir, [string]$Port)
    $localNext = Join-Path $FeDir 'node_modules\.bin\next.cmd'
    $rootNext = Join-Path $root 'node_modules\.bin\next.cmd'
    $bin = if (Test-Path $localNext) { $localNext } elseif (Test-Path $rootNext) { $rootNext } else { '' }
    if ($bin) {
        return "& '$($bin.Replace("'", "''"))' dev --turbopack -p $Port"
    }
    return "npx next dev --turbopack -p $Port"
}

if (-not $SkipInfra) {
    Write-Host 'Menyalakan infrastruktur lokal (postgres:5435 & redis:6379)...' -ForegroundColor Cyan
    & docker compose --env-file $envFile -f $composeMain -f $composeInfra up -d --no-build postgres redis
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    $migrateServices = @()
    if ($selected -contains 'sso') { $migrateServices += 'sso-migrate' }
    if ($selected -contains 'rapor') { $migrateServices += 'rapor-migrate' }
    if ($selected -contains 'perpus') { $migrateServices += 'perpus-migrate' }
    if ($selected -contains 'elearning') { $migrateServices += @('elearning-db-init', 'elearning-migrate') }
    if ($selected -contains 'kesiswaan') { $migrateServices += @('kesiswaan-db-init', 'kesiswaan-migrate') }

    if ($migrateServices.Count -gt 0) {
        Write-Host ("Menjalankan migrasi database ({0})..." -f ($migrateServices -join ', ')) -ForegroundColor Cyan
        & docker compose --env-file $envFile -f $composeMain -f $composeInfra up --no-build @migrateServices
        if ($LASTEXITCODE -ne 0) {
            Write-Warning 'Sebagian container migrasi berhenti dengan status non-zero; periksa log jika DB belum terinisialisasi.'
        }
    }
}

$moduleSpecs = @{
    sso = @{
        ApiDir = Join-Path $root 'sso\backend_fr\sso'
        ApiCmd = 'go run . serve'
        ApiTitle = 'Spenspra SSO API (8080)'
        ApiEnv = @{
            APP_NAME = 'sso'
            APP_ENV = 'local'
            APP_PORT = $ssoApiPort
            APP_POSTGRES_URL = "postgres://${dbUser}:${dbPass}@127.0.0.1:5435/${ssoDb}?sslmode=disable"
            APP_REDIS_ADDRESS = '127.0.0.1:6379'
            APP_REDIS_DB = '0'
            JWT_SECRET = $jwtSecret
            JWT_PRIVATE_KEY_PATH = $jwtPrivPath
            JWT_PUBLIC_KEY_PATH = $jwtPubPath
            APP_PORTAL_URL = "http://localhost:$ssoPort/login"
            WA_API_KEY = $waApiKey
        }
        FeDir = Join-Path $root 'sso\frontend_fr'
        FeCmd = (Get-NextDevCommand (Join-Path $root 'sso\frontend_fr') $ssoPort)
        FeTitle = 'Spenspra SSO Frontend (3000)'
        FeEnv = @{
            PORT = $ssoPort
            NEXT_PUBLIC_API_URL = "http://localhost:$ssoApiPort/api"
            NEXT_PUBLIC_RAPOR_API_URL = "http://localhost:$raporApiPort/api"
            NEXT_PUBLIC_PERPUS_API_URL = "http://localhost:$perpusApiPort/api"
            NEXT_PUBLIC_ELEARNING_API_URL = "http://localhost:$elearningApiPort/api"
            NEXT_PUBLIC_KESISWAAN_API_URL = "http://localhost:$kesiswaanApiPort/api/kesiswaan"
            NEXT_PUBLIC_RAPOR_URL = "http://localhost:$raporPort"
            NEXT_PUBLIC_PERPUS_URL = "http://localhost:$perpusPort"
            NEXT_PUBLIC_ELEARNING_URL = "http://localhost:$elearningPort"
            NEXT_PUBLIC_KESISWAAN_URL = "http://localhost:$kesiswaanPort"
            APP_PORTAL_URL = "http://localhost:$ssoPort/login"
        }
    }
    rapor = @{
        ApiDir = Join-Path $root 'rapor\backend_fr\rapor'
        ApiCmd = 'go run . serve'
        ApiTitle = 'Spenspra Rapor API (8082)'
        ApiEnv = @{
            APP_NAME = 'rapor'
            APP_ENV = 'local'
            APP_PORT = $raporApiPort
            APP_POSTGRES_URL = "postgres://${dbUser}:${dbPass}@127.0.0.1:5435/${raporDb}?sslmode=disable"
            APP_REDIS_ADDRESS = '127.0.0.1:6379'
            APP_REDIS_DB = '1'
            JWT_SECRET = $jwtSecret
            JWT_PUBLIC_KEY_PATH = $jwtPubPath
            SSO_API_URL = "http://127.0.0.1:$ssoApiPort"
            ELEARNING_API_URL = "http://127.0.0.1:$elearningApiPort"
            AI_PROVIDER = $aiProvider
            GEMINI_API_KEY = $geminiApiKey
            AI_API_KEY = $aiApiKey
            AI_MODEL_DOC = $aiModelDoc
            WA_API_KEY = $waApiKey
        }
        FeDir = Join-Path $root 'rapor\frontend_fr'
        FeCmd = (Get-NextDevCommand (Join-Path $root 'rapor\frontend_fr') $raporPort)
        FeTitle = 'Spenspra Rapor Frontend (3001)'
        FeEnv = @{
            PORT = $raporPort
            NEXT_PUBLIC_API_URL = "http://localhost:$raporApiPort/api"
            NEXT_PUBLIC_SSO_LOGIN_URL = "http://localhost:$ssoPort/login"
            NEXT_PUBLIC_RAPOR_URL = "http://localhost:$raporPort"
        }
    }
    elearning = @{
        ApiDir = Join-Path $root 'elearning\backend_fr\elearning'
        ApiCmd = 'go run . serve'
        ApiTitle = 'Spenspra E-Learning API (8084)'
        ApiEnv = @{
            APP_NAME = 'elearning'
            APP_ENV = 'local'
            APP_PORT = $elearningApiPort
            APP_POSTGRES_URL = "postgres://${dbUser}:${dbPass}@127.0.0.1:5435/${elearningDb}?sslmode=disable"
            APP_REDIS_ADDRESS = '127.0.0.1:6379'
            APP_REDIS_DB = '3'
            JWT_SECRET = $jwtSecret
            JWT_PUBLIC_KEY_PATH = $jwtPubPath
            SSO_API_URL = "http://127.0.0.1:$ssoApiPort"
        }
        FeDir = Join-Path $root 'elearning\frontend_fr'
        FeCmd = (Get-NextDevCommand (Join-Path $root 'elearning\frontend_fr') $elearningPort)
        FeTitle = 'Spenspra E-Learning Frontend (3004)'
        FeEnv = @{
            PORT = $elearningPort
            NEXT_PUBLIC_API_URL = "http://localhost:$elearningApiPort/api"
            NEXT_PUBLIC_SSO_LOGIN_URL = "http://localhost:$ssoPort/login"
            NEXT_PUBLIC_ELEARNING_URL = "http://localhost:$elearningPort"
        }
    }
    kesiswaan = @{
        ApiDir = Join-Path $root 'kesiswaan\backend_fr'
        ApiCmd = 'go run ./cmd/server'
        ApiTitle = 'Spenspra Kesiswaan API (8085)'
        ApiEnv = @{
            APP_NAME = 'kesiswaan'
            APP_ENV = 'local'
            APP_PORT = $kesiswaanApiPort
            APP_POSTGRES_URL = "postgres://${dbUser}:${dbPass}@127.0.0.1:5435/${kesiswaanDb}?sslmode=disable"
            APP_REDIS_ADDRESS = '127.0.0.1:6379'
            APP_REDIS_DB = '4'
            JWT_SECRET = $jwtSecret
            JWT_PUBLIC_KEY_PATH = $jwtPubPath
            SSO_API_URL = "http://127.0.0.1:$ssoApiPort"
            RAPOR_API_URL = "http://127.0.0.1:$raporApiPort"
            AI_PROVIDER = $aiProvider
            AI_API_KEY = $aiApiKey
            GEMINI_API_KEY = $geminiApiKey
            GEMINI_MODEL = $geminiModel
            AI_MODEL_DOC = $aiModelDoc
            AI_MODEL_CHAT = $aiModelChat
            AI_MODEL_BK = $aiModelBk
        }
        FeDir = Join-Path $root 'kesiswaan\frontend_fr'
        FeCmd = (Get-NextDevCommand (Join-Path $root 'kesiswaan\frontend_fr') $kesiswaanPort)
        FeTitle = 'Spenspra Kesiswaan Frontend (3005)'
        FeEnv = @{
            PORT = $kesiswaanPort
            NEXT_PUBLIC_API_URL = "http://localhost:$ssoApiPort/api"
            NEXT_PUBLIC_SSO_URL = "http://localhost:$ssoPort"
            NEXT_PUBLIC_SSO_LOGIN_URL = "http://localhost:$ssoPort/login"
            NEXT_PUBLIC_KESISWAAN_API_URL = "http://localhost:$kesiswaanApiPort/api/kesiswaan"
            NEXT_PUBLIC_KESISWAAN_URL = "http://localhost:$kesiswaanPort"
        }
    }
    perpus = @{
        ApiDir = Join-Path $root 'perpus\backend_fr\facerec'
        ApiCmd = 'go run . serve'
        ApiTitle = 'Spenspra Perpus API (8083)'
        ApiEnv = @{
            APP_NAME = 'perpus'
            APP_ENV = 'local'
            APP_PORT = $perpusApiPort
            APP_POSTGRES_URL = "postgres://${dbUser}:${dbPass}@127.0.0.1:5435/${perpusDb}?sslmode=disable"
            APP_REDIS_ADDRESS = '127.0.0.1:6379'
            APP_REDIS_DB = '2'
            JWT_SECRET = $jwtSecret
            JWT_PUBLIC_KEY_PATH = $jwtPubPath
            SSO_API_URL = "http://127.0.0.1:$ssoApiPort"
        }
        FeDir = Join-Path $root 'perpus\frontend_fr'
        FeCmd = (Get-NextDevCommand (Join-Path $root 'perpus\frontend_fr') $perpusPort)
        FeTitle = 'Spenspra Perpus Frontend (3002)'
        FeEnv = @{
            PORT = $perpusPort
            NEXT_PUBLIC_API_URL = "http://localhost:$perpusApiPort/api"
            NEXT_PUBLIC_SSO_LOGIN_URL = "http://localhost:$ssoPort/login"
            NEXT_PUBLIC_PERPUS_URL = "http://localhost:$perpusPort"
        }
    }
}

function Start-TrackedProcess {
    param(
        [string]$Title,
        [string]$WorkDir,
        [string]$CommandLine,
        [hashtable]$EnvVars
    )

    $lines = @()
    $escapedTitle = $Title.Replace("'", "''")
    $escapedDir = $WorkDir.Replace("'", "''")
    $lines += "`$Host.UI.RawUI.WindowTitle = '$escapedTitle'"
    $lines += "Set-Location -LiteralPath '$escapedDir'"
    foreach ($key in $EnvVars.Keys) {
        $val = [string]$EnvVars[$key]
        $escapedVal = $val.Replace("'", "''")
        $lines += "`$env:$key = '$escapedVal'"
    }
    $lines += "Write-Host '[$escapedTitle] Starting...' -ForegroundColor Cyan"
    $lines += $CommandLine

    $scriptText = ($lines -join "; ")
    $encoded = [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($scriptText))
    $proc = Start-Process -FilePath 'powershell.exe' -ArgumentList @('-NoExit', '-EncodedCommand', $encoded) -PassThru
    return [PSCustomObject]@{ name = $Title; pid = $proc.Id }
}

$pids = @()
foreach ($mod in $selected) {
    $spec = $moduleSpecs[$mod]
    Write-Host ("Menjalankan modul '{0}'..." -f $mod) -ForegroundColor Cyan

    $pids += Start-TrackedProcess -Title $spec.ApiTitle -WorkDir $spec.ApiDir -CommandLine $spec.ApiCmd -EnvVars $spec.ApiEnv

    $feHasNext = (Test-Path (Join-Path $spec.FeDir 'node_modules\.bin\next.cmd')) -or (
        ($mod -ne 'kesiswaan') -and (Test-Path (Join-Path $root 'node_modules\.bin\next.cmd'))
    )
    if (-not $feHasNext) {
        Write-Warning ("Frontend '{0}' belum memiliki node_modules. Jalankan 'cd ""{1}""; npm install' saat internet stabil untuk menyalakannya." -f $mod, $spec.FeDir)
    } else {
        $pids += Start-TrackedProcess -Title $spec.FeTitle -WorkDir $spec.FeDir -CommandLine $spec.FeCmd -EnvVars $spec.FeEnv
    }
}

$pids | ConvertTo-Json | Set-Content -Path $pidFile -Encoding UTF8

Write-Host ''
Write-Host '=== Spenspra Local Dev Berjalan ===' -ForegroundColor Green
if ($selected -contains 'sso')       { Write-Host ("  SSO / Menu Utama  : http://localhost:{0}  (API :{1})" -f $ssoPort, $ssoApiPort) }
if ($selected -contains 'rapor')     { Write-Host ("  e-Rapor           : http://localhost:{0}  (API :{1})" -f $raporPort, $raporApiPort) }
if ($selected -contains 'elearning') { Write-Host ("  Spenspra Belajar  : http://localhost:{0}  (API :{1})" -f $elearningPort, $elearningApiPort) }
if ($selected -contains 'kesiswaan') { Write-Host ("  Kesiswaan & BK    : http://localhost:{0}  (API :{1})" -f $kesiswaanPort, $kesiswaanApiPort) }
if ($selected -contains 'perpus')    { Write-Host ("  e-Perpustakaan    : http://localhost:{0}  (API :{1})" -f $perpusPort, $perpusApiPort) }
Write-Host ''
Write-Host 'Untuk menghentikan semua proses & database lokal:' -ForegroundColor Yellow
Write-Host '  .\dev-local.ps1 -Stop'
