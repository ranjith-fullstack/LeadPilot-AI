$loginOut = Get-Content "D:\LeadPilot AI\test-results\logs\login-e2e-out.json" -Raw | ConvertFrom-Json
$token = $loginOut.data.accessToken
Write-Output ("TOKEN=" + $token)
$headers = @{ Authorization = "Bearer $token" }
$r = Invoke-WebRequest -Uri "http://127.0.0.1:4000/api/v1/auth/me" -Headers $headers -Method Get -UseBasicParsing
Write-Output ("STATUS=" + $r.StatusCode)
Write-Output $r.Content
