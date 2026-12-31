"""Run the integrated coordinator in a temporary copy of the app."""

import sys, urllib.request, os, json, hashlib, subprocess, time, tempfile, socket, shutil
from pathlib import Path
from contextlib import ExitStack
from staging import transition

BASE = Path(__file__).resolve().parent
CACHE = BASE / ".cache"
CACHE.mkdir(exist_ok=True)
SDK = "https://www.gstatic.com/firebasejs/10.14.1/"
JAR = "https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.19.8.jar"
FILES = {
    SDK
    + "firebase-app.js": "19f05d67deadb1a1fba077c18611c3c9b2fdd5b4ebbd0a5e391498925ebae23e",
    SDK
    + "firebase-auth.js": "b51687c5729f9516e2e65cf3b4735a5a4d4bc707c7754221cc53cb9fd799c21a",
    SDK
    + "firebase-firestore.js": "39bd17897082983e072d4b99caa2ca2f2fbf9eac644bc613ff93cf59a9646b46",
    JAR: "9d43599ed6151199e8d604dc87fac51218e49e5f3a48519b1ae560bbe5e3382d",
}


def provision():
    for url, digest in FILES.items():
        target = CACHE / url.split("/")[-1]
        if not target.exists():
            with urllib.request.urlopen(url, timeout=120) as response:
                body = response.read()
            if hashlib.sha256(body).hexdigest() != digest:
                raise ValueError("Unexpected download " + target.name)
            target.write_bytes(body)
        if hashlib.sha256(target.read_bytes()).hexdigest() != digest:
            raise ValueError("Unexpected cached bytes " + target.name)


def stop(proc):
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=6)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


def main():
    if not __debug__:
        raise RuntimeError("Assertions must be enabled")
    if len(sys.argv) < 2 or sys.argv[2:] not in ([], ["--transition"]):
        sys.exit("Usage: python run.py PATH_TO_PR46_CHECKOUT [--transition]")
    root = Path(sys.argv[1]).resolve()
    if not all(
        (root / name).is_file()
        for name in [
            "cloud-sync.js",
            "cloud-target.js",
            "index.html",
            "firebase/firestore.rules",
            "pftl_hymns.json",
        ]
    ):
        sys.exit("Expected a PR 46 checkout")
    rules = (root / "firebase/firestore.rules").read_bytes()
    if "--transition" in sys.argv[2:]:
        rules = transition(rules.decode()).encode()
    print("Rules SHA-256", hashlib.sha256(rules).hexdigest(), flush=True)
    tool = BASE / "node_modules/firebase-tools/package.json"
    if not tool.is_file() or json.loads(tool.read_text())["version"] != "14.27.0":
        sys.exit("Install firebase-tools 14.27.0 in this test directory first")
    provision()
    ports = [19099, 18080]
    for port in ports:
        with socket.socket() as s:
            # Allow consecutive runs while retired loopback sockets are in TIME_WAIT.
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            s.bind(("127.0.0.1", port))
            s.listen(1)
    with tempfile.TemporaryDirectory() as path, ExitStack() as cleanup:
        tmp = Path(path)
        # No live project registration, credentials, cached files or deployment
        # settings travel into this build.
        trial = tmp / "client"
        trial.mkdir()
        for pattern in ("*.js", "index.html", "*.css", "*.png", "*.ico",
                        "*_hymns.json", "manifest.json", "vendor/soundfont-player.min.js"):
            for source in root.glob(pattern):
                if source.is_symlink() or not source.resolve().is_relative_to(root):
                    raise RuntimeError("Unexpected checkout path")
                target = trial / source.relative_to(root)
                target.parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(source, target)
        print("Integrated coordinator SHA-256",
              hashlib.sha256((trial / "cloud-sync.js").read_bytes()).hexdigest(), flush=True)
        conf = {
            "firestore": {"rules": "firestore.rules"},
            "emulators": {
                "auth": {"host": "127.0.0.1", "port": 19099},
                "firestore": {"host": "127.0.0.1", "port": 18080},
                "ui": {"enabled": False},
                "singleProjectMode": True,
            },
        }
        (tmp / "firebase.json").write_text(json.dumps(conf))
        (tmp / "firestore.rules").write_bytes(rules)
        env = dict(
            os.environ,
            CI="1",
            FIREBASE_EMULATORS_PATH=str(CACHE),
            FIREBASE_CLI_DISABLE_USAGE="true",
            NO_PROXY="127.0.0.1,localhost",
            no_proxy="127.0.0.1,localhost",
        )
        for key in [
            "FIREBASE_TOKEN",
            "GOOGLE_APPLICATION_CREDENTIALS",
            "FIREBASE_CONFIG",
            "GCLOUD_PROJECT",
            "GOOGLE_CLOUD_PROJECT",
        ]:
            env.pop(key, None)
        # Run local simulators directly. No credentials or CLI sign-in is needed.
        auth = """const {AuthEmulator,SingleProjectMode}=require('./node_modules/firebase-tools/lib/emulator/auth/index.js');
  new AuthEmulator({host:'127.0.0.1',port:19099,projectId:'demo-song-leader',singleProjectMode:SingleProjectMode.ERROR}).start().catch(e=>{console.error(e.message);process.exit(1)});"""
        procs = []
        for name, cmd, wd in [
            (
                "firestore",
                [
                    "java",
                    "-jar",
                    str(CACHE / JAR.split("/")[-1]),
                    "--host",
                    "127.0.0.1",
                    "--port",
                    "18080",
                    "--project_id",
                    "demo-song-leader",
                    "--single_project_mode",
                    "--single_project_mode_error",
                    "--rules",
                    "firestore.rules",
                ],
                tmp,
            ),
            ("auth", ["node", "-e", auth], BASE),
        ]:
            log = cleanup.enter_context((tmp / (name + ".log")).open("wb"))
            proc = subprocess.Popen(
                cmd, cwd=wd, env=env, stdout=log, stderr=subprocess.STDOUT
            )
            procs.append(proc)
            cleanup.callback(stop, proc)
        for port in ports:
            for i in range(180):
                if any(p.poll() is not None for p in procs):
                    raise RuntimeError(
                        "Emulator exited during startup. Check Node, Java and available ports."
                    )
                try:
                    with socket.create_connection(("127.0.0.1", port), timeout=0.3):
                        break
                except OSError:
                    time.sleep(0.2)
            else:
                raise RuntimeError("Emulator startup timed out")
        subprocess.run(
            [sys.executable, str(BASE / "rehearse.py"), str(trial), *sys.argv[2:]],
            env=env,
            cwd=tmp,
            check=True,
        )


if __name__ == "__main__":
    main()
