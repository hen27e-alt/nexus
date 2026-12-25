# nexus.spec — PyInstaller spec for NEXUS.exe
# Build with: pyinstaller nexus.spec

import sys
from pathlib import Path

block_cipher = None

a = Analysis(
    ['nexus_launcher.py'],
    pathex=[str(Path('.').resolve())],
    binaries=[],
    datas=[
        ('nexus/backend/static', 'nexus/backend/static'),
    ],
    hiddenimports=[
        'uvicorn',
        'uvicorn.logging',
        'uvicorn.loops',
        'uvicorn.loops.auto',
        'uvicorn.protocols',
        'uvicorn.protocols.http',
        'uvicorn.protocols.http.auto',
        'uvicorn.protocols.websockets',
        'uvicorn.protocols.websockets.auto',
        'uvicorn.lifespan',
        'uvicorn.lifespan.on',
        'fastapi',
        'pydantic',
        'pydantic_settings',
        'httpx',
        'aiosqlite',
        'nexus.backend.app',
        'nexus.backend.config',
        'nexus.backend.registry.engines',
        'nexus.backend.routes.engines',
        'nexus.backend.routes.jobs',
        'nexus.backend.clients.leonidas',
        'nexus.backend.clients.zula',
    ],
    hookspath=[],
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='NEXUS',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
    icon=None,
)
