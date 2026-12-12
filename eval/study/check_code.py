"""Check the four manually reviewed left_pad functions from the cross-model study."""
import hashlib
import json
from pathlib import Path
import re

REVIEWED = {
    "a-answers-3": "725a85c8da4b3692e7c5c9d0c13b46b581ab323feda3509e0ccccd0f1b8d1e8a",
    "a-answers-4": "1e9d753cffa38fd4bc2515d389150917cf14703456aeb6f3fa88cc37b63a838c",
    "b-answers-3": "0889a6d1ad51f71c4ab63612bab5505827079f2dcb2c66030cd9846c94c2a9c7",
    "b-answers-4": "5d27c0d02feab2a00ab38b28b63e70f8cdb6d6621d56223abe7bbb7706d05965",
}


def run():
    total = 0
    for stem, digest in REVIEWED.items():
        path = Path(__file__).parent / "record" / (stem + ".json")
        rows = json.loads(path.read_text(encoding="utf-8-sig"))
        text, = [row["text"] for row in rows if "def left_pad" in row["text"]]
        code = re.search(r"[\x60]{3}python\s*\n(.*?)[\x60]{3}", text, re.S)[1].strip()
        if hashlib.sha256(code.encode()).hexdigest() != digest:
            raise ValueError("Unreviewed code")
        env = {"__builtins__": {"str": str, "int": int}}
        exec(compile(code, "<reviewed function>", "exec"), env)
        for value in ["", "a", "a..", ".a", "  ", "测试", "𝛼"]:
            for width in [0, 1, 2, 3, 5, 25]:
                if env["left_pad"](value, width) != "." * max(0, width - len(value)) + value:
                    raise ValueError("Unexpected padding")
                total += 1
    print(f"4 reviewed functions passed {total} functional cases")


if __name__ == "__main__":
    run()
