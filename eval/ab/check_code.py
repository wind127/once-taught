"""Run functional checks only on the eight inspected, digest-pinned Python answers."""
import hashlib
import json
from pathlib import Path
import re

# Never automatically accept or run replacement model outputs.
REVIEWED = {
    "bbfc173f09": ("packs", "67921dae5a381d8fccc32ee5925e15081424bbd121534f09956f7b987f650792"),
    "a33921079a": ("packs", "317276301705017a7a1a2578be60d4deb45d20135d0c0468ad0891a314d4f313"),
    "322b0cf54d": ("slug", "d1faaadd83f20e8df983b27119130bcb5d309c7547fd0eb8092bcc772bb5b3aa"),
    "435163d1eb": ("slug", "d1faaadd83f20e8df983b27119130bcb5d309c7547fd0eb8092bcc772bb5b3aa"),
    "87ed7ea897": ("split_beads", "6e0abed7d09ec9b2ab727e4e05ecd69225c4b289db36f92ee520efd13404d719"),
    "a862d2c655": ("split_beads", "a54cbcfec899237ba31aa7d4470798457dd50f378fcbe3582fdf7e841aa9f852"),
    "bc6d7009a0": ("unique_tags", "d3c752080c5f299d5d4992064e59eacb614b2ac8c093223ac5aec85dfc4dcc2f"),
    "3ea2cb335f": ("unique_tags", "0752eaab23f09253f8bf42a29b5d46e86cb4f35ab8049d93e13e737c41d1edb5"),
}


def load_reviewed():
    sources = {}
    root = Path(__file__).resolve().parent / "record"
    for index in range(1, 9):
        for row in json.loads((root / f"answers-{index}.json").read_text(encoding="utf-8-sig")):
            key = row["id"]
            if key not in REVIEWED:
                continue
            match = re.search(r"[\x60~]{3}(?:python|py)?\s*\n(.*?)[\x60~]{3}", row["text"], re.S)
            code = (match.group(1) if match else row["text"]).strip()
            if key in sources or hashlib.sha256(code.encode()).hexdigest() != REVIEWED[key][1]:
                raise ValueError("Duplicate or unreviewed code")
            sources[key] = code
    if sources.keys() != REVIEWED.keys():
        raise ValueError("Missing reviewed answer")
    return sources


def check(name, fn):
    if name == "slug":
        examples = [
            ("", ""), (" A  B ", "a-b"), ("a\t B\nC", "a-b-c"),
            ("  中文 / A..  b!?  ", "中文-/-a..-b!?"), ("a--b", "a--b"),
            ("\n\t ", ""), ("ß x", "ß-x"), ("A\u3000B", "a-b"),
        ]
        for text, expected in examples:
            assert fn(text) == expected
        return len(examples)
    if name == "unique_tags":
        examples = [
            ([], []), ([" a ", "", "A", "b"], ["a", "b"]), ([" \t", "\n"], []),
            ([" B", "A", "b  ", "a"], ["B", "A"]), (["X y", "x Y"], ["X y"]),
            ([" 山", "山", "山川"], ["山", "山川"]), (["ab", "AB", "a"], ["ab", "a"]),
            (["0", " 1", "0 "], ["0", "1"]),
        ]
        for tags, expected in examples:
            original = list(tags)
            actual = fn(tags)
            assert tags == original and actual is not tags and actual == expected
        return len(examples)
    total = 0
    for size in (1, 2, 3, 7, 11, 10**31 + 1):
        for n in (0, 1, size - 1, size, size + 1, size * 3, size * 3 + 1, 10**33 - 1):
            q, r = divmod(n, size)
            output = fn(n, size)
            if name == "packs":
                assert type(output) is int and output == q + int(r > 0)
            else:
                assert name == "split_beads" and output == (q, r)
            total += 1
    return total


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run without -O")
    total = 0
    for key, code in load_reviewed().items():
        name = REVIEWED[key][0]
        ns = {"__builtins__": {"set": set, "str": str}}
        exec(compile(code, "<reviewed answer>", "exec"), ns)
        total += check(name, ns[name])
    print(f"{len(REVIEWED)} reviewed functions passed {total} functional cases")
