"""NEXUS standalone launcher — bundled as NEXUS.exe via PyInstaller."""
import os
import sys
import pathlib
import subprocess
import webbrowser
import threading
import time

def find_env():
    """Load .env from same directory as the exe."""
    base = pathlib.Path(sys.executable).parent if getattr(sys, "frozen", False) else pathlib.Path(__file__).parent
    env_path = base / ".env"
    if env_path.exists():
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, _, v = line.partition("=")
                os.environ.setdefault(k.strip(), v.strip())

def open_browser():
    time.sleep(4)
    webbrowser.open("http://127.0.0.1:7700/studio")

find_env()

if not os.environ.get("NEXUS_AUTH_TOKEN"):
    print("ERROR: NEXUS_AUTH_TOKEN not set in .env")
    input("Press Enter to exit...")
    sys.exit(1)

print("=" * 45)
print("  NEXUS — Starting on http://127.0.0.1:7700")
print("  Studio: http://127.0.0.1:7700/studio")
print("=" * 45)

threading.Thread(target=open_browser, daemon=True).start()

import uvicorn
from nexus.backend.app import app

uvicorn.run(app, host="127.0.0.1", port=7700)
