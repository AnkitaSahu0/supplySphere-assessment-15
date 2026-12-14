# Starts SupplySphere Python Planning Service (:8015), Express Core API (:4015), and Next.js Web UI (:3015)
$ErrorActionPreference = "Stop"

$env:PORT = "4015"
$env:PYTHON_SERVICE_URL = "http://127.0.0.1:8015"
$env:CORS_ORIGIN = "http://localhost:3015,http://127.0.0.1:3015"
$env:NEXT_PUBLIC_API_URL = "http://127.0.0.1:4015/api/v1"

Write-Host "Starting SupplySphere services..."
$py = Start-Process -FilePath "apps\python-service\.venv\Scripts\python.exe" -ArgumentList "-m","uvicorn","app.main:app","--app-dir","apps/python-service","--host","127.0.0.1","--port","8015" -PassThru
$api = Start-Process -FilePath "node" -ArgumentList "apps/api/dist/server.js" -PassThru
$web = Start-Process -FilePath "node" -ArgumentList "node_modules/next/dist/bin/next","start","apps/web","-p","3015" -PassThru

Write-Host "SupplySphere running:" -ForegroundColor Green
Write-Host "  Web UI:             http://127.0.0.1:3015"
Write-Host "  Core API:           http://127.0.0.1:4015"
Write-Host "  API Docs (Swagger): http://127.0.0.1:4015/api/docs"
Write-Host "  Planning Service:   http://127.0.0.1:8015/health"
Write-Host "Press Ctrl+C to stop all services."

try {
  Wait-Process -Id $py.Id,$api.Id,$web.Id
} finally {
  Stop-Process -Id $py.Id,$api.Id,$web.Id -Force -ErrorAction SilentlyContinue
}
