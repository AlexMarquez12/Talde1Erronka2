Import-Module ActiveDirectory
Write-Host "1. Bekadunak OUko erabiltzaileak" -ForegroundColor Cyan
Get-ADUser -Filter * -SearchBase "OU=Bekadunak,OU=Departamentuak,DC=biohealth,DC=local" | Select-Object Name, Enabled | Out-Host
Write-Host "2. Desgaitutako kontuak" -ForegroundColor Cyan
Get-ADUser -Filter 'Enabled -eq $false' | Select-Object Name | Out-Host
Write-Host "3. bekadunak taldeko kideak" -ForegroundColor Cyan
Get-ADGroupMember bekadunak | Sort-Object Name | Select-Object Name | Out-Host
Write-Host "4. OUak" -ForegroundColor Cyan
Get-ADOrganizationalUnit -Filter * | Select-Object Name | Out-Host
Write-Host "5. Ekipoak" -ForegroundColor Cyan
Get-ADComputer -Filter * -Properties OperatingSystem | Select-Object Name, OperatingSystem | Out-Host
