#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
「商品マスタ_重複候補一覧.csv」を入力にし、原価構成の包含関係から非表示候補のみを出力する。
元データの更新・削除は行わない（CSV出力のみ）。
"""
from __future__ import annotations

import csv
import re
import sys
from collections import defaultdict
from itertools import combinations
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from duplicate_product_candidates import (  # noqa: E402
    DEFAULT_SRC,
    Product,
    build_product,
    clean,
    group_contiguous_by_code,
    normalize_name_similar,
    read_rows,
)

WORKSPACE_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DUP = (
    WORKSPACE_ROOT
    / "master-data"
    / "export"
    / "商品マスタ_重複候補一覧.csv"
)
DEFAULT_OUT = (
    WORKSPACE_ROOT
    / "master-data"
    / "export"
    / "商品マスタ_非表示候補.csv"
)

DESC_SIM_RE = re.compile(r"説明文類似（([0-9.]+)）")
DESC_SIM_THRESHOLD = 0.95


def fps_to_display(s: set[tuple[str, str, str]]) -> str:
    if not s:
        return "(原価行なし)"
    parts = []
    for cc, gcd, gn in sorted(s, key=lambda t: (t[0], t[1], t[2])):
        parts.append(f"{cc}／{gcd}／{gn}")
    return "；".join(parts)


def pair_qualifies_duplicate_row(tag_cell: str) -> bool:
    if "商品名完全一致" in tag_cell:
        return True
    m = DESC_SIM_RE.search(tag_cell)
    if not m:
        return False
    try:
        return float(m.group(1)) >= DESC_SIM_THRESHOLD
    except ValueError:
        return False


def added_has_fuzoku_class(added: set[tuple[str, str, str]]) -> bool:
    return any(t[0] == "付属手当" for t in added)


def load_products_by_code(master_path: Path) -> dict[str, Product]:
    rows = list(read_rows(master_path))
    batches = group_contiguous_by_code(rows)
    out: dict[str, Product] = {}
    for batch in batches:
        code = clean(batch[0].get("商品コード"))
        if not code:
            continue
        out[code] = build_product(code, batch)
    return out


def fp_eff(p: Product) -> set[tuple[str, str, str]]:
    """空の原価行（分類もコードも名も空）は指紋集合から除外。"""
    return {t for t in p.cost_fingerprints if any(clean(x) for x in t)}


def handle_product_pair(
    pa: Product,
    pb: Product,
    *,
    tags: str,
    out_rows: list[dict[str, str]],
    seen_hide_keep: set[tuple[str, str]],
    seen_review_pairs: set[frozenset[str]],
) -> None:
    """重複候補タグおよびマスタ側の同名スキャンから共通利用。"""
    ca, cb = pa.code, pb.code
    sa, sb = fp_eff(pa), fp_eff(pb)

    if sa == sb:
        # 文言差のみ想定のため非表示候補にしない（ルール5）
        return

    recommendation = (
        "非表示候補の商品名に【旧】を付与する。"
        "物理削除は行わず、見積の商品検索・ルックアップ除外を検討する。"
    )

    def emit(
        *,
        hide: Product,
        keep: Product,
        added: set[tuple[str, str, str]],
        reason: str,
    ) -> None:
        key = (hide.code, keep.code)
        if key in seen_hide_keep:
            return
        seen_hide_keep.add(key)
        fusoku_extra = added_has_fuzoku_class(added)
        min_boost = keep.has_min_guarantee and not hide.has_min_guarantee

        if fusoku_extra or min_boost:
            priority = "高"
        else:
            priority = "中"

        detailed_reason = reason
        if fusoku_extra and "付属手当" not in reason:
            detailed_reason += "；残す側のみ付属手当行がある"
        if min_boost:
            detailed_reason += "；残す側のみ最低保証額／単位が設定されている"

        eff_hide, eff_keep = fp_eff(hide), fp_eff(keep)
        out_rows.append(
            {
                "非表示候補_商品コード": hide.code,
                "非表示候補_商品名": hide.name,
                "残す候補_商品コード": keep.code,
                "残す候補_商品名": keep.name,
                "判定理由": detailed_reason,
                "優先度": priority,
                "原価構成_非表示候補": fps_to_display(eff_hide),
                "原価構成_残す候補": fps_to_display(eff_keep),
                "追加されている原価構成": fps_to_display(added),
                "推奨対応": recommendation,
            }
        )

    fk = frozenset({ca, cb})
    if not sa <= sb and not sb <= sa:
        if fk in seen_review_pairs:
            return
        seen_review_pairs.add(fk)
        out_rows.append(
            {
                "非表示候補_商品コード": "",
                "非表示候補_商品名": "",
                "残す候補_商品コード": "",
                "残す候補_商品名": "",
                "判定理由": (
                    f"要確認ペア（{tags}）："
                    f"A={pa.code}「{pa.name}」 B={pb.code}「{pb.name}」。"
                    f"有効な原価行だけを比較したが、構成集合が互いに包含しない（単に行が異なる）。"
                ),
                "優先度": "低",
                "原価構成_非表示候補": f"A={fps_to_display(sa)}",
                "原価構成_残す候補": f"B={fps_to_display(sb)}",
                "追加されている原価構成": "(相互に部分差分のみ・要目視確認)",
                "推奨対応": (
                    "原価内訳の片方欠落か別商品かを確認後、"
                    "【旧】付与・検索除外を個別判断する。"
                ),
            }
        )
        return

    if sa < sb:
        added = sb - sa
        emit(
            hide=pa,
            keep=pb,
            added=added,
            reason=(
                "同名または説明文が高類似のうち、"
                "残す側の有効原価構成が非表示候補を真包含。"
                f"(入力根拠: {tags})"
            ),
        )
    elif sb < sa:
        added = sa - sb
        emit(
            hide=pb,
            keep=pa,
            added=added,
            reason=(
                "同名または説明文が高類似のうち、"
                "残す側の有効原価構成が非表示候補を真包含。"
                f"(入力根拠: {tags})"
            ),
        )


def main() -> None:
    dup_path = DEFAULT_DUP
    master_path = DEFAULT_SRC
    out_path = DEFAULT_OUT

    if not dup_path.is_file():
        raise SystemExit(f"重複候補一覧が見つかりません: {dup_path}")
    if not master_path.is_file():
        raise SystemExit(f"商品マスタ export が見つかりません: {master_path}")

    products = load_products_by_code(master_path)

    out_rows: list[dict[str, str]] = []
    seen_hide_keep: set[tuple[str, str]] = set()
    seen_review_pairs: set[frozenset[str]] = set()

    with dup_path.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            tags = row.get("候補タグ") or ""
            if not pair_qualifies_duplicate_row(tags):
                continue
            ca = clean(row.get("A_商品コード"))
            cb = clean(row.get("B_商品コード"))
            if not ca or not cb:
                continue
            pa = products.get(ca)
            pb = products.get(cb)
            if not pa or not pb:
                continue

            handle_product_pair(
                pa,
                pb,
                tags=f"商品マスタ_重複候補一覧のタグ「{tags}」",
                out_rows=out_rows,
                seen_hide_keep=seen_hide_keep,
                seen_review_pairs=seen_review_pairs,
            )

    # 重複一覧に載らない類型（例: 有効原価0件と通常行のみ）などを拾うため、
    # 商品名完全一致グループおよび正規化名グループでの包含もスキャン（CSV出力のみ）。
    plist = sorted(products.values(), key=lambda p: p.code)
    by_exact: dict[str, list[Product]] = defaultdict(list)
    by_nn: dict[str, list[Product]] = defaultdict(list)
    for p in plist:
        by_exact[p.name].append(p)
        by_nn[normalize_name_similar(p.name)].append(p)

    scanned_pair: set[frozenset[str]] = set()

    def scan_group(grp: list[Product], label: str) -> None:
        for pa_i, pb_i in combinations(sorted(grp, key=lambda x: x.code), 2):
            fk2 = frozenset({pa_i.code, pb_i.code})
            if fk2 in scanned_pair:
                continue
            scanned_pair.add(fk2)
            handle_product_pair(
                pa_i,
                pb_i,
                tags=label,
                out_rows=out_rows,
                seen_hide_keep=seen_hide_keep,
                seen_review_pairs=seen_review_pairs,
            )

    for grp_dup in [by_exact[g] for g in by_exact if len(by_exact[g]) > 1]:
        scan_group(grp_dup, "マスタ横断・商品名文字列完全一致グループ")

    for nn_key, grp in by_nn.items():
        if len(grp) > 1:
            scan_group(grp, f'マスタ横断・正規化商品名「{nn_key}」')

    FIELDNAMES = [
        "非表示候補_商品コード",
        "非表示候補_商品名",
        "残す候補_商品コード",
        "残す候補_商品名",
        "判定理由",
        "優先度",
        "原価構成_非表示候補",
        "原価構成_残す候補",
        "追加されている原価構成",
        "推奨対応",
    ]

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8-sig", newline="") as fo:
        w = csv.DictWriter(fo, fieldnames=FIELDNAMES)
        w.writeheader()
        w.writerows(out_rows)

    print(f"入力(重複候補): {dup_path}")
    print(f"参照(マスタexport): {master_path}")
    print(f"出力: {out_path}")
    print(f"出力行数: {len(out_rows)}")


if __name__ == "__main__":
    main()
