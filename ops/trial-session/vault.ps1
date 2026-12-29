# No session material in arguments or diagnostic streams. Only the parent process
# reads stdout over a private pipe. This helper is never used as a shell command.
[CmdletBinding()]
param(
 [Parameter(Mandatory)][ValidateSet('read','store','remove','exists')][string] $Action,
 [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{64}$')][string] $Binding,
 [Parameter(Mandatory)][ValidateSet('trial','selftest')][string] $Scope
)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$WarningPreference='SilentlyContinue'
$VerbosePreference='SilentlyContinue'
$DebugPreference='SilentlyContinue'
Set-StrictMode -Version Latest
$clear=$null
$staging=$null
$inputBytes=$null
try {
 if (!$IsWindows -or ![Console]::IsInputRedirected -or ![Console]::IsOutputRedirected) { throw 'pipe' }
 $base=[Environment]::GetFolderPath([Environment+SpecialFolder]::LocalApplicationData)
 if (!$base) { throw 'storage' }
 $directory=[IO.Path]::Combine($base,"Dayling-QA-$Scope-v1")
 $self=[Security.Principal.WindowsIdentity]::GetCurrent().User
 if (![IO.Directory]::Exists($directory)) {
  if ($Action -ne 'store') { exit 3 }
  $acl=[Security.AccessControl.DirectorySecurity]::new()
  $acl.SetOwner($self)
  $acl.SetAccessRuleProtection($true,$false)
  $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($self,'FullControl','ObjectInherit,ContainerInherit','None','Allow'))
  [IO.FileSystemAclExtensions]::Create([IO.DirectoryInfo]::new($directory),$acl)
 }
 function Assert-DaylingPrivatePath([string] $ItemPath,[bool] $IsFolder){
  $item=if($IsFolder){[IO.DirectoryInfo]::new($ItemPath)}else{[IO.FileInfo]::new($ItemPath)}
  if (!$item.Exists -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw 'unsafe path'}
  $a=[IO.FileSystemAclExtensions]::GetAccessControl($item)
  if($a.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $self.Value){throw 'owner'}
  if($IsFolder -and !$a.AreAccessRulesProtected){throw 'inherited'}
  foreach($rule in $a.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])){
   if($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Value -ne $self.Value){throw 'acl'}
  }
 }
 Assert-DaylingPrivatePath $directory $true
 $file=[IO.Path]::Combine($directory,"$Binding.bin")
 if([IO.File]::Exists($file)){Assert-DaylingPrivatePath $file $false}
 elseif($Action -ne 'store'){exit 3}
 $entropy=[Text.Encoding]::UTF8.GetBytes("Dayling/trial/v1/$Scope/$Binding")
 $mode=[Security.Cryptography.DataProtectionScope]::CurrentUser
 switch($Action){
  'exists'{exit 0}
  'read'{
   if(([IO.FileInfo]::new($file)).Length -gt 32768){throw 'size'}
   $clear=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$entropy,$mode)
   if(!$clear -or $clear.Length -gt 12288){throw 'payload'}
   $output=[Console]::OpenStandardOutput()
   $output.Write($clear,0,$clear.Length)
   $output.Flush()
  }
  'store'{
   $inputBytes=[IO.MemoryStream]::new()
   [Console]::OpenStandardInput().CopyTo($inputBytes)
   if($inputBytes.Length -lt 1 -or $inputBytes.Length -gt 12288){throw 'payload'}
   $clear=$inputBytes.ToArray()
   $protected=[Security.Cryptography.ProtectedData]::Protect($clear,$entropy,$mode)
   $staging=[IO.Path]::Combine($directory,([Guid]::NewGuid().ToString('N')+'.pending'))
   $stream=[IO.File]::Open($staging,'CreateNew','Write','None')
   try{$stream.Write($protected,0,$protected.Length);$stream.Flush($true)}finally{$stream.Dispose()}
   Assert-DaylingPrivatePath $staging $false
   [IO.File]::Move($staging,$file,$true)
   $staging=$null
  }
  'remove'{[IO.File]::Delete($file)}
 }
}catch{exit 4}
finally{
 if($null -ne $clear){[Array]::Clear($clear,0,$clear.Length)}
 if($null -ne $inputBytes){
  $raw=$inputBytes.GetBuffer()
  [Array]::Clear($raw,0,$raw.Length)
  $inputBytes.Dispose()
 }
 if($null -ne $staging -and [IO.File]::Exists($staging)){[IO.File]::Delete($staging)}
}
exit 0
