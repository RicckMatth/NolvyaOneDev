#!/usr/bin/env python3
"""Nolvya One: scoped, opt-in file synchronization for a GitHub Codespace."""
import getpass
import hashlib
import json
import os
import re
import secrets
import stat
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import warnings

LIMIT = 131072
IDLE_DELAYS = (8, 16, 30, 45)
SECRET = re.compile(r"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16})\b")
PROTECTED = re.compile(r"^(?:\.env(?:\..*)?|\.npmrc|\.pypirc|\.netrc|id_(?:rsa|ed25519|ecdsa|dsa)(?:\.pub)?)$", re.I)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def safe_path(p):
    if not isinstance(p, str) or not p or len(p.encode()) > 512 or re.search(r"[\x00-\x1f\x7f\\:]", p):
        return False
    parts = p.split("/")
    return (all(x and x not in (".", "..") and x.lower() not in
                (".git", ".github", ".devcontainer", ".nolvya") and not PROTECTED.fullmatch(x)
                for x in parts)
            and not re.search(r"\.(?:pem|key|p12|pfx|keystore)$", p, re.I))


def git(root, *args):
    p = subprocess.run(["git", "-C", root, "--literal-pathspecs", *args],
                       capture_output=True, text=True, timeout=10, check=True)
    return p.stdout.strip()


def identity(root):
    remote = git(root, "remote", "get-url", "origin")
    match = re.fullmatch(r"(?:https://github\.com/|git@github\.com:)([\w-]+/[\w.-]+?)(?:\.git)?/?", remote, re.I)
    branch = git(root, "symbolic-ref", "--quiet", "--short", "HEAD")
    sha = git(root, "rev-parse", "HEAD")
    space = os.environ.get("CODESPACE_NAME", "")
    if not match or not branch or not re.fullmatch(r"[a-f0-9]{40}", sha) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,127}", space):
        raise ValueError("Execute dentro do Codespace com origin GitHub e branch ativa.")
    return {"repo": match.group(1), "branch": branch, "baseSha": sha, "codespace": space}


