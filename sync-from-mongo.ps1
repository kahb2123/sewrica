param(
  [string]$SinceDate = "2 days ago"
)

$proto = "https"
$domain = "github.com"
$user = "kahb2123"
$feUrl = "${proto}://${domain}/${user}/sewrica-cafe-frontend.git"
$beUrl = "${proto}://${domain}/${user}/sewrica-cafe-backend.git"

if (-not (git remote | Select-String "^mongo-frontend$")) { git remote add mongo-frontend $feUrl } else { git remote set-url mongo-frontend $feUrl }
if (-not (git remote | Select-String "^mongo-backend$")) { git remote add mongo-backend $beUrl } else { git remote set-url mongo-backend $beUrl }

git fetch mongo-frontend
git fetch mongo-backend

# 1. Sync Frontend files as raw UTF-8 (protects .env, package.json, api.js)
$feFiles = git log mongo-frontend/main --since="$SinceDate" --name-only --pretty=format:"" |
  Where-Object { $_ -ne "" -and $_ -notmatch "^(\.env|package.*\.json|src/services/api\.js)" } |
  Sort-Object -Unique

foreach ($file in $feFiles) {
  $dest = "sewrica-cafe-frontend/$file"
  $dir = Split-Path $dest -Parent
  if (!(Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  cmd /c "git show mongo-frontend/main:$file > `"$dest`""
  Write-Host "Frontend synced: $file" -ForegroundColor Cyan
}

# 2. Sync Backend controllers/routes/services as raw UTF-8 (protects MySQL config, models, authController, server.js)
$beFiles = git log mongo-backend/master --since="$SinceDate" --name-only --pretty=format:"" |
  Where-Object {
    $_ -ne "" -and
    $_ -notmatch "^(src/config/database\.js|src/models/|src/controllers/authController\.js|server\.js|\.env|package.*\.json)" -and
    $_ -notmatch "\.test\.js$"
  } |
  Sort-Object -Unique

foreach ($file in $beFiles) {
  $dest = "sewrica-cafe-backend/$file"
  $dir = Split-Path $dest -Parent
  if (!(Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  cmd /c "git show mongo-backend/master:$file > `"$dest`""

  # Auto-replace mongoose.Types.ObjectId.isValid(...) so synced routes never crash MySQL
  $fullPath = (Resolve-Path $dest).Path
  $code = [System.IO.File]::ReadAllText($fullPath)
  if ($code -match "require\(['""]mongoose['""]\)") {
    $code = $code -replace "const mongoose = require\(['""]mongoose['""]\);", "const isValidObjectId = (id) => /^[a-f\d]{24}$/i.test(String(id || ''));"
    $code = $code.Replace("mongoose.Types.ObjectId.isValid(", "isValidObjectId(")
    [System.IO.File]::WriteAllText($fullPath, $code, (New-Object System.Text.UTF8Encoding $false))
    Write-Host "Backend synced & sanitized (removed mongoose): $file" -ForegroundColor Yellow
  } else {
    Write-Host "Backend synced:  $file" -ForegroundColor Green
  }
}

# 3. Warn if any new/modified model or remaining mongoose import exists
$newModels = git log mongo-backend/master --since="$SinceDate" --name-only --pretty=format:"" -- src/models/ | Sort-Object -Unique
if ($newModels) {
  Write-Host "`n⚠️ New/modified MongoDB models detected (update MySQL createModel manually if needed):" -ForegroundColor Yellow
  $newModels | ForEach-Object { Write-Host "   - $_" -ForegroundColor Yellow }
}

$leftoverMongoose = Select-String -Path "sewrica-cafe-backend\src\**\*.js" -Pattern "require\(['""]mongoose['""]\)"
if ($leftoverMongoose) {
  Write-Host "`n❌ Remaining mongoose import found! Fix before pushing:" -ForegroundColor Red
  $leftoverMongoose | ForEach-Object { Write-Host "   $($_.Path):$($_.LineNumber)" -ForegroundColor Red }
  exit 1
}

# 4. Syntax check backend before committing
Get-ChildItem -Path "sewrica-cafe-backend\src" -Filter "*.js" -Recurse | ForEach-Object { node --check $_.FullName }
node --check "sewrica-cafe-backend\server.js"
Write-Host "`n✅ Sync & syntax checks passed!" -ForegroundColor Green