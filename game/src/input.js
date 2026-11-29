// Tumbleworks input — mouse/touch dragging, keyboard shortcuts, and the
// DOM toolbar / challenge / control-bar wiring. All game actions go through
// the controller object main.js hands in, so this file owns no game state.

export function attachInput(canvas, ctrl) {
  const pointers = new Map(); // pointerId -> {x, y}
  let dragging = false;

  function toGame(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = ctrl.world.bounds.w / rect.width;
    const scaleY = ctrl.world.bounds.h / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const p = toGame(e);
    pointers.set(e.pointerId, p);
    dragging = true;
    ctrl.pointerDown(p.x, p.y, e.button);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) {
      // Hover: show the placement ghost.
      const p = toGame(e);
      ctrl.pointerHover(p.x, p.y);
      return;
    }
    const p = toGame(e);
    pointers.set(e.pointerId, p);
    ctrl.pointerMove(p.x, p.y);
  });
  canvas.addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId);
    dragging = false;
    const p = toGame(e);
    ctrl.pointerUp(p.x, p.y);
  });
  canvas.addEventListener('pointercancel', (e) => {
    pointers.delete(e.pointerId);
    dragging = false;
    ctrl.pointerUp(0, 0);
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    const tools = ['grab', 'ball', 'box', 'plank', 'wheel', 'spring', 'bomb', 'erase'];
    if (k >= '1' && k <= '8') { ctrl.setTool(tools[Number(k) - 1]); e.preventDefault(); return; }
    if (k === 'r') { ctrl.rotateStep(); e.preventDefault(); return; }
    if (k === ' ') { ctrl.togglePause(); e.preventDefault(); return; }
    if (k === 's') { ctrl.toggleSlow(); e.preventDefault(); return; }
    if (k === 'g') { ctrl.flipGravity(); e.preventDefault(); return; }
    if (k === 'c') { ctrl.clearPlayer(); e.preventDefault(); return; }
    if (k === 'h') { ctrl.toggleHelp(); e.preventDefault(); return; }
    if (k === 'escape') { ctrl.closeHelp(); return; }
  });

  // Toolbar tools.
  document.querySelectorAll('#toolbar .tool[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => ctrl.setTool(btn.dataset.tool));
  });
  document.querySelectorAll('#toolbar .size-btn').forEach((btn) => {
    btn.addEventListener('click', () => ctrl.setSize(Number(btn.dataset.size)));
  });
  document.getElementById('btn-rotate').addEventListener('click', () => ctrl.rotateStep());
  document.getElementById('btn-help').addEventListener('click', () => ctrl.toggleHelp());
  document.getElementById('btn-close-help').addEventListener('click', () => ctrl.closeHelp());

  // Challenge buttons.
  document.querySelectorAll('#challenge .chal-btn').forEach((btn) => {
    btn.addEventListener('click', () => ctrl.setChallenge(btn.dataset.chal));
  });

  // Bottom control bar.
  document.getElementById('btn-pause').addEventListener('click', () => ctrl.togglePause());
  document.getElementById('btn-slow').addEventListener('click', () => ctrl.toggleSlow());
  document.getElementById('btn-grav').addEventListener('click', () => ctrl.flipGravity());
  document.getElementById('btn-clear').addEventListener('click', () => ctrl.clearPlayer());
  document.getElementById('grav-slider').addEventListener('input', (e) => ctrl.setGravityScale(Number(e.target.value) / 100));
  document.getElementById('wind-slider').addEventListener('input', (e) => ctrl.setWind(Number(e.target.value) * 3));
}
