# NEXUS Workbench Design System

## Direction

Premium graphite desktop environment: restrained cyan by default, high contrast, quiet surfaces, precise typography, thin borders and minimal glow. The interface should communicate operational status before decoration.

## Tokens

The renderer stylesheet defines:
- `--bg`: application canvas
- `--surface` / `--surface-raised`: panels and elevated controls
- `--border` / `--border-soft`: separation
- `--text`, `--text-muted`, `--text-faint`: hierarchy
- `--accent` / `--accent-dim`: active controls and selection
- `--ok`, `--warn`, `--error`: status semantics

Accent variants: cyan, violet, blue. Density variants: comfortable and compact. Theme variants: dark, light, system.

## Shell

- Sidebar groups workspace destinations and system settings.
- Brand lockup uses an N monogram with NEXUS wordmark.
- Server status remains visible at the bottom of the sidebar.
- Account identity and sign-out stay in the lower utility area.
- Main content owns page heading, context and actions.

## Localization and direction

- Hebrew is the default language and uses document-level RTL.
- English uses LTR.
- Direction changes are applied at the document root.
- Code-like values, IP addresses, IDs, paths and log text must remain LTR-isolated in future localized screens.

## Interaction and accessibility

- All interactive controls have visible keyboard focus.
- Controls use semantic buttons, labels and selects.
- Selected accent is communicated by an outline, not color alone.
- Responsive sidebar and content spacing support narrow desktop windows.
- No preference is shown as a real system capability unless it is implemented and persisted.

## Current scope

The initial implementation covers the shell, login presentation, language, theme, accent, density and landing-page preferences. Existing operational screens are not yet fully localized or migrated to shared components.
