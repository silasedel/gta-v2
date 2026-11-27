"""Builds the tracker page: fills template.html with progress data and inlines the screenshots.

Run: python3 docs/v2/tracker_nov22/build.py  (writes index.html next to this file)
Edit progress.json to update the numbers.
"""

import base64
import json
from pathlib import Path

HERE = Path(__file__).parent


def data_uri(path):
    """Images must be inlined: the artifact viewer did not load them as separate files."""
    encoded = base64.b64encode(path.read_bytes()).decode()
    return f"data:image/jpeg;base64,{encoded}"


def main():
    progress = json.loads((HERE / "progress.json").read_text())
    page = (HERE / "template.html").read_text()
    page = page.replace("{{UPDATED}}", progress["updated"])
    page = page.replace("{{CHUNKS}}", json.dumps(progress["chunks"], indent=2))
    page = page.replace("{{STATS}}", json.dumps(progress["stats"], indent=2))
    for i in range(1, 5):
        page = page.replace(f"{{{{S{i}}}}}", data_uri(HERE / f"s{i}.jpg"))
    (HERE / "index.html").write_text(page)
    print(f"index.html: {len(page) // 1024} KB")


if __name__ == "__main__":
    main()
