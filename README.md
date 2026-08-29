# math-copy-latex

A [Hermes desktop](https://github.com/NousResearch/hermes-agent) plugin: **click any formula in the chat to copy its LaTeX source.**

Hover a KaTeX-rendered formula and a faint pill-shaped tint appears; click and the exact LaTeX the model emitted is on your clipboard — silently, no toast, no interruption.

<p align="center"><em>hover → pill tint · click → LaTeX copied</em></p>

## Why it's exact

KaTeX embeds the original source of every rendered formula inside the DOM as
`<annotation encoding="application/x-tex">`. This plugin reads **that** — it never
reverse-engineers math back into TeX. What you copy is byte-for-byte what the
model wrote.

## Features

- **Click-to-copy** — inline (`$…$`) and display (`$$…$$`) formulas alike
- **Quiet by design** — no success toast; the clipboard is the feedback. Only failures surface (a notification you'd actually want)
- **Faint pill hover affordance** — theme-aware (`color-mix` over the app accent), adapts to light & dark
- **Selection-safe** — text you selected manually is never stolen by a stray click
- **Two ⌘K toggles** (persisted):
  - `Math Copy LaTeX: toggle click-to-copy` — live on/off without touching settings
  - `Math Copy LaTeX: toggle $…$ delimiters` — copy bare source or wrap it in `$…$` (default: wrapped)
- **Zero footprint** — one delegated listener pair, fully unwound on disable/reload; no polling, no React coupling

## Install

### 1. Locate your desktop-plugins folder

The Hermes desktop app loads runtime plugins from:

```
<HERMES_HOME>/desktop-plugins/
```

`HERMES_HOME` is `~/.hermes` by default (`%USERPROFILE%\.hermes` on Windows), or
`~/.hermes/profiles/<name>` when running a named profile. You can confirm the
exact path in the app: **Settings → Plugins → reveal folder**.

### 2. Clone the plugin in

```bash
cd <HERMES_HOME>/desktop-plugins
git clone https://github.com/Yoki-cmd/hermes-plugin-math-copy-latex.git math-copy-latex
```

> The folder name must match the plugin id: `math-copy-latex`.

That's it. The app watches the directory — the plugin loads within seconds, no
restart needed. (Fallback: ⌘K → **Reload desktop plugins**.)

### Manual install

No git? Create `desktop-plugins/math-copy-latex/` and drop
[`plugin.js`](./desktop-plugins/math-copy-latex/plugin.js) inside it.

## Use

1. Ask the agent anything mathy — e.g. *"derive the gaussian integral"*
2. Hover a rendered formula → faint pill tint confirms it's clickable
3. Click → LaTeX source is on your clipboard, silently
4. Paste anywhere: overleaf, your notes, the next prompt

Toggle behavior any time via ⌘K (command palette):

| Command | Effect |
|---|---|
| `Math Copy LaTeX: toggle click-to-copy` | on/off, live |
| `Math Copy LaTeX: toggle $…$ delimiters` | wrapped `$…$` ↔ bare source |

Both choices persist across restarts. The plugin can also be disabled entirely
in **Settings → Plugins** (host-native switch, survives reboots).

## Compatibility

| | |
|---|---|
| Surface | Hermes **desktop app** only (runtime plugin door) |
| Math renderer | KaTeX (the app's default markdown math pipeline) |
| Platforms | Windows / macOS / Linux (pure renderer-side JS) |

Not applicable to the CLI / TUI / messaging surfaces — there is no rendered
formula to click there.

## Files

```
desktop-plugins/math-copy-latex/
└── plugin.js     # the entire plugin — plain ESM, loaded uncompiled
```

## License

MIT © [Yoki-cmd](https://github.com/Yoki-cmd)
