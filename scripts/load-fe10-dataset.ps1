[CmdletBinding()]
param(
    [string]$OutManifest = '.runtime/fe10-dataset-manifest.json'
)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
if (!(Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker CLI is missing. Install Docker Desktop and enable its Linux engine.'
}

Push-Location $repoRoot
try {
    $envPath = Join-Path $repoRoot '.env'
    if (!(Test-Path -LiteralPath $envPath)) {
        throw 'Missing .env in repository root. Copy .env.example to .env and start Docker first (.\scripts\docker-dev.ps1 up).'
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
    $sqlPath = Join-Path $PSScriptRoot 'seed-fe10-uniform.sql'
    $cid = (& docker @compose ps -q postgres).Trim()
    if (!$cid) {
        throw 'PostgreSQL container is not running. Start Docker first (.\scripts\docker-dev.ps1 up).'
    }

    # Copy UTF-8 SQL directly into container to avoid Windows PowerShell 5.1 ASCII pipe corruption
    & docker cp $sqlPath "${cid}:/tmp/seed-fe10-uniform.sql"
    if ($LASTEXITCODE -ne 0) {
        throw 'Failed to copy FE09_UNIFORM_V1 SQL into PostgreSQL container.'
    }
    try {
        $outputLines = & docker @compose exec -T postgres psql -U $pgUser -d $pgDb -v ON_ERROR_STOP=1 -t -A -q -f /tmp/seed-fe10-uniform.sql
        if ($LASTEXITCODE -ne 0) {
            throw 'Failed to load FE09_UNIFORM_V1 dataset into Docker PostgreSQL.'
        }
    } finally {
        & docker @compose exec -T postgres rm -f /tmp/seed-fe10-uniform.sql *> $null
    }

    $manifestLine = ($outputLines | Where-Object { $_ -and $_.Trim().StartsWith('{') } | Select-Object -Last 1)
    if (!$manifestLine) {
        throw 'Dataset script completed without emitting a JSON manifest.'
    }

    $parsedManifest = $manifestLine | ConvertFrom-Json
    $outFile = Join-Path $repoRoot $OutManifest
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $outFile) | Out-Null
    ($parsedManifest | ConvertTo-Json -Depth 10) | Set-Content -LiteralPath $outFile -Encoding UTF8

    Write-Host "Loaded FE09_UNIFORM_V1 dataset. Manifest saved to $OutManifest"
    Write-Host "school_id=$($parsedManifest.school_id), semester_id=$($parsedManifest.semester_id), round_id=$($parsedManifest.round_id)"
    Write-Host ''
    Write-Host 'Next steps (local .env, never commit credentials):'
    Write-Host '1. Set TASS_BOOTSTRAP_ADMIN_LOGIN, TASS_BOOTSTRAP_ADMIN_PASSWORD, and TASS_BOOTSTRAP_ADMIN_SCHOOL_CODE=FE09_UNIFORM_V1 in .env'
    Write-Host '2. Restart backend: .\scripts\docker-dev.ps1 up'
    Write-Host '3. Log in as the bootstrap ADMINISTRATOR and create ACADEMIC_MANAGER (with grade_id/academic_year_id scope) and TEACHER accounts via /admin/accounts or POST /api/admin/accounts.'
} finally {
    Pop-Location
}
