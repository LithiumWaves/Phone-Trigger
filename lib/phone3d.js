/**
 * 3D phone: gives the handset thickness and a slight tilt.
 *
 * Every part (lid, hinge, lower half) has a "slab" behind it: a stack of plain layers in the
 * shell's colour (slabHtml; style.css "3D phone"). While the phone is shut or moving, the
 * layers are really stacked in 3D. Once it is open the chassis is flat (lists would not
 * touch-scroll inside a preserve-3d layer), so the layers slide sideways by the same amount
 * the tilt would show. At rest an open phone has no transform at all: text stays sharp and
 * the keys sit exactly where they look.
 */
import { getSettings } from './settings.js';
import { FLIP_MS } from './constants.js';

const LAYERS = 8;
const PERSPECTIVE = 1400;
/** Poses in degrees: [rotateX, rotateY]. */
const POSE_ENTER = [9, -42];
const POSE_SHUT = [7, -23];
const POSE_FLIP = [8, -22];
/** The edge an open phone still shows when it stands straight. */
const EDGE_OPEN = [9, -15];
/** How far the pointer turns it: shut, open, and open beside the chat. */
const SWAY_SHUT = 13;
const SWAY_OPEN = 12;
const SWAY_DOCK = 4;
/** Swipe a shut phone sideways: degrees per pixel. */
const DRAG_TURN = 0.22;
const DRAG_MAX = 38;
const RAD = Math.PI / 180;

export function phone3dOn() {
    try {
        return getSettings().phone3d !== false;
    } catch {
        return true;
    }
}

function calm() {
    try {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
        return false;
    }
}

/**
 * The thickness behind one part of the handset.
 * @param {'lid' | 'hinge' | 'low'} part
 */
export function slabHtml(part) {
    const layers = Array.from({ length: LAYERS }, (_, i) => `<i style="--f:${((i + 1) / LAYERS).toFixed(3)};--i:${i}"></i>`).join('');
    const sides = ['t', 'b', 'l', 'r'].map((s) => `<b class="pp-slab-${s}"></b>`).join('');
    return `<div class="pp-slab pp-slab-${part}" aria-hidden="true">${layers}${sides}</div>`;
}

/**
 * Copies of a thin outline (the truss crown, the strap knob) stacked behind it.
 * @param {string} svg @param {string} [cls] @param {number} [n]
 */
export function stackHtml(svg, cls = '', n = 4) {
    const copies = Array.from({ length: n }, (_, i) => `<span style="--f:${((i + 1) / n).toFixed(3)}">${svg}</span>`).join('');
    return `<div class="pp-slab pp-slab-stack ${cls}" aria-hidden="true">${copies}</div>`;
}

/** @type {HTMLElement | null} */
let phone = null;
/** @type {HTMLElement[]} */
let slabs = [];
/** @type {HTMLElement | null} */
let lower = null;
let raf = 0;
/** A flip is running until then (its walls show, see style.css). */
let movingUntil = 0;
let last = 0;
let bound = false;
const cur = [0, 0];
const vel = [0, 0];
/** 0 = edge from the tilt alone, 1 = plus the resting edge of an open phone. */
let edge = 0;
/** Pointer from the phone's middle, -1..1. */
const aim = [0, 0];
let over = false;
/** @type {{ id: number, x: number, y: number, turn: number, tip: number, backdrop: boolean } | null} */
let drag = null;

function flipState() {
    const c = phone?.querySelector('.pp-flip')?.classList;
    if (!c) {
        return 'shut';
    }
    if (c.contains('is-open')) {
        return 'open';
    }
    if (performance.now() < movingUntil) {
        return 'flip';
    }
    return c.contains('is-shut') ? 'shut' : 'flip';
}

const docked = () => Boolean(phone?.closest('.pp-overlay-side'));

