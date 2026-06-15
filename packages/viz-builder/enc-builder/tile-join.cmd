@echo off
setlocal EnableExtensions EnableDelayedExpansion

set "OUTPUT_FILE="
set "OTHER_ARGS="
set /a INPUT_COUNT=0
set /a DIR_COUNT=0

:parse_args
if "%~1"=="" goto args_done

if /I "%~1"=="-i" (
    if "%~2"=="" (
        echo Error: -i needs input file
        exit /b 1
    )
    set /a INPUT_COUNT+=1
    set "INPUT_!INPUT_COUNT!=%~2"
    shift
    shift
    goto parse_args
)

if /I "%~1"=="-o" (
    if "%~2"=="" (
        echo Error: -o needs output file
        exit /b 1
    )
    set "OUTPUT_FILE=%~2"
    shift
    shift
    goto parse_args
)

set "OTHER_ARGS=!OTHER_ARGS! %~1"
shift
goto parse_args

:args_done
if "!OUTPUT_FILE!"=="" (
    echo Error: missing -o
    echo Usage: tile-join.cmd -i ^<in1.mbtiles^> -i ^<in2.mbtiles^> ... -o ^<out.mbtiles^> [tile-join args]
    exit /b 1
)

if !INPUT_COUNT! LSS 2 (
    echo Error: at least 2 inputs required
    echo Usage: tile-join.cmd -i ^<in1.mbtiles^> -i ^<in2.mbtiles^> ... -o ^<out.mbtiles^> [tile-join args]
    exit /b 1
)

for /L %%I in (1,1,!INPUT_COUNT!) do (
    set "CUR_INPUT=!INPUT_%%I!"
    if not exist "!CUR_INPUT!" (
        echo Error: input not found: !CUR_INPUT!
        exit /b 1
    )
    for %%F in ("!CUR_INPUT!") do set "INPUT_ABS_%%I=%%~fF"
    for %%F in ("!CUR_INPUT!") do set "INPUT_DIR_%%I=%%~dpF"
    for %%F in ("!CUR_INPUT!") do set "INPUT_NAME_%%I=%%~nxF"
)

for %%F in ("!OUTPUT_FILE!") do set "OUTPUT_ABS=%%~fF"
for %%F in ("!OUTPUT_FILE!") do set "OUTPUT_DIR=%%~dpF"
for %%F in ("!OUTPUT_FILE!") do set "OUTPUT_NAME=%%~nxF"

if not exist "!OUTPUT_DIR!" mkdir "!OUTPUT_DIR!"

call :add_dir "!OUTPUT_DIR!"
for /L %%I in (1,1,!INPUT_COUNT!) do call :add_dir "!INPUT_DIR_%%I!"

set "DOCKER_VOLUMES="
for /L %%D in (1,1,!DIR_COUNT!) do set "DOCKER_VOLUMES=!DOCKER_VOLUMES! -v ""!DIR_%%D!"":/data%%D"

call :get_dir_index "!OUTPUT_DIR!"
set "OUTPUT_CONTAINER=/data!FOUND_INDEX!/!OUTPUT_NAME!"

for /L %%I in (1,1,!INPUT_COUNT!) do (
    call :get_dir_index "!INPUT_DIR_%%I!"
    set "INPUT_CONTAINER_%%I=/data!FOUND_INDEX!/!INPUT_NAME_%%I!"
)

set "TILE_JOIN_CMD=-o !OUTPUT_CONTAINER!"
if not "!OTHER_ARGS!"=="" set "TILE_JOIN_CMD=!TILE_JOIN_CMD!!OTHER_ARGS!"
for /L %%I in (1,1,!INPUT_COUNT!) do set "TILE_JOIN_CMD=!TILE_JOIN_CMD! !INPUT_CONTAINER_%%I!"

echo Input count: !INPUT_COUNT!
echo Output: !OUTPUT_ABS!

docker run --rm --entrypoint tile-join !DOCKER_VOLUMES! tippecanoe !TILE_JOIN_CMD!
if errorlevel 1 (
    echo Error: docker run failed
    exit /b 1
)

echo Done: !OUTPUT_ABS!
exit /b 0

:add_dir
set "CANDIDATE=%~1"
if "!CANDIDATE!"=="" exit /b 0
call :normalize_dir "!CANDIDATE!" CANDIDATE
for /L %%D in (1,1,!DIR_COUNT!) do if /I "!DIR_%%D!"=="!CANDIDATE!" exit /b 0
set /a DIR_COUNT+=1
set "DIR_!DIR_COUNT!=!CANDIDATE!"
exit /b 0

:get_dir_index
set "TARGET=%~1"
call :normalize_dir "!TARGET!" TARGET
set "FOUND_INDEX="
for /L %%D in (1,1,!DIR_COUNT!) do if /I "!DIR_%%D!"=="!TARGET!" set "FOUND_INDEX=%%D"
if "!FOUND_INDEX!"=="" (
    echo Error: dir map missing: !TARGET!
    exit /b 1
)
exit /b 0

:normalize_dir
set "NORM=%~1"
if "!NORM!"=="" (
    set "%~2="
    exit /b 0
)
if not "!NORM:~-2,1!"==":" (
    if "!NORM:~-1!"=="\" set "NORM=!NORM:~0,-1!"
)
set "%~2=!NORM!"
exit /b 0
