import mimetypes
import stat
from pathlib import Path

import anyio
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from starlette.types import Scope


def accepts_brotli(scope: Scope) -> bool:
    """Whether the request's Accept-Encoding allows Brotli (`br` without `q=0`)."""
    for name, value in scope.get("headers", []):
        if name.lower() != b"accept-encoding":
            continue
        for part in value.decode("latin-1").split(","):
            coding, *params = (piece.strip() for piece in part.split(";"))
            if coding.lower() != "br":
                continue
            for param in params:
                key, _, quality = param.partition("=")
                if key.strip().lower() == "q":
                    try:
                        return float(quality) > 0
                    except ValueError:
                        return False
            return True
    return False


class FrontendFiles(StaticFiles):
    """Revalidate the app shell and worker; only hashed assets are immutable.

    The build writes a Brotli copy beside the app shell, which carries Home's opening styles, and
    beside larger hashed scripts and stylesheets (frontend/scripts/precompress-assets.mjs). A
    browser that accepts Brotli gets that copy, which is smaller than the proxy's own compression
    and costs nothing per request; the proxy leaves an already encoded answer as it is. Any other
    browser gets the file itself.
    """

    async def get_response(self, path: str, scope: Scope) -> Response:
        hashed = Path(path).parts[:1] == ("assets",)
        # "/" arrives as ".", which html=True answers with index.html.
        shell = path in {".", "index.html"}
        response = None
        if hashed or shell:
            response = await self._brotli_response("index.html" if shell else path, scope)
        if response is None:
            response = await super().get_response(path, scope)
        if hashed and response.status_code in {200, 304}:
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        else:
            response.headers["Cache-Control"] = "no-cache, max-age=0, must-revalidate"
        if (hashed or shell) and response.status_code in {200, 304}:
            response.headers.add_vary_header("Accept-Encoding")
        return response

    async def _brotli_response(self, path: str, scope: Scope) -> Response | None:
        if scope["method"] not in {"GET", "HEAD"} or not accepts_brotli(scope):
            return None
        try:
            full_path, stat_result = await anyio.to_thread.run_sync(self.lookup_path, f"{path}.br")
        except (OSError, ValueError):
            return None  # The usual lookup answers with the right error.
        if stat_result is None or not stat.S_ISREG(stat_result.st_mode):
            return None
        response = self.file_response(full_path, stat_result, scope)
        if response.status_code != 304:
            media_type = mimetypes.guess_type(path)[0] or "text/plain"
            if media_type.startswith("text/"):
                media_type += "; charset=utf-8"
            response.headers["Content-Type"] = media_type
            response.headers["Content-Encoding"] = "br"
        return response
