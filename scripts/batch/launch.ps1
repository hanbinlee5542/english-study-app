# Run one finite batch locally, without depending on a terminal or ChatGPT.
[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet('voice','guard','content','recheck','aliases','resume','sample','status','export')][string]$Action,
  [Parameter(Mandatory)][ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9_-]{0,58}$')][string]$Name,
  [ValidateSet('audio-engine','sentence-engine','voice-inspect')][string]$Engine='audio-engine',
  [ValidatePattern('^\.local/[a-zA-Z0-9/_-]+\.json$')][string]$Plan,
  [int]$Count=12,[string]$Delay='0',[int]$Jobs=2,[int]$Size=64,[switch]$Cuda
)
$ErrorActionPreference='Stop'
$project=(Resolve-Path -LiteralPath "$PSScriptRoot/../..").Path
Set-Location -LiteralPath $project
$job=".local/batches/$Name"
if ($Delay -notmatch '^\d+(\.\d+)?$') { throw 'Invalid delay' }
$env:OMP_NUM_THREADS='1'
$env:OPENBLAS_NUM_THREADS='1'
$env:MKL_NUM_THREADS='1'
$env:HF_HUB_OFFLINE='1'
$env:TRANSFORMERS_OFFLINE='1'
$env:PYTHONUTF8='1'
$python=(Resolve-Path -LiteralPath ".local/$Engine/Scripts/python.exe").Path
$cmdParts=@('-B','-u','scripts/batch/flow.py',$Action,'--dir',$job)
if($Action -in @('status','export')){
  & $python @cmdParts
  exit $LASTEXITCODE
}
if(!(Test-Path -LiteralPath $job)){ New-Item -ItemType Directory -Path $job|Out-Null }
if(Test-Path -LiteralPath "$job/status.json"){
  $status=(& $python -B scripts/batch/flow.py status --dir $job)|ConvertFrom-Json
  if ($LASTEXITCODE) {throw 'Could not read state'}
  if ($status.locked) {Write-Output "Already active. PID $($status.pid)";return}
  if ($Action -eq 'resume'){
    $found=$false
    foreach($envName in @('audio-engine','sentence-engine','voice-inspect')){
      $candidate=".local/$envName/Scripts/python.exe"
      if ((Test-Path -LiteralPath $candidate) -and (Resolve-Path -LiteralPath $candidate).Path -eq $status.python){
        $python=$status.python
        $found=$true
      }
    }
    if(!$found){throw 'Restore the original local Python environment first'}
  }
}
if ($Action -eq 'resume' -and !(Test-Path -LiteralPath "$job/status.json")){throw 'No saved command'}
if($Plan){$cmdParts+=@('--plan',$Plan)}
if($Cuda){$cmdParts+='--cuda'}
$cmdParts+=@('--jobs',$Jobs,'--count',$Count,'--size',$Size,'--delay',$Delay)
$stamp=[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss-ffff')
$proc=Start-Process -FilePath $python -ArgumentList $cmdParts -WorkingDirectory $project -WindowStyle Hidden -PassThru -RedirectStandardOutput "$job/$stamp.out.log" -RedirectStandardError "$job/$stamp.err.log"
[pscustomobject]@{launcher=$PID;started=[DateTime]::UtcNow.ToString('o');wrapper=$proc.Id;action=$Action;folder=$job;log="$stamp.out.log";errors="$stamp.err.log"} | ConvertTo-Json -Compress | Tee-Object -FilePath "$job/launch-$stamp.json"
