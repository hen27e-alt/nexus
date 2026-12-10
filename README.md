# NEXUS

NEXUS is the local orchestration entry point. LEONIDAS remains an independent engine.

## Windows quick start

From the NEXUS repository root, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\Start-Nexus-Stack.ps1
```

The launcher updates both repositories to `main`, creates/uses a local Python virtual environment, installs both projects, writes one shared `NEXUS_AUTH_TOKEN` to the local-only `.env` files, starts LEONIDAS on `127.0.0.1:8700`, starts NEXUS on `127.0.0.1:7700`, and opens the Studio at:

`http://127.0.0.1:7700/studio`

On first launch, paste the token printed by the launcher (also copied to the clipboard) into Studio Settings. The browser talks only to NEXUS; NEXUS forwards authenticated requests to LEONIDAS.

Logs are written to `nexus-server.log` and `leonidas-server.log` in this repository. The generated `.env` files are local runtime secrets and must never be committed.

## Service map

- Studio: `http://127.0.0.1:7700/studio`
- NEXUS health: `http://127.0.0.1:7700/health`
- LEONIDAS health: `http://127.0.0.1:8700/health`
