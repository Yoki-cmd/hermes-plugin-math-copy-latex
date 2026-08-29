/**
 * math-copy-latex — Hermes desktop plugin.
 *
 * Click any KaTeX-rendered formula in the chat transcript to copy its LaTeX
 * source. Data comes from the `<annotation encoding="application/x-tex">`
 * element KaTeX embeds in every rendered formula, so the copied text is the
 * exact source the model emitted — nothing is reverse-engineered.
 *
 * Interaction (deliberately quiet):
 *  - Hover: a faint rounded tint over the formula body — a chip-like afford
 *    that stays out of the way. Theme-aware via color-mix over --ui-accent.
 *  - Click: copy. NO toast, NO sound — the clipboard is the feedback.
 *    Failures (clipboard unavailable) are the only surfaced notification.
 *  - Text selection wins: if the user selected text, click does nothing.
 *
 * Toggle surfaces:
 *  - Settings → Plugins: the host's own enable/disable (default ON).
 *  - Command palette (⌘K): "Math Copy LaTeX: toggle click-to-copy" and
 *    "… toggle $…$ delimiters", persisted via plugin-scoped storage.
 *
 * Mechanics: one delegated mouseover+click pair on `document`, registered
 * through ctx.onDispose so every hot reload / disable fully unwinds them
 * (a leak here would stack listeners and multiply side effects). Handlers
 * are pure functions of event.target, so React re-renders can't orphan them.
 *
 * Plain ESM, loaded uncompiled.
 * Only this import resolves: @hermes/plugin-sdk.
 */

import SDK from '@hermes/plugin-sdk'

// The disk-door loader's SDK shim (sdk/runtime.ts) exposes the SDK as a module
// DEFAULT export; destructured named imports (`import { jsx } from …`) fail on
// some packaged builds with "does not provide an export named 'jsx'". Namespace
// access is the resilient shape.
const { haptic, host } = SDK

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PLUGIN_ID = 'math-copy-latex'

const STORAGE_KEYS = {
  clickToCopy: 'clickToCopy',
  includeDelimiters: 'includeDelimiters'
}

const STYLE_ID = 'hermes-plugin-math-copy-latex-style'

const HOVER_CLASS = 'hermes-mcl-hover'

function injectStyle() {
  if (typeof document === 'undefined') {
    return
  }

  document.getElementById(STYLE_ID)?.remove()

  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = `
/* math-copy-latex — quiet chip tint on hover, theme-aware */
.${HOVER_CLASS} {
  cursor: pointer;
  border-radius: 6px;
  background: color-mix(in srgb, var(--ui-accent) 6%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-accent) 6%, transparent);
  transition: background 120ms ease, box-shadow 120ms ease;
}
/* Display formulas sit in their own block: pad slightly so the pill hugs */
.katex-display.${HOVER_CLASS} {
  display: block;
  padding: 3px 6px;
  margin: -3px -6px;
}
`
  document.head.appendChild(style)
}

// ---------------------------------------------------------------------------
// Math target resolution
// ---------------------------------------------------------------------------

/**
 * From an event target, find the enclosing KaTeX formula root and its LaTeX
 * source annotation. Returns null when the event did not land on a formula.
 *
 * KaTeX DOM shapes:
 *  - inline:  span.katex > (.katex-mathml > math > annotation) + .katex-html
 *  - display: span.katex-display > span.katex > (…annotation…)
 * The `.katex` span is the hover/copy root for both.
 */
function resolveMathTarget(target) {
  if (!(target instanceof Element)) {
    return null
  }

  const katexRoot = target.closest('.katex')

  if (!katexRoot) {
    return null
  }

  // Formulas inside code blocks keep their own copy affordances — opt out.
  if (katexRoot.closest('pre, code:not(.katex)')) {
    return null
  }

  const tex = katexRoot.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim()

  if (!tex) {
    return null
  }

  return { katexRoot, tex }
}

// ---------------------------------------------------------------------------
// Clipboard (mirrors the app's CopyButton ladder)
// ---------------------------------------------------------------------------

async function copyText(text) {
  if (window.hermesDesktop?.writeClipboard) {
    await window.hermesDesktop.writeClipboard(text)

    return
  }

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)

    return
  }

  throw new Error('Clipboard API is unavailable')
}

// ---------------------------------------------------------------------------
// Plugin
// ---------------------------------------------------------------------------