def apply_file(root, item):
    p, content, expected = item.get("path"), item.get("content"), item.get("expectedHash")
    if (not safe_path(p) or not isinstance(content, str) or "\0" in content
            or SECRET.search(content) or len(content.encode()) > LIMIT
            or not isinstance(expected, str) or not re.fullmatch(r"[a-f0-9]{64}", expected)):
        return "error"
    fd = None
    temp = None
    try:
        tracked = git(root, "ls-files", "--stage", "--error-unmatch", "--", p)
        if not re.match(r"^(100644|100755) [a-f0-9]{40} 0\t", tracked):
            return "error"
        fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        parts = p.split("/")
        for part in parts[:-1]:
            child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        name = parts[-1]

        def read_current():
            f = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
            try:
                st = os.fstat(f)
                if not stat.S_ISREG(st.st_mode) or st.st_size > LIMIT:
                    raise ValueError("Arquivo indisponível")
                with os.fdopen(f, "rb", closefd=False) as stream:
                    data = stream.read(LIMIT + 1)
                if len(data) > LIMIT or b"\0" in data:
                    raise ValueError("Arquivo indisponível")
                data.decode("utf-8")
                return digest(data), st.st_mode
            finally:
                os.close(f)

        current, mode = read_current()
        data = content.encode("utf-8")
        target = digest(data)
        if current == target:
            return "applied"
        if current != expected:
            return "conflict"
        temp = ".nolvya-sync-" + secrets.token_hex(12)
        out = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=fd)
        with os.fdopen(out, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fchmod(stream.fileno(), stat.S_IMODE(mode))
            os.fsync(stream.fileno())
        if read_current()[0] != expected:
            return "conflict"
        os.replace(temp, name, src_dir_fd=fd, dst_dir_fd=fd)
        temp = None
        return "applied"
    except (OSError, ValueError, subprocess.SubprocessError, UnicodeError):
        return "error"
    finally:
        if temp and fd is not None:
            try:
                os.unlink(temp, dir_fd=fd)
            except FileNotFoundError:
                pass
        if fd is not None:
            os.close(fd)


def read_tracked(root, path):
    """Read only tracked regular UTF-8 files without following symlinks."""
    if not safe_path(path):
        return None
    fd = None
    try:
        tracked = git(root, "ls-files", "--stage", "--error-unmatch", "--", path)
        if not re.match(r"^(100644|100755) [a-f0-9]{40} 0\t", tracked):
            return None
        fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        parts = path.split("/")
        for part in parts[:-1]:
            child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        f = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
        with os.fdopen(f, "rb") as stream:
            st = os.fstat(stream.fileno())
            if not stat.S_ISREG(st.st_mode) or st.st_size > LIMIT:
                return None
            data = stream.read(LIMIT + 1)
        if len(data) > LIMIT or b"\0" in data:
            return None
        content = data.decode("utf-8")
        return None if SECRET.search(content) else content
    except (OSError, ValueError, UnicodeError, subprocess.SubprocessError):
        return None
    finally:
        if fd is not None:
            os.close(fd)


def head_hash(root, path):
    if not safe_path(path):
        return None
    try:
        spec = "HEAD:" + path
        size = int(git(root, "cat-file", "-s", spec))
        if size > LIMIT:
            return None
        data = subprocess.check_output(["git", "-C", str(root), "cat-file", "blob", spec],
                                       stderr=subprocess.DEVNULL, timeout=10)
        if len(data) > LIMIT or b"\0" in data or SECRET.search(data.decode("utf-8")):
            return None
        return digest(data)
    except (OSError, ValueError, UnicodeError, subprocess.SubprocessError):
        return None


def changed_paths(root, seen):
    try:
        raw = subprocess.check_output(["git", "-C", str(root), "diff", "--name-only",
                                       "--no-renames", "-z", "HEAD", "--"], timeout=10)
        paths = {p.decode("utf-8") for p in raw.split(b"\0") if p}
        return sorted(paths | set(seen))
    except (OSError, UnicodeError, subprocess.SubprocessError):
        return []


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def idle_delay(rounds):
    return IDLE_DELAYS[min(max(rounds, 0), len(IDLE_DELAYS) - 1)]


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Uso: python3 sync-agent.py https://SEU-DOMINIO")
    url = urllib.parse.urlsplit(sys.argv[1])
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.path not in ("", "/") or url.query or url.fragment:
        raise SystemExit("Informe a origem HTTPS do Nolvya One.")
    root = git(os.getcwd(), "rev-parse", "--show-toplevel")
    ident = identity(root)
    token = os.environ.get("NOLVYA_SYNC_TOKEN")
    if not token:
        if not sys.stdin.isatty():
            raise SystemExit("Use um terminal interativo ou NOLVYA_SYNC_TOKEN.")
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            token = getpass.getpass("Token temporário do Nolvya (entrada oculta): ")
    if not re.fullmatch(r"[a-f0-9]{64}", token):
        raise SystemExit("Token inválido.")
    endpoint = urllib.parse.urlunsplit(("https", url.netloc, "/api/sync/agent", "", ""))
    opener = urllib.request.build_opener(NoRedirect)

    def request(body):
        req = urllib.request.Request(endpoint, data=json.dumps(body).encode(), method="POST",
                                     headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
        with opener.open(req, timeout=20) as response:
            return json.loads(response.read(700000))

    print("Sincronização iniciada. Use Ctrl+C para parar. Nenhum commit será criado.", flush=True)
    pending_ack = None
    seen = {}
    idle_rounds = 0
    while True:
        delay = idle_delay(idle_rounds)
        try:
            if identity(root) != ident:
                raise SystemExit("A branch ou revisão mudou. Encerre e crie uma nova sessão.")
            if pending_ack:
                request(pending_ack)
                pending_ack = None
            data = request({"operation": "poll", "identity": ident})
            batch = data.get("batch")
            if batch:
                results = [{"path": f["path"], "status": apply_file(root, f)} for f in batch["files"]]
                for f, result in zip(batch["files"], results):
                    if result["status"] == "applied":
                        seen[f["path"]] = digest(f["content"].encode("utf-8"))
                pending_ack = {"operation": "ack", "id": batch["id"], "results": results}
                request(pending_ack)
                pending_ack = None
                print("Lote processado. Confira o status no Nolvya.", flush=True)
                idle_rounds = 0
                delay = idle_delay(0)
            else:
                # Offer local changes for explicit review. Never send untracked files.
                offered = False
                for path in changed_paths(root, seen):
                    content = read_tracked(root, path)
                    if content is None:
                        continue
                    current = digest(content.encode("utf-8"))
                    baseline = seen.get(path) or head_hash(root, path)
                    if baseline is None or current == baseline:
                        continue
                    try:
                        request({"operation": "offer", "identity": ident,
                                 "file": {"path": path, "content": content, "baseHash": baseline}})
                    except urllib.error.HTTPError as e:
                        if e.code == 409:
                            continue
                        # Older servers do not support inbound sync.
                        if e.code == 503:
                            break
                        raise
                    seen[path] = current
                    offered = True
                    break
                if offered:
                    idle_rounds = 0
                    delay = idle_delay(0)
                else:
                    delay = idle_delay(idle_rounds)
                idle_rounds = min(idle_rounds + 1, len(IDLE_DELAYS) - 1)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404, 409):
                raise SystemExit("Sessão encerrada ou conflito de sessão. Confira o Nolvya.")
            print("Falha temporária no serviço. Tentando novamente.", flush=True)
            delay = 30
        except (OSError, ValueError, subprocess.SubprocessError):
            print("Falha temporária de conexão. Tentando novamente.", flush=True)
            delay = 30
        time.sleep(delay)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nSincronização interrompida.")
