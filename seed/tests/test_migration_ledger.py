"""The migration ledger must name a receipt or an explicit unproven marker."""

from __future__ import annotations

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
        assert prod == "—", f"{migration}: prod must stay — until T-023b, got {prod!r}"


def test_0015_is_the_first_script_receipt() -> None:
    by_name = {cells[0]: cells for cells in rows()}
    row = by_name["`0015_role_timeout`（T-023a）"]
    assert "`ok`" in row[5]
    assert "wrapped=false" in row[5]
    assert "drift=clean" in row[5]
