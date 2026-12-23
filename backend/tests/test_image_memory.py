"""Image and OCR work keeps the server's memory small."""

from __future__ import annotations

import sys
import textwrap

import pytest
from PIL import Image, ImageDraw, ImageFont

from app import cardio_ocr
from app.photo_storage import (
    FULL_MAX_SIZE,
    THUMBNAIL_MAX_SIZE,
    _covering,
    _decode_photo,
    _within,
    _write_machine_variants,
    _write_profile_variant,
)

ORIENTATION = 0x0112
ROTATED_90 = 6


def jpeg(path, size=(4000, 3000), orientation: int | None = None):
    with Image.new("RGB", size, (90, 140, 200)) as image:
        ImageDraw.Draw(image).rectangle((0, 0, size[0] // 2, size[1] // 2), fill=(240, 90, 40))
        exif = image.getexif()
        if orientation:
            exif[ORIENTATION] = orientation
        image.save(path, format="JPEG", quality=90, exif=exif)
    return path


def test_large_jpegs_decode_at_a_reduced_scale_that_still_covers_the_output(tmp_path):
    photo = jpeg(tmp_path / "photo.jpg")
    with _decode_photo(photo) as full:
        assert full.size == (4000, 3000)
    with _decode_photo(photo, _within(FULL_MAX_SIZE)) as reduced:
        assert reduced.size == (2000, 1500)
    with _decode_photo(photo, _covering(512)) as reduced:
        assert reduced.size == (1000, 750)

    full_path, thumbnail_path = tmp_path / "full.webp", tmp_path / "thumbnail.webp"
    assert _write_machine_variants(photo, full_path, thumbnail_path) == (1800, 1350)
    with Image.open(thumbnail_path) as thumbnail:
        assert max(thumbnail.size) == THUMBNAIL_MAX_SIZE[0]
        # The orange quarter is still where it was.
        assert thumbnail.getpixel((40, 40))[0] > 200
    _write_profile_variant(photo, tmp_path / "profile.webp")
    with Image.open(tmp_path / "profile.webp") as profile:
        assert profile.size == (512, 512)


def test_reduced_decoding_keeps_photos_upright_and_small_ones_whole(tmp_path):
    turned = jpeg(tmp_path / "turned.jpg", orientation=ROTATED_90)
    assert _write_machine_variants(turned, tmp_path / "a.webp", tmp_path / "b.webp") == (1350, 1800)

    small = jpeg(tmp_path / "small.jpg", size=(1200, 900))
    with _decode_photo(small, _within(FULL_MAX_SIZE)) as image:
        assert image.size == (1200, 900)
    assert _write_machine_variants(small, tmp_path / "c.webp", tmp_path / "d.webp") == (1200, 900)


FAKE_CHILD = textwrap.dedent(
    """
    import json, sys
    width, height = (int(v) for v in sys.stdin.buffer.readline().split())
    pixels = sys.stdin.buffer.read()
    assert len(pixels) == width * height * 3
    if pixels[:3] != bytes([255, 255, 255]):
        sys.exit("unexpected image")
    json.dump({"txts": ["Duration 30 min"], "scores": [0.99],
               "boxes": [[[0, 0], [30, 0], [30, 10], [0, 10]]]}, sys.stdout)
    """
)


def screenshot(size=(32, 32)) -> Image.Image:
    return Image.new("RGB", size, "white")


def test_the_ocr_engine_runs_in_its_own_process(monkeypatch):
    monkeypatch.setattr(cardio_ocr, "OCR_CHILD", ("-c", FAKE_CHILD))
    with screenshot() as image:
        result = cardio_ocr._ocr_engine()(image)
    assert result.txts == ["Duration 30 min"]
    assert result.scores == [0.99]

    monkeypatch.setattr(cardio_ocr, "OCR_CHILD", ("-c", "import sys; sys.exit('engine failed')"))
    with screenshot() as image, pytest.raises(RuntimeError, match="engine failed"):
        cardio_ocr._ocr_engine()(image)


def test_a_real_scan_reads_text_without_loading_the_engine_in_the_server():
    font = ImageFont.load_default(size=56)
    with Image.new("RGB", (900, 700), "black") as image:
        draw = ImageDraw.Draw(image)
        draw.text((60, 120), "Workout Time", fill="white", font=font)
        draw.text((60, 220), "0:32:10", fill="white", font=font)
        draw.text((60, 400), "Avg. Heart Rate", fill="white", font=font)
        draw.text((60, 500), "148BPM", fill="white", font=font)
        result = cardio_ocr._ocr_engine()(image)
    text = " ".join(result.txts)
    assert "0:32:10" in text
    assert "148" in text
    assert len(result.scores) == len(result.boxes) == len(result.txts)
    assert "onnxruntime" not in sys.modules
    assert "rapidocr" not in sys.modules
