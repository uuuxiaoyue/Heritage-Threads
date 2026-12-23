import importlib.util
from pathlib import Path


def load_cleaner():
    path = Path(__file__).resolve().parents[2] / "scripts" / "clean_museum.py"
    spec = importlib.util.spec_from_file_location("clean_museum", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def parse(cleaner, raw, start="", end="", era=""):
    return cleaner.date_range({"J": raw, "AA": start, "AB": end, "I": era})


def test_bc_years_are_astronomical():
    cleaner = load_cleaner()
    assert parse(cleaner, "450 BC-250 BC(made)") == (-449, -249, "原文纪年区间")
    assert parse(cleaner, "1st century BC(made)") == (-99, 0, "原文世纪区间")
    assert parse(cleaner, "1st century AD(made)") == (1, 100, "原文世纪区间")


def test_accepted_century_and_reversed_bc_ranges():
    cleaner = load_cleaner()
    assert parse(cleaner, "4th century BC to 1st century BC(made)") == (
        -399,
        0,
        "原文世纪区间",
    )
    assert parse(cleaner, "3rd century BC-1st century AD(made)") == (
        -299,
        100,
        "原文世纪区间",
    )
    assert parse(cleaner, "1200 BC - 1300 BC") == (-1299, -1199, "原文纪年区间")
    assert parse(cleaner, "1000 BC - 1100 BC") == (-1099, -999, "原文纪年区间")


def test_astronomical_century_bounds():
    cleaner = load_cleaner()
    assert parse(cleaner, "", start="-1000", end="-1000") == (-999, -999, "原表起止年")
    assert parse(cleaner, "", start="-500", end="-300") == (-499, -299, "原表起止年")
