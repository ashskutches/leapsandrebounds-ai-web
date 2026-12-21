/**
 * Styles for Image & Post Creator. Scoped by the `ic-` (page) and `cv-` (canvas)
 * prefixes. Colours are the app's own tokens from globals.css, so the page
 * follows the dashboard: warm dark surfaces, L&R orange for the one primary
 * action and for whatever is selected.
 */
export const CSS = `
.ic-wrap { padding: 22px 26px 40px; max-width: 1180px; }
.ic-spin { animation: ic-spin 1s linear infinite; }
@keyframes ic-spin { to { transform: rotate(360deg); } }
.ic-grow { flex: 1; }
.ic-state { display: flex; align-items: center; gap: 10px; padding: 22px; border-radius: 16px; font-size: 13px; color: var(--text-secondary); background: var(--bg-elevated); border: 1px solid rgba(255,255,255,0.07); }
.ic-state.is-bad { color: var(--accent-rose); }

/* header */
.ic-head { display: flex; align-items: flex-start; gap: 18px; flex-wrap: wrap; margin-bottom: 18px; }
.ic-title { display: flex; gap: 11px; flex: 1; min-width: 280px; }
.ic-title-icon { flex: none; width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; background: var(--lrb-orange-dim); border: 1px solid rgba(233,141,32,0.3); color: var(--accent-orange); }
.ic-title h1 { margin: 0; font-size: 19px; font-weight: 800; color: var(--text-primary); line-height: 30px; }
.ic-title p { margin: 2px 0 0; font-size: 11.5px; color: var(--text-muted); max-width: 560px; line-height: 1.5; }
.ic-head-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.ic-mode { display: inline-flex; padding: 3px; gap: 2px; border-radius: 10px; background: rgba(0,0,0,0.25); border: 1px solid rgba(255,255,255,0.06); }
.ic-mode button { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 8px; border: none; background: none; cursor: pointer; font: inherit; font-size: 12px; font-weight: 700; color: var(--text-muted); }
.ic-mode button.is-on { background: var(--lrb-orange-dim); color: var(--accent-amber); }

/* buttons */
.ic-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 13px; border-radius: 10px; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; background: var(--lrb-orange-dim); border: 1px solid rgba(233,141,32,0.4); color: var(--accent-amber); transition: background .15s, border-color .15s, opacity .15s; }
.ic-btn:hover:not(:disabled) { background: rgba(233,141,32,0.25); }
.ic-btn:disabled { opacity: .45; cursor: not-allowed; }
.ic-btn.is-quiet { background: rgba(255,255,255,0.03); border-color: rgba(255,255,255,0.1); color: var(--text-secondary); }
.ic-btn.is-quiet:hover:not(:disabled) { background: rgba(255,255,255,0.07); color: var(--text-primary); }
.ic-btn.is-next { background: var(--accent-orange); border-color: transparent; color: #1a1a1c; }
.ic-btn.is-next:hover:not(:disabled) { background: var(--accent-amber); }
.ic-mini { display: inline-flex; align-items: center; gap: 5px; padding: 0; background: none; border: none; cursor: pointer; font: inherit; font-size: 11.5px; font-weight: 600; color: var(--text-muted); }
.ic-mini:hover:not(:disabled) { color: var(--accent-amber); }
.ic-go { display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; padding: 12px 20px; border-radius: 11px; border: none; cursor: pointer; background: var(--accent-orange); color: #1a1a1c; font: inherit; font-size: 13.5px; font-weight: 800; transition: background .15s, opacity .15s; }
.ic-go:hover:not(:disabled) { background: var(--accent-amber); }
.ic-go:disabled { opacity: .45; cursor: not-allowed; }

/* drafts popover */
.ic-pop { position: relative; }
.ic-drafts { position: absolute; right: 0; top: calc(100% + 6px); z-index: 30; width: 320px; max-height: 360px; overflow: auto; padding: 6px; border-radius: 12px; background: #232325; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 16px 40px rgba(0,0,0,0.5); }
.ic-drafts p { margin: 0; padding: 14px; font-size: 12px; color: var(--text-muted); }
.ic-draft { display: flex; align-items: center; gap: 4px; }
.ic-draft > button:first-child { flex: 1; display: flex; align-items: center; gap: 10px; padding: 7px; border-radius: 9px; background: none; border: none; cursor: pointer; text-align: left; font: inherit; color: var(--text-primary); min-width: 0; }
.ic-draft > button:first-child:hover { background: rgba(255,255,255,0.05); }
.ic-draft img, .ic-draft > button:first-child > span:first-child { flex: none; width: 38px; height: 38px; border-radius: 7px; object-fit: cover; background: rgba(255,255,255,0.06); }
.ic-draft strong { display: block; font-size: 12.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 200px; }
.ic-draft small { font-size: 10.5px; color: var(--text-muted); }
.ic-draft > button:last-child { flex: none; width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; background: none; border: none; cursor: pointer; color: var(--text-muted); }
.ic-draft > button:last-child:hover { color: var(--accent-rose); background: rgba(244,63,94,0.08); }

/* stepper */
.ic-steps { display: flex; gap: 0; margin-bottom: 14px; padding: 10px 14px; border-radius: 14px; background: var(--bg-elevated); border: 1px solid rgba(255,255,255,0.07); overflow-x: auto; }
.ic-step { position: relative; flex: 1; min-width: 86px; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 4px 6px; background: none; border: none; cursor: pointer; font: inherit; color: var(--text-muted); }
.ic-step::before { content: ""; position: absolute; top: 16px; left: calc(-50% + 18px); right: calc(50% + 18px); height: 2px; border-radius: 2px; background: rgba(255,255,255,0.08); }
.ic-step:first-child::before { display: none; }
.ic-step.is-done::before, .ic-step.is-current::before { background: var(--accent-orange); }
.ic-step-n { position: relative; width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 800; background: #2a2a2c; border: 1.5px solid rgba(255,255,255,0.12); color: var(--text-muted); transition: all .15s; }
.ic-step-label { font-size: 11.5px; font-weight: 700; display: flex; flex-direction: column; align-items: center; line-height: 1.25; }
.ic-step-label em { font-style: normal; font-size: 9.5px; font-weight: 600; color: var(--text-muted); opacity: .8; }
.ic-step:hover .ic-step-n { border-color: rgba(255,255,255,0.35); }
.ic-step.is-done .ic-step-n { background: var(--lrb-orange-dim); border-color: var(--accent-orange); color: var(--accent-orange); }
.ic-step.is-done { color: var(--text-secondary); }
.ic-step.is-current .ic-step-n { background: var(--accent-orange); border-color: var(--accent-orange); color: #1a1a1c; box-shadow: 0 0 0 4px var(--lrb-orange-dim); }
.ic-step.is-current { color: var(--text-primary); }
.ic-step[data-locked="true"] { cursor: not-allowed; opacity: .55; }

/* panel */
.ic { background: var(--bg-elevated); border: 1px solid rgba(255,255,255,0.07); border-radius: 16px; scroll-margin-top: 12px; }
.ic-panel-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 18px 22px 0; }
.ic-panel-head h2 { margin: 0; font-size: 16px; font-weight: 800; color: var(--text-primary); }
.ic-panel-head span { font-size: 11.5px; color: var(--text-muted); }
.ic-alert { display: flex; align-items: center; gap: 9px; margin: 14px 22px 0; padding: 9px 12px; border-radius: 10px; font-size: 12px; color: var(--accent-rose); background: rgba(244,63,94,0.07); border: 1px solid rgba(244,63,94,0.22); }
.ic-alert span { flex: 1; }
.ic-alert button { display: flex; background: none; border: none; cursor: pointer; color: inherit; }
.ic-body { display: flex; flex-direction: column; gap: 22px; padding: 18px 22px 22px; }
.ic-field { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
.ic-field-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.ic-field-head span { font-size: 13px; font-weight: 700; color: var(--text-primary); }
.ic-field-head small, .ic-inline small, .ic-cost { font-size: 11.5px; color: var(--text-muted); line-height: 1.5; }
.ic-note { margin: 0; font-size: 12px; color: var(--text-muted); line-height: 1.55; }
.ic-inline { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ic-inline .ic-input { flex: 1; min-width: 240px; }
.ic-stack { display: grid; gap: 8px; }
.ic-stack .ic-btn { justify-content: center; }

/* quick create */
.ic-quick { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; padding: 14px 16px; border-radius: 13px; background: var(--lrb-orange-dim); border: 1px solid rgba(233,141,32,0.3); }
.ic-quick > div { flex: 1; min-width: 240px; }
.ic-quick strong { font-size: 13px; font-weight: 800; color: var(--text-primary); }
.ic-quick p { margin: 3px 0 0; font-size: 12px; line-height: 1.5; color: var(--text-secondary); }
.ic-quick .ic-go { width: auto; padding: 12px 26px; }
.ic-more > summary { cursor: pointer; font-size: 12.5px; font-weight: 700; color: var(--text-secondary); padding: 4px 0; }
.ic-more > summary:hover { color: var(--accent-amber); }
.ic-body.is-inner { padding: 16px 0 0; }

/* inputs */
.ic-input { width: 100%; padding: 9px 12px; background: rgba(0,0,0,0.22); border: 1px solid rgba(255,255,255,0.09); border-radius: 10px; color: var(--text-primary); font: inherit; font-size: 13px; outline: none; transition: border-color .15s; box-shadow: none !important; }
.ic-input:focus { border-color: var(--accent-orange) !important; }
textarea.ic-input { resize: vertical; line-height: 1.6; }
select.ic-input { appearance: auto; }
.ic-prompt { font-size: 13.5px; }
.ic-label { display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; font-weight: 600; color: var(--text-muted); }
.ic-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; }
.ic-grid2.is-tight { grid-template-columns: 1fr 1fr; }

/* tiles */
.ic-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 8px; }
.ic-tiles.is-small { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
.ic-tile { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; padding: 11px 13px; border-radius: 12px; cursor: pointer; text-align: left; font: inherit; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.08); color: var(--text-secondary); transition: border-color .15s, background .15s; }
.ic-tile:hover { border-color: rgba(255,255,255,0.25); }
.ic-tile.is-on { border-color: var(--accent-orange); background: var(--lrb-orange-dim); }
.ic-tile strong { font-size: 12.5px; font-weight: 700; color: var(--text-primary); }
.ic-tile small { font-size: 11px; color: var(--text-muted); line-height: 1.4; }
.ic-tile.is-font span { font-size: 22px; line-height: 1.2; color: var(--text-primary); }
.ic-shape { display: grid; place-items: center; width: 30px; height: 30px; margin-bottom: 4px; }
.ic-shape i { display: block; border: 1.5px solid var(--text-secondary); border-radius: 4px; }
.ic-tile.is-on .ic-shape i { border-color: var(--accent-orange); }
.ic-sketch { position: relative; display: block; width: 100%; aspect-ratio: 16 / 10; margin-bottom: 6px; border-radius: 7px; background: rgba(255,255,255,0.05); overflow: hidden; }
.ic-sketch-subject { position: absolute; left: 34%; top: 30%; width: 32%; height: 48%; border-radius: 50% 50% 8px 8px; background: rgba(255,255,255,0.13); }
.ic-sketch-text { position: absolute; height: 16%; border-radius: 3px; background: var(--accent-orange); opacity: .85; }

/* cards, chips, avatars */
.ic-cards { display: flex; gap: 10px; flex-wrap: wrap; }
.ic-card { width: 158px; padding: 0; background: none; border: none; cursor: pointer; text-align: left; display: flex; flex-direction: column; gap: 2px; font: inherit; }
.ic-card > span { display: block; aspect-ratio: 4 / 3; border-radius: 10px; overflow: hidden; background: #fff; margin-bottom: 5px; outline: 2px solid transparent; outline-offset: 2px; transition: outline-color .15s; }
.ic-card img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ic-card:hover > span { outline-color: rgba(255,255,255,0.25); }
.ic-card.is-on > span { outline-color: var(--accent-orange); }
.ic-card strong { font-size: 12.5px; font-weight: 700; color: var(--text-primary); line-height: 1.3; }
.ic-card small { font-size: 11px; color: var(--text-muted); }
.ic-chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.ic-chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; text-transform: none; background: none; border: 1px solid rgba(255,255,255,0.1); color: var(--text-secondary); transition: border-color .15s, background .15s, color .15s; }
.ic-chip:hover { border-color: rgba(255,255,255,0.3); color: var(--text-primary); }
.ic-chip.is-on { background: var(--lrb-orange-dim); border-color: var(--accent-orange); color: var(--text-primary); }
.ic-chip.is-dot { padding-left: 5px; text-transform: capitalize; }
.ic-chip.is-dot i { width: 16px; height: 16px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.25); }
.ic-chip.is-theme { padding-left: 5px; }
.ic-chip.is-theme b { display: flex; width: 34px; height: 18px; border-radius: 999px; overflow: hidden; }
.ic-chip.is-theme b i { flex: 1; }
.ic-chip.is-theme b.is-none { background: repeating-linear-gradient(135deg, rgba(255,255,255,0.12) 0 4px, transparent 4px 8px); }
.ic-thumbs { display: flex; gap: 6px; flex-wrap: wrap; }
.ic-thumbs img { width: 46px; height: 46px; object-fit: cover; border-radius: 7px; background: #fff; display: block; }
.ic-thumbs.is-pick { margin-top: 10px; }
.ic-thumbs.is-pick button { padding: 0; border: none; background: none; cursor: pointer; border-radius: 9px; outline: 2px solid transparent; outline-offset: 2px; }
.ic-thumbs.is-pick button.is-on { outline-color: var(--accent-orange); }
.ic-thumbs.is-pick img { width: 62px; height: 62px; }
.ic-avatars { display: flex; gap: 12px; flex-wrap: wrap; }
.ic-avatar { width: 62px; padding: 0; background: none; border: none; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; font: inherit; color: var(--text-muted); }
.ic-avatar img, .ic-avatar > span { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; object-position: top; display: grid; place-items: center; background: rgba(255,255,255,0.05); outline: 2px solid transparent; outline-offset: 2px; transition: outline-color .15s; }
.ic-avatar small { font-size: 11px; font-weight: 600; max-width: 62px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ic-avatar.is-on { color: var(--text-primary); }
.ic-avatar.is-on img, .ic-avatar.is-on > span { outline-color: var(--accent-orange); }
.ic-qs { display: grid; gap: 10px; }
.ic-q { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 10px; align-items: start; }
.ic-q > span { font-size: 12px; color: var(--text-muted); line-height: 28px; }
.ic-swatches, .cv-swatches { display: flex; gap: 7px; flex-wrap: wrap; align-items: center; }
.ic-swatches button, .cv-swatches button { width: 26px; height: 26px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.25); cursor: pointer; padding: 0; outline: 2px solid transparent; outline-offset: 2px; }
.ic-swatches button.is-on, .cv-swatches button.is-on { outline-color: var(--accent-orange); }

/* lock */
.ic-lock { display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.07); color: var(--text-muted); }
.ic-lock.is-set { border-color: rgba(34,197,94,0.25); background: rgba(34,197,94,0.05); color: var(--accent-emerald); }
.ic-lock > svg { flex: none; margin-top: 2px; }
.ic-lock strong { display: block; font-size: 12.5px; font-weight: 700; }
.ic-lock p { margin: 3px 0 6px; font-size: 11.5px; color: var(--text-secondary); line-height: 1.5; }
.ic-lock pre { margin: 8px 0 0; padding: 10px; max-height: 260px; overflow: auto; white-space: pre-wrap; font-size: 11px; line-height: 1.5; background: rgba(0,0,0,0.3); border-radius: 8px; color: var(--text-secondary); }

/* generate + finish */
.ic-gen { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 22px; align-items: start; }
.ic-gen-main { min-width: 0; display: flex; flex-direction: column; align-items: center; }
.ic-gen-main > * { max-width: 100%; }
.ic-gen-side { display: flex; flex-direction: column; gap: 12px; }
.ic-placeholder, .ic-result, .cv-stage { width: 100%; max-height: 62vh; }
.ic-placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; border-radius: 14px; border: 1px dashed rgba(255,255,255,0.14); color: var(--text-muted); text-align: center; padding: 20px; }
.ic-placeholder strong { font-size: 13px; color: var(--text-secondary); }
.ic-placeholder small { font-size: 11.5px; }
.ic-result { position: relative; border-radius: 14px; overflow: hidden; background: #111; }
.ic-result img { width: 100%; height: 100%; object-fit: contain; display: block; }
.ic-score { position: absolute; left: 10px; bottom: 10px; padding: 4px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; background: rgba(20,20,22,0.82); color: var(--accent-amber); }
.ic-score.is-pass { color: var(--accent-emerald); }
.ic-copy { display: grid; gap: 10px; padding: 14px; border-radius: 12px; background: rgba(0,0,0,0.18); border: 1px solid rgba(255,255,255,0.06); }
.ic-copy-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.ic-copy strong { font-size: 12.5px; font-weight: 700; color: var(--text-primary); }
.ic-copy.is-read p { margin: 0; font-size: 12.5px; line-height: 1.6; color: var(--text-secondary); }
.ic-copy .ic-tags { color: var(--accent-blue) !important; font-size: 12px !important; }
.ic-copy .ic-keys { font-size: 11.5px !important; color: var(--text-muted) !important; }
.ic-keys span { display: block; font-weight: 700; color: var(--text-secondary); margin-bottom: 2px; }

/* nav */
.ic-nav { display: flex; align-items: center; gap: 12px; padding: 14px 22px; border-top: 1px solid rgba(255,255,255,0.055); }
.ic-saved { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-size: 11.5px; color: var(--text-muted); }

/* modal */
.ic-modal { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 24px; background: rgba(8,8,9,0.72); backdrop-filter: blur(4px); }
.ic-modal-box { width: min(1000px, 100%); max-height: calc(100vh - 48px); display: flex; flex-direction: column; border-radius: 18px; background: #222224; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 30px 80px rgba(0,0,0,0.6); }
.ic-modal-box > header, .ic-modal-box > footer { display: flex; align-items: center; gap: 10px; padding: 14px 18px; flex-wrap: wrap; }
.ic-modal-box > header { justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,0.06); }
.ic-modal-box > footer { border-top: 1px solid rgba(255,255,255,0.06); }
.ic-modal-box h3 { margin: 0; font-size: 15px; font-weight: 800; color: var(--text-primary); }
.ic-modal-box > header button { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; background: none; border: none; cursor: pointer; color: var(--text-muted); }
.ic-modal-box > header button:hover { background: rgba(255,255,255,0.06); color: var(--text-primary); }
.ic-modal-body { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 20px; padding: 18px; overflow: auto; }
.ic-modal-img { display: grid; place-items: center; }
.ic-modal-img .cv-stage { max-height: 60vh; }
.ic-modal-side { display: flex; flex-direction: column; gap: 14px; }
.ic-checks { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
.ic-checks li { position: relative; padding-left: 20px; font-size: 12.5px; line-height: 1.5; color: var(--text-secondary); }
.ic-checks li::before { content: ""; position: absolute; left: 3px; top: 6px; width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,0.2); }
.ic-checks li.is-ok::before { background: var(--accent-emerald); }
.ic-checks li.is-warn::before { background: var(--accent-amber); }

.ic-toast { position: fixed; left: 50%; bottom: 26px; transform: translateX(-50%); z-index: 250; display: inline-flex; align-items: center; gap: 7px; padding: 9px 16px; border-radius: 999px; font-size: 12.5px; font-weight: 700; background: #2a2a2c; border: 1px solid rgba(34,197,94,0.35); color: var(--accent-emerald); box-shadow: 0 10px 30px rgba(0,0,0,0.5); }

/* ── canvas ───────────────────────────────────────────────────────────────── */
.cv { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 18px; align-items: start; }
.cv-main { min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 10px; }
.cv-bar { width: 100%; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.cv-grow { flex: 1; }
.cv-tool { display: inline-flex; align-items: center; gap: 6px; padding: 7px 11px; border-radius: 9px; font: inherit; font-size: 12px; font-weight: 700; cursor: pointer; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.1); color: var(--text-secondary); }
.cv-tool:hover:not(:disabled) { background: rgba(255,255,255,0.08); color: var(--text-primary); }
.cv-tool:disabled { opacity: .35; cursor: not-allowed; }
.cv-pop { position: relative; }
.cv-menu { position: absolute; left: 0; top: calc(100% + 6px); z-index: 20; min-width: 190px; max-height: 260px; overflow: auto; padding: 5px; border-radius: 11px; background: #232325; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 14px 34px rgba(0,0,0,0.5); }
.cv-menu button { width: 100%; display: flex; align-items: center; gap: 9px; padding: 6px 8px; border-radius: 8px; background: none; border: none; cursor: pointer; font: inherit; font-size: 12px; font-weight: 600; color: var(--text-primary); text-align: left; }
.cv-menu button:hover { background: rgba(255,255,255,0.06); }
.cv-menu img { width: 28px; height: 28px; border-radius: 50%; object-fit: cover; object-position: top; }
.cv-stage { position: relative; border-radius: 12px; overflow: hidden; background: #111; user-select: none; container-type: size; }
.cv-stage.is-editing { box-shadow: 0 0 0 1px rgba(255,255,255,0.1); touch-action: none; }
.cv-bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
.cv-layer { position: absolute; cursor: grab; outline: 1.5px dashed transparent; outline-offset: 3px; border-radius: 3px; }
.cv-layer.is-static { cursor: default; pointer-events: none; }
.cv-layer:not(.is-static):hover { outline-color: rgba(255,255,255,0.55); }
.cv-layer.is-selected { outline: 1.5px solid var(--accent-orange); cursor: grabbing; }
.cv-layer:focus-visible { outline: 2px solid var(--accent-orange); }
.cv-text { white-space: pre-wrap; overflow-wrap: break-word; }
.cv-img { display: block; width: 100%; height: auto; pointer-events: none; }
.cv-img.is-round { aspect-ratio: 1; border-radius: 50%; object-fit: cover; object-position: top; box-shadow: 0 0 0 3px #fff; }
.cv-handle { position: absolute; right: -8px; top: 50%; width: 13px; height: 13px; margin-top: -6px; border-radius: 50%; background: var(--accent-orange); border: 2px solid #fff; cursor: ew-resize; }
.cv-tip { margin: 0; font-size: 11.5px; color: var(--text-muted); text-align: center; }
.cv-side { display: flex; flex-direction: column; gap: 13px; padding: 14px; border-radius: 12px; background: rgba(0,0,0,0.18); border: 1px solid rgba(255,255,255,0.06); }
.cv-empty strong { font-size: 12.5px; color: var(--text-primary); }
.cv-empty p { margin: 4px 0 8px; font-size: 11.5px; line-height: 1.5; color: var(--text-muted); }
.cv-empty ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
.cv-empty li button { width: 100%; padding: 7px 9px; border-radius: 8px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07); cursor: pointer; font: inherit; font-size: 12px; color: var(--text-secondary); text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cv-empty li button:hover { color: var(--text-primary); border-color: rgba(255,255,255,0.2); }
.cv-field { display: flex; flex-direction: column; gap: 6px; font-size: 11.5px; font-weight: 600; color: var(--text-muted); }
.cv-field textarea, .cv-field select { padding: 8px 10px; background: rgba(0,0,0,0.25); border: 1px solid rgba(255,255,255,0.09); border-radius: 9px; color: var(--text-primary); font: inherit; font-size: 13px; outline: none; box-shadow: none !important; }
.cv-field textarea { resize: vertical; line-height: 1.5; }
.cv-field select { appearance: auto; }
.cv-field textarea:focus, .cv-field select:focus { border-color: var(--accent-orange) !important; }
.cv-field input[type="range"] { accent-color: var(--accent-orange); width: 100%; }
.cv-swatches input[type="color"] { width: 26px; height: 26px; padding: 0; border: 1px solid rgba(255,255,255,0.25); border-radius: 50%; background: none; cursor: pointer; overflow: hidden; }
.cv-swatches .cv-none { background: repeating-linear-gradient(135deg, rgba(255,255,255,0.2) 0 3px, transparent 3px 6px); }
.cv-seg { display: flex; gap: 4px; flex-wrap: wrap; }
.cv-seg button { min-width: 32px; height: 30px; padding: 0 9px; display: grid; place-items: center; border-radius: 8px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.1); cursor: pointer; font: inherit; font-size: 12px; font-weight: 600; color: var(--text-secondary); }
.cv-seg button.is-on { background: var(--lrb-orange-dim); border-color: var(--accent-orange); color: var(--text-primary); }
.cv-actions { display: flex; gap: 6px; flex-wrap: wrap; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.06); }
.cv-actions button { display: inline-flex; align-items: center; gap: 5px; padding: 6px 9px; margin-top: 9px; border-radius: 8px; background: none; border: 1px solid rgba(255,255,255,0.1); cursor: pointer; font: inherit; font-size: 11.5px; font-weight: 600; color: var(--text-secondary); }
.cv-actions button:hover { color: var(--text-primary); border-color: rgba(255,255,255,0.25); }
.cv-actions button.is-danger:hover { color: var(--accent-rose); border-color: rgba(244,63,94,0.4); }

.ic-wrap button:focus-visible, .ic-wrap select:focus-visible, .ic-wrap input:focus-visible, .ic-wrap textarea:focus-visible { outline: 2px solid var(--accent-orange); outline-offset: 2px; }

@media (max-width: 900px) {
  .ic-wrap { padding: 16px 14px 32px; }
  .ic-gen, .cv, .ic-modal-body { grid-template-columns: 1fr; }
  .ic-q { grid-template-columns: 1fr; gap: 2px; }
  .ic-step-label { font-size: 10.5px; }
  .ic-step { min-width: 62px; }
  .ic-saved { display: none; }
  .ic-nav { justify-content: space-between; }
  .ic-card { width: calc(50% - 5px); }
}
`;
