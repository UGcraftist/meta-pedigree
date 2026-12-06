"""The migration ledger must name a receipt or an explicit unproven marker."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LEDGER = ROOT / "docs/design/data-model.md"


def rows() -> list[list[str]]:
    text = LEDGER.read_text(encoding="utf-8")
    start = text.index("| 迁移 | 任务 |")
    end = text.index("\n\n", start)
    parsed: list[list[str]] = []
    for line in text[start:end].splitlines():
        if not line.startswith("| `"):
            continue
        parsed.append([cell.strip() for cell in line.split("|")[1:-1]])
    return parsed


def test_every_dev_receipt_is_named_or_unproven() -> None:
    for cells in rows():
        assert len(cells) == 8, cells
        migration, dev_receipt, prod = cells[0], cells[5], cells[6]
        assert "meta-pedigree-dev:" in dev_receipt or "unproven" in dev_receipt or "`ok`" in dev_receipt, (
            f"{migration}: dev receipt is neither a named receipt nor unproven: {dev_receipt}"
        )
        assert prod == "—" or ("`ok`" in prod and "prod.jsonl" in prod), (
            f"{migration}: prod must stay — or name a T-023b receipt, got {prod!r}"
        )


def test_0015_is_the_first_script_receipt() -> None:
    by_name = {cells[0]: cells for cells in rows()}
    row = by_name["`0015_role_timeout`（T-023a）"]
    assert "`ok`" in row[5]
    assert "wrapped=false" in row[5]
    assert "drift=clean" in row[5]


def test_prod_receipts_are_named_in_every_ledger_row() -> None:
    receipts = [
        json.loads(line)
        for line in (ROOT / "supabase/receipts/prod.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    by_version = {receipt["version"]: receipt for receipt in receipts}
    assert len(by_version) == 14
    assert [receipt["version"] for receipt in receipts] == [
        "0001", "0002", "0003", "0004", "0005", "0006", "0008",
        "0009", "0010", "0011", "0012", "0013", "0014", "0015",
    ]
    for cells in rows():
        match = re.match(r"`(\d{4})_", cells[0])
        assert match, cells[0]
        receipt = by_version[match.group(1)]
        assert receipt["status"] == "ok"
        assert receipt["sha256_file"] == receipt["sha256_applied"]
        assert "`ok`" in cells[6] and "prod.jsonl" in cells[6]
