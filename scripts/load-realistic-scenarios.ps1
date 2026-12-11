[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
if (!(Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker CLI is missing. Open Docker Desktop and enable its Linux engine.'
}

Push-Location $repoRoot
try {
    $envPath = Join-Path $repoRoot '.env'
    if (!(Test-Path -LiteralPath $envPath)) {
        throw 'Missing .env in repository root. Start Docker stack first (.\scripts\docker-dev.ps1 up).'
    }

    $envMap = @{}
    foreach ($line in Get-Content -LiteralPath $envPath) {
        if ($line -match '^\s*([^#=]+?)\s*=\s*(.*)\s*$') {
            $envMap[$matches[1]] = $matches[2]
        }
    }
    $pgDb = if ($envMap['POSTGRES_DB']) { $envMap['POSTGRES_DB'] } else { 'tass' }
    $pgUser = if ($envMap['POSTGRES_USER']) { $envMap['POSTGRES_USER'] } else { 'tass' }

    $compose = @('compose', '-p', 'tass-dev', '-f', (Join-Path $repoRoot 'compose.yaml'), '--env-file', $envPath)
    $sqlPath = Join-Path $PSScriptRoot 'seed-realistic-scenarios.sql'
    $cid = (& docker @compose ps -q postgres).Trim()
    if (!$cid) {
        throw 'PostgreSQL container is not running. Start Docker first (.\scripts\docker-dev.ps1 up).'
    }

    # Copy UTF-8 SQL directly into container to avoid Windows PowerShell 5.1 ASCII pipe corruption
    & docker cp $sqlPath "${cid}:/tmp/seed-realistic-scenarios.sql"
    if ($LASTEXITCODE -ne 0) {
        throw 'Failed to copy SQL script into PostgreSQL container.'
    }
    try {
        & docker @compose exec -T postgres psql -U $pgUser -d $pgDb -v ON_ERROR_STOP=1 -f /tmp/seed-realistic-scenarios.sql
        if ($LASTEXITCODE -ne 0) {
            throw 'Failed to load realistic scenarios into Docker PostgreSQL.'
        }
    } finally {
        & docker @compose exec -T postgres rm -f /tmp/seed-realistic-scenarios.sql *> $null
    }

    Write-Host ''
    Write-Host 'Loaded realistic scenarios into school FE09_UNIFORM_V1:'
    Write-Host '  1) HK2 2026-2027 -> REAL_MULTI_BALANCED (9 classes, Grades 10-12, Math + Physics, R/C/F/decimal/ON_LEAVE)'
    Write-Host '  2) HK1 2027-2028 -> REAL_SHORTAGE_CAP   (9 classes, Chemistry 27 periods vs 1 teacher cap 21 -> Z=2 unassigned)'
    Write-Host ''
    Write-Host 'Use Rule Set: REAL_THPT_RULES_V1 and Optimization Config: REAL_FIVE_STAGE_CFG when initializing DRAFT.'
} finally {
    Pop-Location
}
