
from pathlib import Path
import pandas as pd

# 项目根目录
project_root = Path(__file__).resolve().parents[2]

# 原始数据路径
file_path = (
    project_root / "data" / "raw"
    / "channel2_original" / "博物馆数据精选.xlsx"
)

# 先读取3条数据，不加载整个工作表
df = pd.read_excel(file_path, nrows=3)

print("字段数量：", len(df.columns))
print("字段名称：")
print(df.columns.tolist())

print("\n前3条记录（部分字段）：")
print(df[["博物馆", "Main_ID", "分类_EN", "材质_EN"]])


# 读取全部记录的两个关键字段
df_basic = pd.read_excel(
    file_path,
    usecols=["博物馆", "Main_ID"],
    dtype=str
)

print("\n===== 数据规模检查 =====")
print("读取的数据行数：", len(df_basic))
print("Main_ID 非空记录数：", df_basic["Main_ID"].notna().sum())
print("博物馆非空记录数：", df_basic["博物馆"].notna().sum())

print("\n===== 博物馆分布检查 =====")

museum_counts = df_basic["博物馆"].value_counts(dropna=False)

print("实际博物馆名称数量：", len(museum_counts))
print("\n各博物馆记录数：")
print(museum_counts.to_string())

print("\n合计：", museum_counts.sum())


print("\n===== Main_ID 唯一性检查 =====")

# 去掉字符串首尾空格，仅用于检查，不修改原文件
ids = df_basic["Main_ID"].str.strip()

# 统计不同 ID 的数量
print("Main_ID 不同取值数量：", ids.nunique())

# 检查重复记录
duplicate_mask = ids.duplicated(keep=False)

print("涉及重复 ID 的记录数：", duplicate_mask.sum())
print("重复 ID 的种类数：", ids[duplicate_mask].nunique())

# 如果存在重复，显示前10条
if duplicate_mask.any():
    print("\n重复记录示例：")
    print(df_basic.loc[
        duplicate_mask, ["博物馆", "Main_ID"]
    ].head(10).to_string(index=False))


print("\n===== 字段类型与示例检查 =====")

df_all = pd.read_excel(
    file_path,
    nrows=4312,
    dtype={"Main_ID": str, "ID": str}
)

for col in df_all.columns:
    # 获取前两个非空示例
    examples = df_all[col].dropna().astype(str).head(2).tolist()

    print(f"\n字段：{col}")
    print(f"  pandas类型：{df_all[col].dtype}")
    print(f"  示例：{examples}")


print("\n===== 字段缺失率检查 =====")

# 统计 pandas 识别出的空值
na_counts = df_all.isna().sum()

# 统计当前已发现的缺失占位符“——”
dash_counts = df_all.astype("string").apply(
    lambda col: col.str.strip().eq("——").sum()
)

# 整理统计结果
missing_stats = pd.DataFrame({
    "NaN空值数": na_counts,
    "占位符数": dash_counts
})

missing_stats["缺失总数"] = (
    missing_stats["NaN空值数"]
    + missing_stats["占位符数"]
)

missing_stats["缺失率(%)"] = (
    missing_stats["缺失总数"] / len(df_all) * 100
).round(2)

# 按缺失率从高到低排序
missing_stats = missing_stats.sort_values(
    "缺失率(%)", ascending=False
)

print(missing_stats.to_string())
