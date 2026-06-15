chcp 65001
@echo off
setlocal enabledelayedexpansion

REM 初始化变量
set "INPUT_FILE="
set "OUTPUT_FILE="
set "TIPPECANOE_ARGS="

REM 解析命令行参数
:parse_args
if "%~1"=="" goto args_done
if "%~1"=="-i" (
    set "INPUT_FILE=%~2"
    shift
    shift
    goto parse_args
)
if "%~1"=="-o" (
    set "OUTPUT_FILE=%~2"
    shift
    shift
    goto parse_args
)
REM 其他参数直接传递给 tippecanoe
set "TIPPECANOE_ARGS=!TIPPECANOE_ARGS! %~1"
shift
goto parse_args

:args_done

REM 检查必需参数
if "!INPUT_FILE!"=="" (
    echo 错误: 缺少输入文件参数 -i
    echo.
    echo 用法: tippecanoe.cmd -i ^<输入文件^> -o ^<输出文件^> [其他 tippecanoe 参数]
    echo.
    echo 示例:
    echo   tippecanoe.cmd -i china.geojson -o china.mbtiles
    echo   tippecanoe.cmd -i china.geojson -o china.mbtiles -l mylayer
    echo   tippecanoe.cmd -i china.geojson -o china.mbtiles -zg --drop-rate=2
    echo   tippecanoe.cmd -i china.geojson -o china.mbtiles -l mylayer --drop-rate=2
    exit /b 1
)

if "!OUTPUT_FILE!"=="" (
    echo 错误: 缺少输出文件参数 -o
    echo.
    echo 用法: tippecanoe.cmd -i ^<输入文件^> -o ^<输出文件^> [其他 tippecanoe 参数]
    exit /b 1
)

REM 检查输入文件是否存在
if not exist "!INPUT_FILE!" (
    echo 错误: 输入文件不存在: !INPUT_FILE!
    exit /b 1
)

REM 获取输入文件的绝对路径和目录
for %%F in ("!INPUT_FILE!") do set "INPUT_ABS=%%~fF"
for %%F in ("!INPUT_FILE!") do set "INPUT_DIR=%%~dpF"
for %%F in ("!INPUT_FILE!") do set "INPUT_NAME=%%~nxF"

REM 获取输出文件的绝对路径和目录
for %%F in ("!OUTPUT_FILE!") do set "OUTPUT_ABS=%%~fF"
for %%F in ("!OUTPUT_FILE!") do set "OUTPUT_DIR=%%~dpF"
for %%F in ("!OUTPUT_FILE!") do set "OUTPUT_NAME=%%~nxF"

REM 确保输出目录存在
if not exist "!OUTPUT_DIR!" (
    mkdir "!OUTPUT_DIR!"
)

REM 移除目录路径末尾的反斜杠（用于挂载）
set "MOUNT_VOLUME=!INPUT_DIR!"
if "!MOUNT_VOLUME:~-1!"=="\" set "MOUNT_VOLUME=!MOUNT_VOLUME:~0,-1!"

REM 构建 tippecanoe 命令参数
REM 将输入输出路径转换为容器内的路径，其他参数直接传递
set "TIPPECANOE_CMD=-o /data/!OUTPUT_NAME! /data/!INPUT_NAME!"

REM 添加其他所有参数
if not "!TIPPECANOE_ARGS!"=="" (
    set "TIPPECANOE_CMD=!TIPPECANOE_CMD!!TIPPECANOE_ARGS!"
)

REM 显示处理信息
echo 输入文件: !INPUT_NAME!
echo 输出文件: !OUTPUT_NAME!
echo.

REM 执行 docker run 命令
docker run --rm -v "!MOUNT_VOLUME!":/data tippecanoe !TIPPECANOE_CMD!

if errorlevel 1 (
    echo.
    echo 错误: Docker 执行失败
    exit /b 1
)

REM 将输出文件移动到指定位置（如果在不同目录）
if not "!OUTPUT_DIR!"=="!INPUT_DIR!" (
    if exist "!INPUT_DIR!!OUTPUT_NAME!" (
        move /y "!INPUT_DIR!!OUTPUT_NAME!" "!OUTPUT_ABS!" >nul 2>&1
        if errorlevel 1 (
            echo 警告: 无法移动输出文件到指定位置
        )
    )
)

echo.
echo 完成! 输出文件: !OUTPUT_ABS!
