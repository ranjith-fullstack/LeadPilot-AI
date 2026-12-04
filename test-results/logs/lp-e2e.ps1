$ErrorActionPreference = "Stop"
$loginOut = Get-Content -Raw "D:\LeadPilot AI\test-results\logs\login-e2e-out.json" | ConvertFrom-Json
$token = $loginOut.data.accessToken
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$csrfResp = Invoke-WebRequest -Uri "http://127.0.0.1:4000/api/v1/auth/csrf" -WebSession $session -Method Get -UseBasicParsing
$csrf = ($csrfResp.Content | ConvertFrom-Json).data.csrfToken
$orgBody = '{"name":"Demo E2E Org","website":"","industry":"","country":"","timezone":""}'
$org = Invoke-RestMethod -Uri "http://127.0.0.1:4000/api/v1/organizations" -WebSession $session -Method Post -Headers @{ Authorization = "Bearer " + $token; "X-CSRF-Token" = $csrf } -ContentType "application/json" -Body $orgBody
Write-Output ("ORG_CREATE_STATUS=" + $org.success)
Write-Output ($org | ConvertTo-Json -Depth 20)
