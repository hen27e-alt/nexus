# NEXUS — ComfyUI Video Production Node Installer
# Run from C:\nexus or any directory. Requires ComfyUI installed at COMFY_ROOT.

param(
    [string]$ComfyRoot = "D:\ComfyUI_windows_portable_nvidia\ComfyUI_windows_portable",
    [switch]$SkipModels,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"
$CUSTOM_NODES = Join-Path $ComfyRoot "ComfyUI\custom_nodes"
$PYTHON = Join-Path $ComfyRoot "python_embeded\python.exe"

function Log($msg) { Write-Host "[nexus-install] $msg" -ForegroundColor Cyan }
function Ok($msg)  { Write-Host "[ok] $msg" -ForegroundColor Green }
function Warn($msg){ Write-Host "[warn] $msg" -ForegroundColor Yellow }
function Err($msg) { Write-Host "[error] $msg" -ForegroundColor Red }

# --- Verify ComfyUI root ---
if (-not (Test-Path $ComfyRoot)) {
    Err "ComfyUI not found at: $ComfyRoot"
    Err "Run with: .\install-comfyui-video-nodes.ps1 -ComfyRoot 'C:\path\to\ComfyUI'"
    exit 1
}
if (-not (Test-Path $PYTHON)) {
    # Try system Python
    $PYTHON = "python"
}
Log "ComfyUI root: $ComfyRoot"
Log "Custom nodes: $CUSTOM_NODES"

# --- Node registry ---
$NODES = @(
    @{
        id      = "VideoHelperSuite"
        repo    = "https://github.com/Kosinkadink/ComfyUI-VideoHelperSuite.git"
        desc    = "Video I/O, frame combining, latent batch utilities"
        license = "GPL-3.0"
        req     = "requirements.txt"
    },
    @{
        id      = "WanVideoWrapper"
        repo    = "https://github.com/kijai/ComfyUI-WanVideoWrapper.git"
        desc    = "WanVideo, VACE, SkyReels, MultiTalk wrappers"
        license = "Apache-2.0"
        req     = "requirements.txt"
    },
    @{
        id      = "AnimateDiff-Evolved"
        repo    = "https://github.com/Kosinkadink/ComfyUI-AnimateDiff-Evolved.git"
        desc    = "AnimateDiff with context windows, motion LoRAs, sliding window"
        license = "Apache-2.0"
        req     = $null
    },
    @{
        id      = "LTXVideo"
        repo    = "https://github.com/Lightricks/ComfyUI-LTXVideo.git"
        desc    = "LTX-2 video model nodes (needs 32GB+ VRAM for full quality)"
        license = "see repo"
        req     = "requirements.txt"
        warn    = "LTX-2 recommends 32GB+ VRAM. On lower VRAM, use draft quality only."
    },
    @{
        id      = "Frame-Interpolation"
        repo    = "https://github.com/Fannovel16/ComfyUI-Frame-Interpolation.git"
        desc    = "RIFE, FILM, IFRNet frame interpolation (smooth video)"
        license = "MIT"
        req     = "requirements-no-cupy.txt"
        install_script = "install.bat"
    },
    @{
        id      = "Video-Nodes"
        repo    = "https://github.com/TensorVizion/ComfyUI-Video-Nodes.git"
        desc    = "20 video nodes: I/O, blending, effects, transitions"
        license = "MIT"
        pip     = @("opencv-python-headless", "bitsandbytes")
    }
)

Log ""
Log "=== NEXUS ComfyUI Video Production Installer ==="
Log "Nodes to install: $($NODES.Count)"
Log ""

$results = @()

foreach ($node in $NODES) {
    $dest = Join-Path $CUSTOM_NODES $node.id
    Log "--- $($node.id) ---"
    Log $node.desc

    if ($node.warn) { Warn $node.warn }

    if (Test-Path $dest) {
        Log "Already installed at $dest — pulling latest..."
        if (-not $DryRun) {
            Push-Location $dest
            git pull --ff-only 2>&1 | Out-Null
            Pop-Location
        }
        $results += @{ id = $node.id; status = "updated" }
    } else {
        Log "Cloning $($node.repo)..."
        if (-not $DryRun) {
            git clone --depth 1 $node.repo $dest 2>&1
        }
        $results += @{ id = $node.id; status = "installed" }
    }

    # Install requirements
    if ($node.req -and -not $DryRun) {
        $reqFile = Join-Path $dest $node.req
        if (Test-Path $reqFile) {
            Log "Installing requirements from $($node.req)..."
            & $PYTHON -m pip install -r $reqFile --quiet 2>&1
        }
    }

    # Install extra pip packages
    if ($node.pip -and -not $DryRun) {
        Log "Installing: $($node.pip -join ', ')..."
        & $PYTHON -m pip install @($node.pip) --quiet 2>&1
    }

    Ok "$($node.id) done."
    Log ""
}

# --- Summary ---
Log "=== INSTALL SUMMARY ==="
foreach ($r in $results) {
    Ok "$($r.id): $($r.status)"
}

Log ""
Log "Next steps:"
Log "1. Restart ComfyUI"
Log "2. Download models (see NEXUS docs or ComfyUI Manager)"
Log "3. Run: cd C:\nexus && git pull && pnpm --filter @nexus/server dev"
Log ""
Log "Models needed for existing ZULA workflows:"
Log "  diffusion_models/wan2.2_ti2v_5B_fp16.safetensors"
Log "  text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors"
Log "  vae/wan2.2_vae.safetensors"
Log "  checkpoints/v1-5-pruned-emaonly.ckpt  (for txt2img_sd15)"
Log ""
if ($DryRun) { Warn "DRY RUN — no changes were made." }
