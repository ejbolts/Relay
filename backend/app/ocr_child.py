"""Reads the text in one prepared screenshot, in a process of its own (see `cardio_ocr`).

The OCR engine takes a few hundred megabytes while it reads and keeps much of it afterwards, so
the server starts this module for each scan and gets all of it back when the process exits.

Input on stdin: `<width> <height>` and a newline, then the image as raw RGB bytes.
Output on stdout: one JSON object with the engine's `txts`, `scores` and `boxes`.
"""

from __future__ import annotations

import json
import sys


def main() -> None:
    result_stream = sys.stdout
    # The engine logs as it loads; only the result may reach stdout.
    sys.stdout = sys.stderr
    width, height = (int(value) for value in sys.stdin.buffer.readline().split())
    pixels = sys.stdin.buffer.read()

    from PIL import Image
    from rapidocr import RapidOCR

    with Image.frombytes("RGB", (width, height), pixels) as image:
        result = RapidOCR()(image)
    texts = getattr(result, "txts", None)
    scores = getattr(result, "scores", None)
    boxes = getattr(result, "boxes", None)
    json.dump(
        {
            "txts": [str(text) for text in texts] if texts is not None else [],
            "scores": [float(score) for score in scores] if scores is not None else [],
            "boxes": (
                [[[float(x), float(y)] for x, y in box] for box in boxes]
                if boxes is not None
                else []
            ),
        },
        result_stream,
    )
    result_stream.flush()


if __name__ == "__main__":
    main()
