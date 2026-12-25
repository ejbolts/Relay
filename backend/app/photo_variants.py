"""Smaller copies of stored photos, for the places that draw them small.

Workout and machine photos keep a full copy (1800 px) and a thumbnail (360 px). Feed cards and
inline views on phones are about 1000 px wide on a 3× screen, so they get a medium copy
(1080 px) instead of the full one. Profile photos keep a 512 px square; lists draw them at up to
64 px, so they get a small copy (192 px, enough for 64 px on a 3× screen).

Each copy is made from the stored WebP file and named after it, so the database needs no new
column and account archives and backups need not carry it. It is made at upload, or the first
time it is asked for when the photo was stored before it existed (or restored from an archive).
A photo already within the copy's size is served as it is, without a copy.
"""

from __future__ import annotations

import threading
import uuid
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from .errors import api_error


@dataclass(frozen=True)
class CopySize:
    box: tuple[int, int]
    quality: int


# Keep the width advertised by the clients for high-density screens. Only new medium
# copies use the lower quality. Stored copies and full-size photos keep their bytes.
MEDIUM = CopySize((1080, 1080), 70)
SMALL_PROFILE = CopySize((192, 192), 82)
# Stored copies are at most 1800 px square; anything bigger was not written by this app.
MAX_STORED_PIXELS = 1800 * 1800

# Copies made on request share two slots, so a feed full of older photos decodes at most two
# 1800 px images (about 13 MB each) at a time.
_on_request = threading.BoundedSemaphore(2)

_MEDIUM_SUFFIX = "-medium.webp"
_SMALL_SUFFIX = "-small.webp"


def medium_filename(full_filename: str) -> str:
    """The medium copy's name, from the full photo's (``<token>-full.webp``)."""
    return f"{full_filename.removesuffix('.webp').removesuffix('-full')}{_MEDIUM_SUFFIX}"


def small_profile_filename(filename: str) -> str:
    """The small copy's name, from the stored profile photo's (``<token>.webp``)."""
    return f"{filename.removesuffix('.webp')}{_SMALL_SUFFIX}"


def write_scaled_copy(source: Path, target: Path, size: CopySize) -> bool:
    """Write ``source`` shrunk to fit ``size`` as WebP at ``target``.

    Returns False, writing nothing, when the photo already fits. Raises ``ValueError`` for a file
    this app could not have stored.
    """
    with Image.open(source, formats=["WEBP"]) as image:
        if image.width * image.height > MAX_STORED_PIXELS:
            raise ValueError("stored photo is larger than any copy this app writes")
        if image.width <= size.box[0] and image.height <= size.box[1]:
            return False
        image.load()
        with ImageOps.contain(image, size.box, Image.Resampling.LANCZOS) as copy:
            # method 4: about 4% larger than 6 at two thirds of the time.
            copy.save(target, format="WEBP", quality=size.quality, method=4)
    return True


def _made_on_request(source: Path, target: Path, size: CopySize) -> Path:
    with _on_request:
        if target.is_file():
            return target
        partial = target.with_name(f"{target.name}.{uuid.uuid4().hex}.partial")
        try:
            if not write_scaled_copy(source, partial, size):
                return source
            partial.replace(target)
            if source.is_file():
                return target
            # The photo was deleted meanwhile, when it had no copy yet to delete with it.
            target.unlink(missing_ok=True)
        except (Image.DecompressionBombError, UnidentifiedImageError, OSError, ValueError):
            if source.is_file():
                # Serve the photo it would have been made from rather than nothing.
                return source
        finally:
            partial.unlink(missing_ok=True)
        raise api_error(404, "photo_not_found", "That photo was deleted.")


def scaled_copy(source: Path, target_name: str, size: CopySize) -> Path:
    """The stored copy of ``source`` that fits ``size``, made now if it is missing.

    Falls back to ``source`` when the photo already fits or the copy cannot be made.
    """
    target = source.with_name(target_name)
    if Path(target_name).name != target_name:
        return source
    if target.is_file():
        return target
    return _made_on_request(source, target, size)


def medium_copy(full_path: Path) -> Path:
    """The medium copy of a stored full photo (or the full photo when it is already small)."""
    return scaled_copy(full_path, medium_filename(full_path.name), MEDIUM)


def small_profile_copy(path: Path) -> Path:
    """The small copy of a stored profile photo (or the photo when it is already small)."""
    return scaled_copy(path, small_profile_filename(path.name), SMALL_PROFILE)
