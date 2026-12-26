# PowerShell 7, JDK 17+, Android SDK 35
param(
    [string]$Tools = "$env:ANDROID_HOME\build-tools\35.0.0",
    [string]$Platform = "$env:ANDROID_HOME\platforms\android-35",
    [string]$Keys = "$HOME\.android\skilltree-release"
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location "$PSScriptRoot\.."
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
[xml]$manifest = Get-Content android/AndroidManifest.xml -Raw
if ($manifest.manifest.versionName -ne $version) { throw 'Android version mismatch' }
$jar = (Resolve-Path "$Platform\android.jar").Path
$work = (New-Item -ItemType Directory "release/android-$version/$([guid]::NewGuid())").FullName
$apk = "$work\SkillTree-$version-android.apk"
New-Item -ItemType Directory "$work\res\drawable-nodpi","$work\classes" | Out-Null
Copy-Item public/icon192.png "$work\res\drawable-nodpi\icon.png"
npm.cmd run build:android
foreach ($file in Get-ChildItem android-dist -File -Recurse) {
    $path = [IO.Path]::GetRelativePath("$PWD\android-dist", $file.FullName).Replace('\','/')
    if ($path -cnotmatch '^(index\.html|tree\.svg|icon(192|512)\.png|plan\.(example|schema)\.json|assets/(index|excel|skyline)-[\w-]+\.(js|css|svg))$') {
        throw "Unexpected asset: $path"
    }
}
javac -encoding UTF-8 --release 8 -classpath $jar -d "$work\classes" android/MainActivity.java
jar cf "$work\app.jar" -C "$work\classes" .
java -cp "$Tools\lib\d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $jar --output $work "$work\app.jar"
& "$Tools\aapt2.exe" compile --dir "$work\res" -o "$work\resources.zip"
& "$Tools\aapt2.exe" link -I $jar --manifest android/AndroidManifest.xml -o "$work\base.apk" "$work\resources.zip"
# Use jar for assets so nested ZIP entries use forward slashes on Windows.
Copy-Item android-dist "$work\assets" -Recurse
jar uf "$work\base.apk" -C $work classes.dex -C $work assets
$entries = jar tf "$work\base.apk"
foreach ($file in Get-ChildItem "$work\assets" -Recurse -File) {
    $entry = [IO.Path]::GetRelativePath($work, $file.FullName).Replace('\','/')
    if ($entries -cnotcontains $entry) { throw "Missing APK entry: $entry" }
}
& "$Tools\zipalign.exe" -f 4 "$work\base.apk" "$work\aligned.apk"
$pass = Get-Content "$Keys\password.dpapi" | ConvertTo-SecureString
try {
    $env:SKILLTREE_PASS = [Net.NetworkCredential]::new('', $pass).Password
    java -jar "$Tools\lib\apksigner.jar" sign --ks "$Keys\release.p12" --ks-pass env:SKILLTREE_PASS --v4-signing-enabled false --out $apk "$work\aligned.apk"
} finally {
    $env:SKILLTREE_PASS = $null
}
java -jar "$Tools\lib\apksigner.jar" verify --verbose --print-certs $apk
& "$Tools\zipalign.exe" -c 4 $apk
& "$Tools\aapt.exe" dump badging $apk
$hash = (Get-FileHash $apk).Hash.ToLowerInvariant()
"$hash  $(Split-Path $apk -Leaf)" | Set-Content "$work\SHA256.txt" -Encoding ascii
Write-Output $apk
