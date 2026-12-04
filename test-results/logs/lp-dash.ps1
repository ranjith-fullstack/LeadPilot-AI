$ErrorActionPreference = "Stop"
$loginOut = Get-Content -Raw "D:\LeadPilot AI\test-results\logs\login-e2e-out.json" | ConvertFrom-Json
$token = $loginOut.data.accessToken
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrfResp = Invoke-WebRequest -Uri "http://127.0.0.1:4000/api/v1/auth/csrf" -WebSession $session -Method Get -UseBasicParsing
$csrf = ($csrfResp.Content | ConvertFrom-Json).data.csrfToken
$orgId = "02289288-28f8-40c9-ae87-8b07e26ba34f"
$dash = Invoke-RestMethod -Uri ("http://127.0.0.1:4000/api/v1/dashboard/summary?organizationId=" + $orgId) -WebSession $session -Method Get -Headers @{ Authorization = "Bearer " + $token }
Write-Output ("DASHBOARD_SUCCESS=" + $dash.success)
Write-Output ($dash | ConvertTo-Json -Depth 30)
