#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
kintone master CSV converter
- 商品一覧入力シート TSV -> 商品マスタ読込CSV
- 原価一覧入力シート TSV -> 原価マスタ読込CSV
- 備考/条件から最低保証額・最低保証単位を抽出
使い方:
  python convert_master_csv.py --product "商品一覧.tsv" --cost "原価一覧.tsv" --out-dir "./out"
注意:
  実データはローカルだけで処理し、このスクリプトだけをCursor/Gitで管理する運用を推奨。
"""
import argparse
import csv
import io
import re
from pathlib import Path
import pandas as pd

# 原本側の表記ゆれ・欠番を吸収する補正ルール
# 実データはここに追記してローカルで再生成する
MANUAL_COST_ID_OVERRIDES = {
    "タフロン、パワーアラストmの付属手当": "51",
    ("下地調整カチオン塗布", "12㎡以下"): "102",
}

MANUAL_COST_NAME_ALIASES = {
    "新築予防原価（エコボロン10年・保証書・100㎡以下）": "新築予防原価（エコボロン10年・保証書）",
    "人件費（新築、ハチなど・1時間以内）": "人件費　1人0.25日人工",
    "樹木": "樹木（100L以下一式）",
}

def read_sheet(path: str) -> pd.DataFrame:
    source = Path(path)
    text = None
    last_error = None
    for encoding in ("utf-8-sig", "utf-8", "cp932", "shift_jis"):
        try:
            text = source.read_text(encoding=encoding)
            break
        except UnicodeDecodeError as exc:
            last_error = exc

    if text is None:
        raise ValueError(f"{source}: UTF-8/CP932/Shift_JIS のいずれでも読み込めません。") from last_error

    lines = text.splitlines()
    candidates = []
    for delimiter in (",", "\t"):
        for i, line in enumerate(lines):
            row = next(csv.reader([line], delimiter=delimiter), [])
            normalized = [cell.lstrip("\ufeff").strip() for cell in row]
            if "チェック" in normalized:
                candidates.append((len(row), i, delimiter))
                break

    if not candidates:
        raise ValueError(f"{source}: ヘッダー行が見つかりません。「チェック」列を含む CSV/TSV/TXT を指定してください。")

    _, header_idx, delimiter = max(candidates, key=lambda candidate: candidate[0])
    df = pd.read_csv(io.StringIO(text), sep=delimiter, header=header_idx, dtype=str).dropna(how="all")
    df.columns = [
        col.lstrip("\ufeff").strip()
        if isinstance(col, str) and col.lstrip("\ufeff").strip() == "チェック"
        else col
        for col in df.columns
    ]
    return df

def clean(v) -> str:
    if pd.isna(v):
        return ""
    return str(v).replace("\r\n", "\n").replace("\r", "\n").strip()

def normalize_cost_unit(unit: str, cost_name: str = "") -> str:
    unit = clean(unit)
    cost_name = clean(cost_name)
    if unit == "m":
        return "ｍ"
    if not unit and cost_name in {"送料", "送料（現場直送）"}:
        return "式"
    if "\n" in unit:
        return "式"
    return unit

def normalize_money(s) -> str:
    s = clean(s).replace("¥", "").replace("￥", "").replace(",", "").replace("円", "")
    s = re.sub(r"[^\d.-]", "", s)
    if not s:
        return ""
    try:
        return str(int(float(s)))
    except Exception:
        return s

def parse_min(text: str, unit_hint: str = "") -> tuple[str, str]:
    """最低保証系だけ抽出する。通常の材料単価・手当単価は拾いすぎないよう抑制。"""
    t = clean(text)
    if not t:
        return "", ""
    t = t.replace(",", "").replace("，", "").replace("／", "/").replace("〜", "~")

    # 900円/㎡以上
    m = re.search(r"(?<!\d)(\d{3,})\s*円\s*/\s*([^\s\n　、。)）]+?)\s*(?:以上|~)", t)
    if m:
        unit = re.sub(r"(以上|~)$", "", m.group(2))
        return m.group(1), unit

    # 1式20000円以上 / 一式 5000円~
    m = re.search(r"(?:※\s*)?(?:1\s*)?(一式|式|箇所|回|台|個|本|袋|ケース|㎡|ｍ|m)\s*[:：\s]*(\d{3,})\s*円\s*(?:以上|~)", t)
    if m:
        unit = "式" if m.group(1) == "一式" else m.group(1)
        return m.group(2), unit

    # 最低25000円/一式 or 最低25000円
    m = re.search(r"最低\s*(\d{3,})\s*円\s*(?:/\s*([^\s\n　、。)）]+))?", t)
    if m:
        unit = m.group(2) or unit_hint or ""
        unit = "式" if unit == "一式" else unit
        return m.group(1), unit

    return "", ""

def split_items(s: str) -> list[str]:
    s = clean(s)
    if not s:
        return []
    return [p.strip().strip('"') for p in re.split(r"\s*,\s*", s) if p.strip()]

def build_cost(cost_src: pd.DataFrame) -> pd.DataFrame:
    cost = cost_src[
        cost_src["チェック"].fillna("").str.upper().eq("TRUE")
        & cost_src["商品名"].fillna("").str.strip().ne("")
    ].copy()

    cols = ["原価ID", "原価コード", "原価名", "分類1", "分類2", "分類3", "諸雑費等分類", "単位", "単価",
            "最低保証額", "最低保証単位", "条件", "説明文", "備考", "参照シート", "有効フラグ[有効]"]
    rows = []
    for _, r in cost.iterrows():
        cost_name = clean(r.get("商品名", ""))
        cost_condition = clean(r.get("条件", ""))
        cost_unit = normalize_cost_unit(r.get("単位", ""), cost_name)
        min_amt, min_unit = parse_min("\n".join([cost_condition, clean(r.get("備考", ""))]), cost_unit)
        cost_id = clean(r.get("原価ID", ""))
        override_id = MANUAL_COST_ID_OVERRIDES.get((cost_name, cost_condition)) or MANUAL_COST_ID_OVERRIDES.get(cost_name)
        if not cost_id and override_id:
            cost_id = override_id
        rows.append({
            "原価ID": cost_id,
            "原価コード": cost_id,
            "原価名": cost_name,
            "分類1": clean(r.get("分類1", "")),
            "分類2": clean(r.get("分類2", "")),
            "分類3": clean(r.get("分類3", "")),
            "諸雑費等分類": clean(r.get("諸雑費等分類", "")),
            "単位": cost_unit,
            "単価": normalize_money(clean(r.get("単価", "")) or clean(r.get("NET用単価", "")) or clean(r.get("直接用単価", "")) or clean(r.get("原価", ""))),
            "最低保証額": min_amt,
            "最低保証単位": min_unit,
            "条件": clean(r.get("条件", "")),
            "説明文": clean(r.get("説明文", "")),
            "備考": clean(r.get("備考", "")),
            "参照シート": clean(r.get("参照シート", "")),
            "有効フラグ[有効]": "TRUE",
        })
    return pd.DataFrame(rows, columns=cols)

def build_product(product_src: pd.DataFrame, cost_out: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    product = product_src[
        product_src["チェック"].fillna("").str.upper().eq("TRUE")
        & product_src["商品名"].fillna("").str.strip().ne("")
    ].copy()

    cost_lookup = {}
    cost_lookup_by_category = {}
    for _, r in cost_out.iterrows():
        name = clean(r["原価名"])
        category = clean(r["諸雑費等分類"])
        if name and category and (name, category) not in cost_lookup_by_category:
            cost_lookup_by_category[(name, category)] = r.to_dict()
        if name and name not in cost_lookup:
            cost_lookup[name] = r.to_dict()

    # 同名原価のうち、商品名からしか判断できないものは個別に補正
    def resolve_cost(product_name: str, raw_cost_name: str, raw_category: str = "") -> dict:
        if raw_cost_name == "アラミド繊維シート（ｍ）原価" and "タフロン" in product_name:
            matched = cost_out[cost_out["原価コード"].astype(str).eq("50")]
            return matched.iloc[0].to_dict() if len(matched) else {}
        alias = MANUAL_COST_NAME_ALIASES.get(raw_cost_name, raw_cost_name)
        category = clean(raw_category)
        if alias and category:
            matched = cost_lookup_by_category.get((alias, category))
            if matched:
                return matched
        return cost_lookup.get(alias, {})

    def product_subtable_unit(cost_row: dict, fallback_cost_name: str) -> str:
        cost_name_row = clean(cost_row.get("原価名", ""))
        resolved_name = cost_name_row or clean(fallback_cost_name)
        return normalize_cost_unit(cost_row.get("単位", ""), resolved_name)

    product_cols = ["レコードの開始行", "商品コード", "商品名", "条件", "説明文", "単位", "NET用単価", "直接用単価",
                    "最低保証額", "最低保証単位", "備考", "参照シート", "レコード番号", "分類1", "分類3", "分類2",
                    "原価コード", "原価名", "諸雑費等分類", "単位.1", "原価単価", "数量", "小計", "備考.1"]
    category_cols = ["材料費", "人件費", "薬剤代", "保険代", "車代", "ベイトシステム代", "付属手当", "床下改善商品", "その他", "諸雑費"]
    rows, unmatched = [], []

    for _, r in product.iterrows():
        pname = clean(r.get("商品名", ""))
        pinfo = {
            "商品コード": clean(r.get("商品ID", "")),
            "商品名": pname,
            "条件": clean(r.get("条件", "")),
            "説明文": clean(r.get("説明文", "")),
            "単位": normalize_cost_unit(r.get("単位", ""), pname),
            "NET用単価": normalize_money(clean(r.get("NET用単価", "")) or clean(r.get("単価", ""))),
            "直接用単価": normalize_money(clean(r.get("直接用単価", ""))),
            "備考": clean(r.get("備考", "")),
            "参照シート": clean(r.get("参照シート", "")),
            "分類1": clean(r.get("分類1", "")),
            "分類3": clean(r.get("分類3", "")),
            "分類2": clean(r.get("分類2", "")),
        }
        pinfo["最低保証額"], pinfo["最低保証単位"] = parse_min("\n".join([pinfo["条件"], pinfo["備考"]]), pinfo["単位"])
        pinfo["最低保証単位"] = normalize_cost_unit(pinfo["最低保証単位"], pname)

        items = []
        for col in category_cols:
            if col in r:
                for name in split_items(r.get(col, "")):
                    items.append((col, name))
        if not items:
            items = [("", "")]

        seen_cost_keys = set()
        out_index = 0
        for cat, name in items:
            c = resolve_cost(pinfo["商品名"], name, cat)
            if name and not c:
                unmatched.append({"商品コード": pinfo["商品コード"], "商品名": pinfo["商品名"], "原価名": name, "元列": cat})

            cost_code = clean(c.get("原価コード", ""))
            cost_category = clean(c.get("諸雑費等分類", cat))
            # 同一商品内でもカテゴリ違いの同一原価コードは別行として出力（コード空は従来どおり複数行可）
            cost_key = (cost_code, cost_category)
            if cost_code and cost_key in seen_cost_keys:
                continue
            if cost_code:
                seen_cost_keys.add(cost_key)

            rows.append({
                "レコードの開始行": "*" if out_index == 0 else "",
                **pinfo,
                "レコード番号": "",
                "原価コード": cost_code,
                "原価名": clean(c.get("原価名", name)),
                "諸雑費等分類": cost_category,
                "単位.1": product_subtable_unit(c, name),
                "原価単価": clean(c.get("単価", "")),
                "数量": "",
                "小計": "",
                "備考.1": clean(c.get("備考", "")),
            })
            out_index += 1

    return pd.DataFrame(rows, columns=product_cols), pd.DataFrame(unmatched)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--product", required=True)
    parser.add_argument("--cost", required=True)
    parser.add_argument("--out-dir", default="out")
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    cost_out = build_cost(read_sheet(args.cost))
    product_out, unmatched = build_product(read_sheet(args.product), cost_out)

    cost_out.to_csv(out_dir / "原価マスタ_読込用_最低保証列追加.csv", index=False, encoding="utf-8-sig", errors="replace")
    product_out.to_csv(out_dir / "商品マスタ_読込用_原価コードlookup版_最低保証列追加.csv", index=False, encoding="utf-8-sig", errors="replace")
    unmatched.to_csv(out_dir / "変換チェック_未一致原価名.csv", index=False, encoding="utf-8-sig", errors="replace")

    print(f"cost rows: {len(cost_out)}")
    print(f"product rows: {len(product_out)}")
    print(f"unmatched cost names: {len(unmatched)}")

if __name__ == "__main__":
    main()
