param(
    [string]$Add = "",
    [string]$Replace = "",
    [string]$Remove = "",
    [switch]$Full
)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$cfgPath = Join-Path $here "deploy-config.ps1"
if (-not (Test-Path $cfgPath)) {
    Write-Host "Missing deploy-config.ps1"
    exit 1
}
. $cfgPath
if (-not $FtpHost) { Write-Host "Fill deploy-config.ps1"; exit 1 }

$local = if ($LocalFolder) { $LocalFolder } else { $here }
$local = (Resolve-Path $local).Path
$remoteRoot = if ($RemoteFolder) { $RemoteFolder.TrimEnd("/") } else { "/htdocs" }

function New-Ftp($uri, $method) {
    $r = [System.Net.FtpWebRequest]::Create($uri)
    $r.Credentials = New-Object System.Net.NetworkCredential($FtpUser, $FtpPass)
    $r.Method = $method
    $r.UseBinary = $true
    $r.UsePassive = $true
    $r.KeepAlive = $false
    $r.Timeout = 120000
    return $r
}

function FtpList($dirUri) {
    try {
        $req = New-Ftp $dirUri ([System.Net.WebRequestMethods+Ftp]::ListDirectory)
        $resp = $req.GetResponse()
        $sr = New-Object IO.StreamReader($resp.GetResponseStream())
        $text = $sr.ReadToEnd()
        $sr.Close(); $resp.Close()
        return @($text -split "`r?`n" | Where-Object { $_ -and $_ -ne "." -and $_ -ne ".." })
    }
    catch { return @() }
}

function FtpDelTree($dirUri) {
    foreach ($name in (FtpList $dirUri)) {
        $child = $dirUri.TrimEnd("/") + "/" + $name
        try {
            $del = New-Ftp $child ([System.Net.WebRequestMethods+Ftp]::DeleteFile)
            $del.GetResponse().Close()
            Write-Host ("  del " + $name)
        }
        catch {
            FtpDelTree $child
            try {
                $rm = New-Ftp $child ([System.Net.WebRequestMethods+Ftp]::RemoveDirectory)
                $rm.GetResponse().Close()
            }
            catch {}
        }
    }
}

function FtpPut($localFile, $remoteUri) {
    $req = New-Ftp $remoteUri ([System.Net.WebRequestMethods+Ftp]::UploadFile)
    $bytes = [IO.File]::ReadAllBytes($localFile)
    $req.ContentLength = $bytes.Length
    $s = $req.GetRequestStream()
    $s.Write($bytes, 0, $bytes.Length)
    $s.Close()
    $req.GetResponse().Close()
}

function FtpMkdir($remoteUri) {
    try {
        $mk = New-Ftp $remoteUri ([System.Net.WebRequestMethods+Ftp]::MakeDirectory)
        $mk.GetResponse().Close()
    }
    catch {}
}

function Put-One($name) {
    $lp = $name
    if (-not (Test-Path $lp)) { $lp = Join-Path $local $name }
    if (-not (Test-Path $lp)) { throw ("Not found: " + $name) }
    $lp = (Resolve-Path $lp).Path
    $rel = $lp.Substring($local.Length).TrimStart("\", "/")
    if (-not $rel) { $rel = Split-Path $lp -Leaf }
    $remotePath = $remoteRoot + "/" + ($rel -replace "\\", "/")
    $dir = Split-Path $remotePath -Parent
    if ($dir -ne $remoteRoot) { FtpMkdir ("ftp://" + $FtpHost + $dir) }
    Write-Host ("  put " + $rel)
    FtpPut $lp ("ftp://" + $FtpHost + $remotePath)
}

$one = $Add
if ($Replace) { $one = $Replace }

if ($Remove) {
    $rel = ($Remove -replace "\\", "/").TrimStart("/")
    $uri = "ftp://" + $FtpHost + $remoteRoot + "/" + $rel
    Write-Host ("DELETE " + $rel)
    $req = New-Ftp $uri ([System.Net.WebRequestMethods+Ftp]::DeleteFile)
    $req.GetResponse().Close()
    Write-Host "Removed"
    exit 0
}

if ($one) {
    Write-Host ("ADD/REPLACE " + $one)
    Put-One $one
    Write-Host "Done"
    exit 0
}

if ($Full) {
    Write-Host ("FULL RESET " + $remoteRoot)
    FtpDelTree ("ftp://" + $FtpHost + $remoteRoot)
}

$skip = @(".git", "deploy-config.ps1", "deploy-config.example.ps1", "deploy-infinityfree.ps1", "node_modules", ".htaccess")
Write-Host ("UPLOAD ALL " + $local)
Get-ChildItem -Path $local -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($local.Length).TrimStart("\", "/")
    $name = $_.Name
    if ($name -eq ".htaccess" -or $name -like "deploy-*.ps1") {
        Write-Host ("  skip " + $name)
        return
    }
    $parts = $rel -split "[\\/]"
    $bad = $false
    foreach ($s in $skip) { if ($parts -contains $s) { $bad = $true } }
    if ($bad) { return }
    $remotePath = $remoteRoot + "/" + ($rel -replace "\\", "/")
    $dir = Split-Path $remotePath -Parent
    if ($dir -ne $remoteRoot) { FtpMkdir ("ftp://" + $FtpHost + $dir) }
    Write-Host ("  put " + $rel)
    try {
        FtpPut $_.FullName ("ftp://" + $FtpHost + $remotePath)
    }
    catch {
        Write-Host ("  FAIL " + $rel + " :: " + $_.Exception.Message)
    }
}
Write-Host "Done. Upload .htaccess in InfinityFree File Manager if you need /play"