# desktop/

The **PC packaging wrapper** that turns the web client into a Windows (first), macOS and Linux app: window, installer, auto-update, native bridges (Steam, file saves, controller vibration where needed).

**Empty for now.** Tauri vs Electron is an open choice in [ADR 0001](../docs/decisions/0001-tech-stack.md); planned for milestone M6.

**Belongs here:** wrapper config, native bridge code, packaging and signing scripts (no signing keys!).
**Does not belong here:** game logic or UI (→ [`client/`](../client/README.md)); built installers (git-ignored); certificates or secrets.

**Naming:** see [conventions.md](../docs/technical/conventions.md). Store notes: [platforms.md](../docs/technical/platforms.md).
