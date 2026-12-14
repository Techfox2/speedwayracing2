# desktop/

The **PC packaging wrapper** that turns the web client into a Windows (first), macOS and Linux app: window, installer, auto-update, native bridges (Steam, file saves, controller vibration where needed).

**Empty for now.** The wrapper is proposed in [ADR 0012](../docs/decisions/0012-pc-wrapper.md) (Electron recommended over Tauri; the owner decides after OS tests, #19); what the PC version needs is in [platforms.md](../docs/technical/platforms.md#pc-version-plan-prompt-18-part-e). Planned for milestone M6.

**Belongs here:** wrapper config, native bridge code, packaging and signing scripts (no signing keys!).
**Does not belong here:** game logic or UI (→ [`client/`](../client/README.md)); built installers (git-ignored); certificates or secrets.

**Naming:** see [conventions.md](../docs/technical/conventions.md). Store notes: [platforms.md](../docs/technical/platforms.md).