/** @param {string} state */
function targetPose(state) {
    const still = calm();
    if (state === 'flip') {
        return still ? [0, 0] : POSE_FLIP;
    }
    if (state === 'shut') {
        if (still) {
            return POSE_SHUT;
        }
        const turn = drag ? drag.turn : 0;
        const tip = drag ? drag.tip : 0;
        const sway = docked() && !over ? SWAY_DOCK : SWAY_SHUT;
        return [POSE_SHUT[0] - aim[1] * sway * 0.6 + tip, POSE_SHUT[1] + aim[0] * sway + turn];
    }
    if (still) {
        return [0, 0];
    }
    if (drag?.backdrop) {
        return [drag.tip, drag.turn];
    }
    // Straight while you use it: reading, tapping, typing.
    if (over || (phone?.contains(document.activeElement) && document.activeElement?.matches('input, textarea, select, [contenteditable]'))) {
        return [0, 0];
    }
    const sway = docked() ? SWAY_DOCK : SWAY_OPEN;
    return [-aim[1] * sway * 0.6, aim[0] * sway];
}

function paint(state) {
    if (!phone) {
        return;
    }
    const open = state === 'open';
    const [rx, ry] = cur;
    phone.classList.toggle('pp-3d-flat', open);
    // Zoomed up in the dock, browsers draw a layer under perspective at its unzoomed size (jagged
    // text); the few degrees it leans there look the same without.
    phone.style.transform = open && !rx && !ry
        ? 'none'
        : `${open && docked() ? '' : `perspective(${PERSPECTIVE}px) `}rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    const ex = open ? -Math.tan((ry + EDGE_OPEN[1] * edge) * RAD) : 0;
    const ey = open ? Math.tan((rx + EDGE_OPEN[0] * edge) * RAD) : 0;
    for (const s of slabs) {
        s.style.setProperty('--ex', ex.toFixed(4));
        s.style.setProperty('--ey', ey.toFixed(4));
    }
    if (lower) {
        // Slider: the lower half lies one slab further back.
        lower.style.transform = open
            ? `translate(calc(var(--pp-depth-lid) * ${ex.toFixed(4)}), calc(var(--pp-depth-lid) * ${ey.toFixed(4)}))`
            : '';
    }
}

function tick(now) {
    raf = 0;
    if (!phone?.isConnected || !phone.classList.contains('pp-3d') || !phone.getClientRects().length) {
        return;
    }
    const dt = Math.min(0.04, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    const state = flipState();
    const goal = targetPose(state);
    const still = calm();
    let moving = false;
    for (const i of [0, 1]) {
        if (still) {
            cur[i] = goal[i];
            vel[i] = 0;
            continue;
        }
        // Spring, a little under critical damping: it settles with some weight.
        const k = state === 'flip' ? 60 : 110;
        for (let n = 0; n < 2; n++) {
            vel[i] += ((goal[i] - cur[i]) * k - vel[i] * 2 * 0.85 * Math.sqrt(k)) * (dt / 2);
            cur[i] += vel[i] * (dt / 2);
        }
        if (Math.abs(goal[i] - cur[i]) < 0.03 && Math.abs(vel[i]) < 0.2) {
            cur[i] = goal[i];
            vel[i] = 0;
        } else {
            moving = true;
        }
    }
    const edgeGoal = state === 'open' ? 1 : 0;
    if (state !== 'open') {
        edge = 0;
    } else if (edge !== edgeGoal) {
        edge = still || edgeGoal - edge < 0.01 ? edgeGoal : edge + (edgeGoal - edge) * Math.min(1, dt * 7);
        moving = moving || edge !== edgeGoal;
    }
    phone.classList.toggle('pp-3d-moving', performance.now() < movingUntil || Boolean(phone.hasAttribute('data-pp-dragging') && phone.querySelector('.pp-lid[style*="rotate"], .pp-chassis[style*="rotate"]')));
    paint(state);
    if (moving || state === 'flip' || performance.now() < movingUntil) {
        raf = requestAnimationFrame(tick);
    } else {
        last = 0;
    }
}

/** Something changed (flip state, focus, pointer): let the phone move to its new pose. */
export function wake3d() {
    if (!raf && phone) {
        raf = requestAnimationFrame(tick);
    }
}

/** The lid is about to swing (or the body to turn over). */
export function flip3d() {
    movingUntil = performance.now() + FLIP_MS + 120;
    wake3d();
}

/** @param {number} x @param {number} y */
function aimAt(x, y) {
    const wrap = phone?.closest('.pp-scale-wrap');
    if (!wrap) {
        return;
    }
    const r = wrap.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    // Whichever side has more room sets the reach (docked, the chat side is much wider).
    aim[0] = clamp((x - cx) / Math.max(1, cx, window.innerWidth - cx));
    aim[1] = clamp((y - cy) / Math.max(1, cy, window.innerHeight - cy));
    over = x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8;
    if (over) {
        // Up close the phone itself is the range.
        aim[0] = clamp((x - cx) / (r.width / 2));
        aim[1] = clamp((y - cy) / (r.height / 2));
    }
}

const live = () => Boolean(phone?.isConnected && phone.classList.contains('pp-3d') && phone.getClientRects().length);

function bindOnce() {
    if (bound) {
        return;
    }
    bound = true;
    window.addEventListener('pointermove', (e) => {
        if (!live()) {
            return;
        }
        if (drag && e.pointerId === drag.id) {
            const lim = (v, m) => Math.max(-m, Math.min(m, v));
            drag.turn = lim((e.clientX - drag.x) * DRAG_TURN, DRAG_MAX);
            // Up is the opening swipe on a shut phone: only sideways turns that one.
            drag.tip = drag.backdrop ? lim((drag.y - e.clientY) * DRAG_TURN * 0.6, DRAG_MAX / 2) : 0;
            wake3d();
        } else if (e.pointerType === 'mouse') {
            aimAt(e.clientX, e.clientY);
            wake3d();
        }
    }, { passive: true });
    window.addEventListener('pointerdown', (e) => {
        const t = /** @type {HTMLElement} */ (e.target);
        if (!live() || !t?.closest) {
            return;
        }
        const backdrop = t.id === 'pp-overlay' && e.pointerType !== 'mouse';
        if (backdrop || (flipState() === 'shut' && phone?.contains(t) && !t.closest('#pp-close-corner'))) {
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY, turn: 0, tip: 0, backdrop };
        }
    }, { passive: true, capture: true });
    const end = (e) => {
        if (drag && e.pointerId === drag.id) {
            drag = null;
            wake3d();
        }
    };
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    document.documentElement.addEventListener('pointerleave', () => {
        aim[0] = 0;
        aim[1] = 0;
        over = false;
        wake3d();
    });
    // Dragging the dark space around the phone turns it: keep the browser from panning instead.
    document.addEventListener('touchmove', (e) => {
        if (drag?.backdrop && e.cancelable && e.touches.length === 1) {
            e.preventDefault();
        }
    }, { passive: false });
    document.addEventListener('focusin', wake3d);
    document.addEventListener('focusout', wake3d);
}

/**
 * Attach to a freshly built handset (or re-read the setting for the current one).
 * @param {ParentNode | null | undefined} scope
 */
export function mount3d(scope) {
    phone = /** @type {HTMLElement | null} */ (scope?.querySelector('.pp-phone') || null);
    if (!phone) {
        return;
    }
    slabs = /** @type {HTMLElement[]} */ ([...phone.querySelectorAll('.pp-slab')]);
    lower = phone.getAttribute('data-body') === 'slider' ? phone.querySelector('.pp-lower') : null;
    const on = phone3dOn();
    phone.classList.toggle('pp-3d', on);
    // The wrapper must not share the phone's 3D space: its own plane would cut through the tilted
    // phone and take the taps meant for the half behind it.
    const wrap = /** @type {HTMLElement | null} */ (phone.closest('.pp-scale-wrap'));
    if (wrap) {
        wrap.style.transformStyle = on ? 'flat' : '';
    }
    if (!on) {
        phone.classList.remove('pp-3d-flat', 'pp-3d-moving');
        phone.style.transform = '';
        if (lower) {
            lower.style.transform = '';
        }
        return;
    }
    bindOnce();
    paint(flipState());
    wake3d();
}

/** The phone is being brought up: it swings in from the side. */
export function enter3d() {
    aim[0] = 0;
    aim[1] = 0;
    over = false;
    drag = null;
    movingUntil = 0;
    edge = 0;
    last = 0;
    vel[0] = 0;
    vel[1] = 0;
    const from = calm() ? [0, 0] : POSE_ENTER;
    cur[0] = from[0];
    cur[1] = from[1];
    if (phone?.classList.contains('pp-3d')) {
        paint(flipState());
        wake3d();
    }
}
