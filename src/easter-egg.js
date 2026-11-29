/**
 * City-Specific Map Easter Egg Plug-In Stub.
 *
 * Replace this module with a lightweight, locally authentic interactive toy
 * for your city (e.g., heritage tram, metro weave, backwater ferry, camel cart,
 * local taxi dash, etc.) using procedural SVG/Canvas + optional Web Audio.
 *
 * Requirements:
 * - Zero heavy external assets; maintain 60fps.
 * - Support BOTH touch controls (mobile) and keyboard/mouse (desktop).
 * - Cleanly mount/unmount when toggled via the `#easter-egg-toggle` button.
 *
 * @param {object} mapApi
 * @param {HTMLElement} mapApi.layerEl        Dedicated DOM layer (`#easter-egg-layer`) inside `#map-world`
 * @param {HTMLElement} mapApi.toggleBtn      Header toggle button (`#easter-egg-toggle`)
 * @param {object}      mapApi.geo            Loaded `data/map_geo.json` (board dimensions, roads, vehicleRoutes)
 * @param {object}      mapApi.places         Loaded `data/map_places.json`
 * @param {Function}    mapApi.project        (lat, lon) => { x, y } in board coordinates
 * @param {Function}    mapApi.panTo          (x, y, zoom?) => void
 * @param {Function}    mapApi.showToast      (msg) => void
 */
export function initEasterEgg(mapApi) {
  const { layerEl, toggleBtn, geo, showToast } = mapApi;
  if (!layerEl || !toggleBtn) return { destroy() {} };

  let active = false;
  let rafId = 0;
  let x = (geo?.board?.width || 2400) / 2;
  let y = (geo?.board?.height || 2350) / 2;
  const keys = new Set();

  function renderToken() {
    layerEl.innerHTML = `
      <div
        id="easter-egg-token"
        style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);width:36px;height:36px;border-radius:50%;background:var(--accent);color:var(--accent-ink);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:16px;box-shadow:0 6px 18px rgba(0,0,0,.28);pointer-events:auto;cursor:pointer;"
        title="City Easter Egg Placeholder — Replace src/easter-egg.js"
      >★</div>
    `;
  }

  function step() {
    if (!active) return;
    const speed = 6;
    if (keys.has('ArrowUp') || keys.has('w')) y -= speed;
    if (keys.has('ArrowDown') || keys.has('s')) y += speed;
    if (keys.has('ArrowLeft') || keys.has('a')) x -= speed;
    if (keys.has('ArrowRight') || keys.has('d')) x += speed;
    const token = layerEl.querySelector('#easter-egg-token');
    if (token) {
      token.style.left = `${x}px`;
      token.style.top = `${y}px`;
    }
    rafId = requestAnimationFrame(step);
  }

  const onKeyDown = (e) => {
    if (!active) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(e.key)) {
      keys.add(e.key);
    }
  };
  const onKeyUp = (e) => keys.delete(e.key);

  function start() {
    active = true;
    toggleBtn.setAttribute('aria-pressed', 'true');
    renderToken();
    showToast('Easter egg active — use Arrow/WASD keys (replace src/easter-egg.js with your city toy)');
    rafId = requestAnimationFrame(step);
  }

  function stop() {
    active = false;
    cancelAnimationFrame(rafId);
    keys.clear();
    layerEl.innerHTML = '';
    toggleBtn.setAttribute('aria-pressed', 'false');
  }

  toggleBtn.addEventListener('click', () => {
    if (active) stop();
    else start();
  });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  return {
    destroy() {
      stop();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
