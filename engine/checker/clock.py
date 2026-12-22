"""Time limits that work without signals or threads, so also inside the browser."""

from __future__ import annotations

import sys
import time


class TimeUp(BaseException):
    """BaseException, so that SymPy's own `except Exception` blocks don't swallow it."""


_deadlines: list[float] = []


def _tick(frame, event, arg):
    if _deadlines and time.perf_counter() > min(_deadlines):
        raise TimeUp()


class limit:
    """with limit(2): ...   raises TimeUp inside the block. Can be nested; the nearest deadline counts."""

    def __init__(self, seconds: float):
        self.seconds = seconds

    def __enter__(self):
        _deadlines.append(time.perf_counter() + self.seconds)
        self.old = sys.getprofile()
        sys.setprofile(_tick)
        return self

    def __exit__(self, *exc):
        sys.setprofile(None)
        _deadlines.pop()
        if _deadlines:
            sys.setprofile(_tick)
        return False


def attempt(seconds, f, *args, default=None):
    """f(*args), or default when it takes too long or fails."""
    start = time.perf_counter()
    try:
        with limit(seconds):
            return f(*args)
    except TimeUp:
        # an outer limit that has run out must still be seen by its owner
        if _deadlines and time.perf_counter() > min(_deadlines):
            raise
        return default
    except RecursionError:
        return default
    except Exception:
        return default
    finally:
        del start
