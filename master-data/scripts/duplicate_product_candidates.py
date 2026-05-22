#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
export 済み商品マスタ CSV（複数原価行を含む構造）を対象に、重複候補ペアを列挙する。
読込のみ・元CSVは変更しない。
"""
from __future__ import annotations

import csv
import re
import unicodedata
from dataclasses import dataclass, field
from difflib import SequenceMatcher
from pathlib import Path
from itertools import combinations
from typing import Any, Iterable, Iterator, Optional

# ── paths ─────────────────────────────────────────────────────────────
WORKSPACE_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SRC = (
    WORKSPACE_ROOT
    / "master-data"
    / "export"
    / "商品マスタ_読込用_原価コードlookup版_最低保証列追加.csv"
)
DEFAULT_DST = WORKSPACE_ROOT / "master-data" / "export" / "商品マスタ_重複候補一覧.csv"


def clean(v: Any) -> str:
    if v is None:
        return ""
    s = str(v).strip()
    return s.replace("\r\n", "\n").replace("\r", "\n")


def nfkc(s: str) -> str:
    return unicodedata.normalize("NFKC", s or "")


def normalize_name_similar(name: str) -> str:
    """【旧】等を除き、NFKC と空白類を無視した同一判定用キー。"""
    s = nfkc(name)
    s = re.sub(r"【\s]*旧\s*】", "", s)
    s = re.sub(r"（[\s　]*旧[\s　]*）", "", s)
    s = re.sub(r"[\s\u3000　\t]+", "", s)
    return s


def normalize_desc_for_sim(desc: str) -> str:
    s = nfkc(desc or "")
    s = re.sub(r"[\s\u3000　\t\n]+", "", s)
    return s


def desc_similarity(a: str, b: str) -> float:
    if not a and not b:
        return 1.0
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a, b).ratio()


def parse_truth_from_condition(condition: str) -> Optional[bool]:
    c = clean(condition).upper()
    if c == "TRUE":
        return True
    if c == "FALSE":
        return False
    return None


def infer_legacy_flag(name: str, bekkyo: str) -> bool:
    """旧候補らしさ（スコア用の補助）。"""
    n = name + bekkyo
    if "【旧】" in n or "（旧）" in n:
        return True
    if re.search(r"旧版|廃止|レガシー", n):
        return True
    return False


@dataclass
class Product:
    code: str
    name: str
    name_norm: str
    condition: str
    truth_from_csv: Optional[bool]
    desc_raw: str
    desc_norm: str
    cat1: str
    cat2: str
    cat3: str
    has_min_guarantee: bool
    legacy_hint: bool
    cost_rows: int
    cost_fingerprints: set[tuple[str, str, str]] = field(default_factory=set)
    cost_by_category: dict[str, int] = field(default_factory=dict)
    has_fusoku: bool = False

    def score_canonical(self) -> int:
        s = 0
        if self.truth_from_csv is True:
            s += 1000
        elif self.truth_from_csv is False:
            s += 0
        else:
            s += 100
        if not self.legacy_hint:
            s += 200
        else:
            s -= 300
        s += self.cost_rows * 10
        if self.has_min_guarantee:
            s += 50
        return s

    def fusoku_counts(self) -> int:
        return self.cost_by_category.get("付属手当", 0)


def read_rows(path: Path) -> Iterator[dict[str, str]]:
    with path.open(encoding="utf-8-sig", newline="") as f:
        yield from csv.DictReader(f)


def group_contiguous_by_code(rows: Iterable[dict[str, str]]) -> list[list[dict[str, str]]]:
    batches: list[list[dict[str, str]]] = []
    cur: list[dict[str, str]] = []
    cur_code = None
    for row in rows:
        code = clean(row.get("商品コード"))
        if not cur:
            cur = [row]
            cur_code = code
        elif code == cur_code:
            cur.append(row)
        else:
            batches.append(cur)
            cur = [row]
            cur_code = code
    if cur:
        batches.append(cur)
    return batches


def build_product(code: str, rows: list[dict[str, str]]) -> Product:
    r0 = rows[0]
    name = clean(r0.get("商品名"))
    condition = clean(r0.get("条件"))
    truth = parse_truth_from_condition(condition)
    desc_raw = ""
    bekkyo0 = ""
    for r in rows[:3]:
        if clean(r.get("説明文")):
            desc_raw = clean(r.get("説明文"))
            break
    bekkyo0 = clean(r0.get("備考"))

    legacy = infer_legacy_flag(name + bekkyo0, "".join(clean(rr.get("備考")) for rr in rows[:5]))

    min_a = clean(r0.get("最低保証額"))
    min_u = clean(r0.get("最低保証単位"))
    has_min = bool(min_a or min_u)

    cat1 = clean(r0.get("分類1"))
    cat2 = clean(r0.get("分類2"))
    cat3 = clean(r0.get("分類3"))

    fps: set[tuple[str, str, str]] = set()
    by_cat: dict[str, int] = {}
    for r in rows:
        cc = clean(r.get("諸雑費等分類"))
        gcd = clean(r.get("原価コード"))
        gn = clean(r.get("原価名"))
        fps.add((cc, gcd, gn))
        if cc:
            by_cat[cc] = by_cat.get(cc, 0) + 1

    fusoku_n = by_cat.get("付属手当", 0)
    return Product(
        code=code,
        name=name,
        name_norm=normalize_name_similar(name),
        condition=condition,
        truth_from_csv=truth,
        desc_raw=desc_raw[:500] if desc_raw else "",
        desc_norm=normalize_desc_for_sim(desc_raw),
        cat1=cat1,
        cat2=cat2,
        cat3=cat3,
        has_min_guarantee=has_min,
        legacy_hint=legacy,
        cost_rows=len(rows),
        cost_fingerprints=fps,
        cost_by_category=by_cat,
        has_fusoku=fusoku_n > 0,
    )


def truth_label(t: Optional[bool]) -> str:
    if t is True:
        return "TRUE"
    if t is False:
        return "FALSE"
    return ""


def diff_fingerprints(a: Product, b: Product) -> str:
    sa, sb = a.cost_fingerprints, b.cost_fingerprints
    only_a = sa - sb
    only_b = sb - sa
    parts = []
    if only_a:
        parts.append(f"Aのみ({len(only_a)}行相当): " + "; ".join(f"{x[0]}|{x[1]}|{x[2]}" for x in sorted(only_a)[:8]))
        if len(only_a) > 8:
            parts[-1] += f" …他{len(only_a)-8}"
    if only_b:
        parts.append(f"Bのみ({len(only_b)}行相当): " + "; ".join(f"{x[0]}|{x[1]}|{x[2]}" for x in sorted(only_b)[:8]))
        if len(only_b) > 8:
            parts[-1] += f" …他{len(only_b)-8}"
    if not parts:
        return "原価行集合は同一（コード・分類・原価名の組）"
    return " / ".join(parts)


def fusoku_pair_note(a: Product, b: Product) -> str:
    ca, cb = a.fusoku_counts(), b.fusoku_counts()
    if ca and cb:
        return f"両方に付属手当（A:{ca}行 B:{cb}行）"
    if ca and not cb:
        return "片方のみ付属手当あり（A側）"
    if cb and not ca:
        return "片方のみ付属手当あり（B側）"
    return "付属手当行なし（両方）"


def pick_canonical(a: Product, b: Product) -> tuple[str, str]:
    sa, sb = a.score_canonical(), b.score_canonical()
    if sa > sb:
        win, lose = a, b
    elif sb > sa:
        win, lose = b, a
    else:
        # タイブレーク: 商品コード数値が大きい方（新しめ想定）をわずかに優遇
        try:
            ia, ib = int(a.code), int(b.code)
            win, lose = (a, b) if ia >= ib else (b, a)
        except ValueError:
            win, lose = (a, b) if a.code >= b.code else (b, a)
    reasons = []
    if win.truth_from_csv is True and lose.truth_from_csv is not True:
        reasons.append("TRUE列で正品")
    if win.cost_rows > lose.cost_rows:
        reasons.append("原価内訳行数が多い")
    if win.has_min_guarantee and not lose.has_min_guarantee:
        reasons.append("最低保証列が埋まっている")
    if not win.legacy_hint and lose.legacy_hint:
        reasons.append("旧ラベルなし側")
    if not reasons:
        reasons.append("スコア同点付近のため商品コードでタイブレーク")
    return win.code, "；".join(reasons)


def classify_pair(a: Product, b: Product, desc_threshold: float = 0.88) -> list[str]:
    tags = []
    if a.name == b.name and a.code != b.code:
        tags.append("商品名完全一致")
    if a.name_norm == b.name_norm and a.name != b.name and a.code != b.code:
        tags.append("商品名類似（正規化一致）")
    elif a.name_norm != b.name_norm:
        r = SequenceMatcher(None, a.name_norm, b.name_norm).ratio()
        if r >= 0.92 and a.code != b.code:
            tags.append(f"商品名類似（正規化レシオ{r:.2f}）")
    sim = desc_similarity(a.desc_norm, b.desc_norm)
    if a.code != b.code and sim >= desc_threshold and min(len(a.desc_norm), len(b.desc_norm)) >= 20:
        tags.append(f"説明文類似（{sim:.2f}）")
    ta, tb = a.truth_from_csv, b.truth_from_csv
    if a.code != b.code and ta is not None and tb is not None and ta != tb:
        tags.append("TRUE/FALSE状態違い（条件列）")
    if a.code != b.code:
        tags.append("商品コード違い")
    return tags


def main() -> None:
    src = DEFAULT_SRC
    dst = DEFAULT_DST
    if not src.is_file():
        raise SystemExit(f"入力が見つかりません: {src}")

    rows = list(read_rows(src))
    batches = group_contiguous_by_code(rows)
    products: dict[str, Product] = {}
    for batch in batches:
        code = clean(batch[0].get("商品コード"))
        if not code:
            continue
        products[code] = build_product(code, batch)

    plist = list(products.values())
    out_rows: list[dict[str, str]] = []

    for a, b in combinations(sorted(plist, key=lambda p: p.code), 2):
        tags = classify_pair(a, b)
        if not tags:
            continue
        # 何らかの重複シグナル（コード違いだけでは弱い）— 意味のあるペアに絞る
        strong = [t for t in tags if t != "商品コード違い"]
        if not strong:
            continue

        win_code, reason = pick_canonical(a, b)
        out_rows.append(
            {
                "候補タグ": "・".join(tags),
                "推定正品_商品コード": win_code,
                "推定根拠": reason,
                "A_商品コード": a.code,
                "A_商品名": a.name,
                "A_TRUE_FALSE": truth_label(a.truth_from_csv) or ("(列空欄)" if not a.condition else a.condition),
                "A_旧候補ヒント": "TRUE" if a.legacy_hint else "",
                "A_分類1": a.cat1,
                "A_分類2": a.cat2,
                "A_分類3": a.cat3,
                "A_説明文_抜粋": a.desc_raw.replace("\n", " ")[:200],
                "A_原価行数": str(a.cost_rows),
                "A_最低保証列あり": "TRUE" if a.has_min_guarantee else "",
                "B_商品コード": b.code,
                "B_商品名": b.name,
                "B_TRUE_FALSE": truth_label(b.truth_from_csv) or ("(列空欄)" if not b.condition else b.condition),
                "B_旧候補ヒント": "TRUE" if b.legacy_hint else "",
                "B_分類1": b.cat1,
                "B_分類2": b.cat2,
                "B_分類3": b.cat3,
                "B_説明文_抜粋": b.desc_raw.replace("\n", " ")[:200],
                "B_原価行数": str(b.cost_rows),
                "B_最低保証列あり": "TRUE" if b.has_min_guarantee else "",
                "原価構成差分": diff_fingerprints(a, b),
                "付属手当差分": fusoku_pair_note(a, b),
            }
        )

    dst.parent.mkdir(parents=True, exist_ok=True)

    STATIC_FIELDS = [
        "候補タグ",
        "推定正品_商品コード",
        "推定根拠",
        "A_商品コード",
        "A_商品名",
        "A_TRUE_FALSE",
        "A_旧候補ヒント",
        "A_分類1",
        "A_分類2",
        "A_分類3",
        "A_説明文_抜粋",
        "A_原価行数",
        "A_最低保証列あり",
        "B_商品コード",
        "B_商品名",
        "B_TRUE_FALSE",
        "B_旧候補ヒント",
        "B_分類1",
        "B_分類2",
        "B_分類3",
        "B_説明文_抜粋",
        "B_原価行数",
        "B_最低保証列あり",
        "原価構成差分",
        "付属手当差分",
    ]
    fieldnames = list(out_rows[0].keys()) if out_rows else STATIC_FIELDS

    with dst.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        w.writeheader()
        w.writerows(out_rows)

    print(f"入力: {src}")
    print(f"出力: {dst}")
    print(f"商品数: {len(products)} / 重複候補ペア行数: {len(out_rows)}")
    if not any(p.truth_from_csv is not None for p in plist):
        print(
            "注意: 条件列に TRUE/FALSE 文字列は見つかりませんでした。"
            "旧候補は【旧】・備考キーワード・スコアで補助しています。"
        )


if __name__ == "__main__":
    main()
