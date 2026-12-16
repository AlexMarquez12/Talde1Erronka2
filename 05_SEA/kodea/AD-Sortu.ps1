Import-Module ActiveDirectory
$oinarria = "OU=Departamentuak,DC=biohealth,DC=local"
try { New-ADOrganizationalUnit -Name "Bekadunak" -Path $oinarria -ErrorAction Stop } catch { Write-Warning "OU hori badago: $($_.Exception.Message)" }
New-ADGroup -Name "bekadunak" -GroupScope Global -Path "OU=Bekadunak,$oinarria"
$pass = Read-Host "Pasahitza" -AsSecureString
"bekadun1","bekadun2" | ForEach-Object {
  New-ADUser -Name $_ -SamAccountName $_ -Path "OU=Bekadunak,$oinarria" -AccountPassword $pass -Enabled $true
  Add-ADGroupMember -Identity "bekadunak" -Members $_
}
