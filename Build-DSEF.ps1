param(
    [string]$QtRoot = 'C:/QT6/6.10.1/msvc2022_64',
    [string]$VcpkgRoot = 'C:/dev/vcpkg'
)
$ErrorActionPreference = 'Stop'
$previousTemp, $previousTmp, $previousCache = $env:TEMP, $env:TMP, $env:npm_config_cache
Push-Location $PSScriptRoot
try {
    $buildTemp = New-Item -ItemType Directory -Force build/tmp
    $env:TEMP = $buildTemp.FullName
    $env:TMP = $buildTemp.FullName
    $env:npm_config_cache = "$PSScriptRoot/build/npm-cache"
    $frontend = Join-Path $PSScriptRoot 'Presentation/Frontend'
    if (!(Test-Path "$frontend/node_modules/.bin/vite.cmd")) {
        npm.cmd ci --prefix $frontend
        if ($LASTEXITCODE) { throw 'Frontend dependency installation failed.' }
    }
    cmake -S . -B build -G 'Visual Studio 17 2022' -A x64 -T v143 '-DCMAKE_SYSTEM_VERSION=10.0.26100.0' '-DBUILD_PLAYER=ON' '-DBUILD_TESTING=ON' "-DCMAKE_PREFIX_PATH=$QtRoot" "-DCMAKE_TOOLCHAIN_FILE=$VcpkgRoot/scripts/buildsystems/vcpkg.cmake" '-DVCPKG_MANIFEST_INSTALL=OFF' "-DVCPKG_INSTALLED_DIR=$PSScriptRoot/vcpkg_installed"
    if ($LASTEXITCODE) { throw 'CMake configuration failed.' }
    cmake --build build --config Release --target DesktopSceneEngine_QtPlayer -- /m
    if ($LASTEXITCODE) { throw 'DSEF build failed.' }
    Write-Output "Run $PSScriptRoot/build/bin/Release/DSEF.exe"
}
finally {
    $env:TEMP, $env:TMP, $env:npm_config_cache = $previousTemp, $previousTmp, $previousCache
    Pop-Location
}
