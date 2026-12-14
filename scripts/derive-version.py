"""Replay main from the Cloudflare production setup (#56) through #509.

Use conventional PR titles, with breaking footers from the merged commit.
For older titles count new capabilities as features, corrections as fixes,
and tooling, documentation and internal refactors as maintenance.
"""

import json
import re
import subprocess
from collections import Counter

BASE = "5f174a190c903f0a1f37a2cc75b6825383e2054f"
HEAD = "3570778def89e89a21ed103594dcb6d3b0c13c3f"
LEGACY = {
    "feat": {147, 174, 501, 507},
    "fix": {112, 126, 133, 178, 179, 181, 245, 477, 503, 506},
    "maintenance": {120, 180, 197, 246, 247, 424},
}


def bump(number, title, body):
    match = re.match(r"^(\w+)(?:\([^)]+\))?(!)?: ", title)
    if re.search(r"^BREAKING[ -]CHANGE:", body, re.MULTILINE) or (match and match[2]):
        return "major"
    if match:
        kind = match[1]
    else:
        kind = next(key for key, numbers in LEGACY.items() if number in numbers)
    return {"feat": "minor", "fix": "patch", "perf": "patch"}.get(kind, "none")


def main():
    history = subprocess.check_output([
        "gh", "pr", "list", "--repo", "jesuisjony/davar", "--base", "main",
        "--state", "merged", "--search", "merged:2026-03-08..2026-12-14",
        "--limit", "1000", "--json", "number,title,mergeCommit",
    ])
    prs = {pr["mergeCommit"]["oid"]: pr for pr in json.loads(history)}
    commits = subprocess.check_output([
        "git", "log", "--first-parent", "--reverse", "--format=%H%n%B",
        "-z", f"{BASE}..{HEAD}",
    ], text=True).rstrip("\0").split("\0")
    major, minor, patch = 1, 0, 0
    counts = Counter()
    for commit in commits:
        sha, body = commit.split("\n", 1)
        pr = prs[sha]
        change = bump(pr["number"], pr["title"], body)
        counts[change] += 1
        if change == "major":
            major, minor, patch = major + 1, 0, 0
        elif change == "minor":
            minor, patch = minor + 1, 0
        elif change == "patch":
            patch += 1
        print(f'#{pr["number"]} {change} {major}.{minor}.{patch} {pr["title"]}')
    print(f"{major}.{minor}.{patch} from {counts.total()} PRs {dict(counts)}")


if __name__ == "__main__":
    main()
