"""What the server's derived data depends on: the code that works it out, and nothing else.

``rule_fingerprint`` starts at the function that derives the data and follows every name it uses,
through the app's own imports, to the functions, classes and constants it stands for. Nobody has to
keep a list of them, so none can be forgotten. Comments, docstrings and layout are left out, and so
is code the rules never reach: a new screen, a changed text or a faster read changes nothing here.

When in doubt it counts more rather than less: a module used as a whole counts as a whole, and so do
the statements a reached module runs when it loads and the migrations that name a reached table.
``test_rule_fingerprint.py`` runs the real work and checks that every function it calls was found.
"""

from __future__ import annotations

import ast
import hashlib
from collections.abc import Iterator
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
MIGRATIONS_DIR = APP_DIR.parent / "migrations" / "versions"
WHOLE_MODULE = "*"
DEFINITIONS = (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)


def without_docstrings(tree: ast.Module) -> ast.Module:
    for node in ast.walk(tree):
        if isinstance(node, (ast.Module, *DEFINITIONS)) and ast.get_docstring(node) is not None:
            node.body = node.body[1:] or [ast.Pass()]
    return tree


def bound_names(node: ast.stmt) -> Iterator[str]:
    """The names a top-level statement gives a meaning to; none for one that only runs."""
    if isinstance(node, DEFINITIONS):
        # Registered by its decorator, such as an event listener, it runs without being named.
        if not any("listens_for" in ast.dump(item) for item in node.decorator_list):
            yield node.name
    elif isinstance(node, ast.Import | ast.ImportFrom):
        yield from (alias.asname or alias.name.partition(".")[0] for alias in node.names)
    elif isinstance(node, ast.Assign | ast.AnnAssign | ast.AugAssign | ast.TypeAlias):
        targets = (
            node.targets
            if isinstance(node, ast.Assign)
            else [node.name if isinstance(node, ast.TypeAlias) else node.target]
        )
        for target in targets:
            yield from (item.id for item in ast.walk(target) if isinstance(item, ast.Name))


class Module:
    def __init__(self, source: str):
        self.names: dict[str, list[ast.stmt]] = {}
        self.runs: list[ast.stmt] = []
        self.body = without_docstrings(ast.parse(source)).body
        for node in self.body:
            names = list(bound_names(node))
            for name in names:
                self.names.setdefault(name, []).append(node)
            if not names:
                self.runs.append(node)


def used_names(node: ast.AST) -> Iterator[str]:
    """Every name in a piece of code, annotations written as text included."""
    for item in ast.walk(node):
        if isinstance(item, ast.Name):
            yield item.id
        elif isinstance(item, ast.Constant) and isinstance(item.value, str):
            if item.value.isidentifier():
                yield item.value


class RuleCode:
    """The app's code that ``root`` (``module.name``) reaches."""

    def __init__(self, root: str, app_dir: Path = APP_DIR):
        self.app_dir = app_dir
        self.modules: dict[str, Module] = {}
        # (module, name) of all that was reached, with the code it stands for.
        self.reached: dict[tuple[str, str], list[ast.stmt]] = {}
        self.waiting = [tuple(root.split("."))]
        while self.waiting:
            self.reach(*self.waiting.pop())

    def exists(self, module: str) -> bool:
        return (self.app_dir / f"{module}.py").exists()

    def reach(self, module: str, name: str) -> None:
        if (module, name) in self.reached:
            return
        if module not in self.modules:
            self.modules[module] = Module((self.app_dir / f"{module}.py").read_text("utf-8"))
            self.reach(module, "")
        code = self.modules[module]
        if name == "":
            nodes = code.runs
        elif name == WHOLE_MODULE or name not in code.names:
            nodes = code.body
        else:
            nodes = code.names[name]
        self.reached[module, name] = nodes
        if name == "":
            return  # Such as listeners that tell other devices after a save: only as they are.
        for node in nodes:
            if isinstance(node, ast.ImportFrom) and node.level:
                self.follow_import(node, name)
                continue
            for item in ast.walk(node):
                if isinstance(item, ast.ImportFrom) and item.level:  # Inside a function.
                    self.follow_import(item, WHOLE_MODULE)
            for used in used_names(node):
                if used in code.names and used != name:
                    self.waiting.append((module, used))

    def follow_import(self, node: ast.ImportFrom, name: str) -> None:
        for alias in node.names:
            if name not in (WHOLE_MODULE, alias.asname or alias.name):
                continue
            if node.module and self.exists(node.module):
                self.waiting.append((node.module, alias.name))
            elif self.exists(alias.name):
                self.waiting.append((alias.name, WHOLE_MODULE))

    def tables(self) -> set[str]:
        """The database tables of the reached models."""
        return {
            item.value.value
            for nodes in self.reached.values()
            for node in nodes
            if isinstance(node, ast.ClassDef)
            for item in node.body
            if isinstance(item, ast.Assign)
            and ast.unparse(item.targets[0]) == "__tablename__"
            and isinstance(item.value, ast.Constant)
        }


def meaning(node: ast.stmt, name: str) -> str:
    """The code that gives ``name`` its meaning, without what else an import statement brings."""
    if isinstance(node, ast.Import | ast.ImportFrom) and name not in ("", WHOLE_MODULE):
        aliases = [alias for alias in node.names if name in (alias.asname, alias.name)]
        return "".join(f"{getattr(node, 'module', '')}.{alias.name}" for alias in aliases)
    return ast.dump(node)


def rule_fingerprint(
    root: str, app_dir: Path = APP_DIR, migrations_dir: Path = MIGRATIONS_DIR
) -> str:
    """A digest of the code ``root`` reaches and of the migrations that name its tables."""
    code = RuleCode(root, app_dir)
    digest = hashlib.sha256()
    for (module, name), nodes in sorted(code.reached.items()):
        digest.update(f"{module}.{name}\0".encode())
        for node in nodes:
            digest.update(meaning(node, name).encode())
    tables = code.tables()
    for path in sorted(migrations_dir.glob("*.py")):
        source = path.read_bytes()
        if any(table.encode() in source for table in tables):
            digest.update(path.name.encode() + b"\0" + source)
    return digest.hexdigest()
