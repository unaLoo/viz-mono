from pathlib import Path
import shutil

def clean_directory(data_dir: str | Path, output_dir: str | Path):
    data_path = Path(data_dir)
    output_path = Path(output_dir)
    
    # 源：output/mbtiles/merged.mbtiles
    source_file = output_path / "mbtiles" / "merged.mbtiles"
    # 目标：output/merged.mbtiles
    target_file = output_path / "merged.mbtiles"
    
    # 2. 核心逻辑：提取并保留 merged.mbtiles
    if source_file.exists():
        # 如果外层已经有同名文件，先删掉防止移动失败
        if target_file.exists():
            target_file.unlink()
        
        # 将文件移动到 output 根目录下
        shutil.move(str(source_file), str(target_file))
    else:
        print(f"警告: 未找到源文件 {source_file}")

    # 2. 清理 output 目录
    if output_path.exists():
        for item in output_path.iterdir():
            
            # 💡 核心改动：把不需要动的文件放进“白名单”
            # 只要文件名是这两个，直接跳过（continue），Python 绝对不碰它们
            if item.name in ("merged.mbtiles", "enc.sqlite"):
                continue
                
            # 剩下的杂鱼文件和文件夹才会被删除
            if item.is_file():
                item.unlink()
            elif item.is_dir():
                shutil.rmtree(item)
                

    # 4. 清理 data 目录
    if data_path.exists():
        shutil.rmtree(data_path)