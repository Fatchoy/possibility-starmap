# 推送到 GitHub Pages：https://fatchoy.github.io/possibility-starmap/
Set-Location $PSScriptRoot
git add -A
git commit -m ("update " + (Get-Date -Format "yyyy-MM-dd HH:mm"))
git push
Write-Host "已推送，约 1 分钟后线上生效。" -ForegroundColor Green
