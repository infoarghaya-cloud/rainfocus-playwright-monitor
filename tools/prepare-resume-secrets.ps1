param(
  [Parameter(Mandatory = $true)]
  [string]$ResumePath
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path -LiteralPath $ResumePath)) {
  throw "Resume file not found: $ResumePath"
}
$bytes = [System.IO.File]::ReadAllBytes((Resolve-Path -LiteralPath $ResumePath))
$base64 = [Convert]::ToBase64String($bytes)
$mid = [Math]::Ceiling($base64.Length / 2)
$part1 = $base64.Substring(0, $mid)
$part2 = $base64.Substring($mid)

Write-Output "Create these two GitHub repository secrets:"
Write-Output ""
Write-Output "Secret name: RESUME_B64_PART1"
Write-Output $part1
Write-Output ""
Write-Output "Secret name: RESUME_B64_PART2"
Write-Output $part2
Write-Output ""
Write-Output "Do not paste the encoded contents into chat or commit them to GitHub."