export default {
  id: PLUGIN_ID,
  name: 'Math Copy LaTeX',

  register(ctx) {
    let clickToCopy = ctx.storage.get(STORAGE_KEYS.clickToCopy, true)
    let includeDelimiters = ctx.storage.get(STORAGE_KEYS.includeDelimiters, true)

    const persist = () => {
      ctx.storage.set(STORAGE_KEYS.clickToCopy, clickToCopy)
      ctx.storage.set(STORAGE_KEYS.includeDelimiters, includeDelimiters)
    }

    // -- stylesheet -----------------------------------------------------------
    injectStyle()

    // -- hover: idempotent chip tint ------------------------------------------
    let hoveredRoot = null

    const clearHover = () => {
      hoveredRoot?.classList.remove(HOVER_CLASS)
      hoveredRoot = null
    }

    const onMouseOver = event => {
      // Fully inert while click-to-copy is off — no dead affordance.
      if (!clickToCopy) {
        clearHover()

        return
      }

      const root = resolveMathTarget(event.target)?.katexRoot

      // Idempotent: repeated mouseovers on the same formula are a no-op, so
      // even a leaked duplicate listener could never stack visual state.
      if (root === hoveredRoot) {
        return
      }

      clearHover()
      hoveredRoot = root
      hoveredRoot?.classList.add(HOVER_CLASS)
    }

    const onMouseOut = event => {
      // Leave the formula → drop the tint (mouseout fires on child hops;
      // resolveMathTarget returning null for the *related* target means we
      // truly left the formula, not just moved between its spans).
      if (hoveredRoot && event.relatedTarget instanceof Element) {
        if (!event.relatedTarget.closest('.katex')) {
          clearHover()
        }
      }
    }

    document.addEventListener('mouseover', onMouseOver, true)
    document.addEventListener('mouseout', onMouseOut, true)

    // -- click to copy ----------------------------------------------------------
    const onClick = async event => {
      if (!clickToCopy) {
        return
      }

      // Left click only; modifier combos keep app/browser gestures.
      if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return
      }

      // Selection wins — never steal the user's manual text selection.
      const selection = window.getSelection()

      if (selection && selection.type === 'Range' && !selection.isCollapsed) {
        return
      }

      const resolved = resolveMathTarget(event.target)

      if (!resolved) {
        return
      }

      event.preventDefault()
      event.stopPropagation()

      const payload = includeDelimiters ? `$${resolved.tex}$` : resolved.tex

      try {
        await copyText(payload)
        haptic('tap')
        // Silent by design: the clipboard is the feedback. No toast.
      } catch (error) {
        // Only failures surface — an invisible failure would be worse.
        host.notify({
          kind: 'error',
          message: 'Copy failed',
          detail: error instanceof Error ? error.message : String(error)
        })
      }
    }

    document.addEventListener('click', onClick, true)

    // THE fix for stacked listeners: every registration is owned by the
    // plugin context — hot reload / disable fully unwinds all of them.
    ctx.onDispose(() => {
      document.removeEventListener('mouseover', onMouseOver, true)
      document.removeEventListener('mouseout', onMouseOut, true)
      document.removeEventListener('click', onClick, true)
      clearHover()
      document.getElementById(STYLE_ID)?.remove()
    })

    // -- command palette toggles -------------------------------------------------
    ctx.register({
      id: 'toggle-click-to-copy',
      area: 'palette',
      data: {
        id: 'toggle-click-to-copy',
        label: 'Math Copy LaTeX: toggle click-to-copy',
        keywords: ['math', 'latex', 'copy', 'formula', 'katex', '公式', '复制'],
        detail: () => (clickToCopy ? 'on' : 'off'),
        detailVariant: 'state',
        keepOpen: true,
        run: () => {
          clickToCopy = !clickToCopy
          persist()

          if (!clickToCopy) {
            clearHover()
          }
        }
      }
    })

    ctx.register({
      id: 'toggle-delimiters',
      area: 'palette',
      data: {
        id: 'toggle-delimiters',
        label: 'Math Copy LaTeX: toggle $…$ delimiters',
        keywords: ['math', 'latex', 'copy', 'delimiters', '分隔符', '定界符'],
        detail: () => (includeDelimiters ? 'with $…$' : 'bare source'),
        detailVariant: 'state',
        keepOpen: true,
        run: () => {
          includeDelimiters = !includeDelimiters
          persist()
        }
      }
    })
  }
}
