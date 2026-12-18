"use strict";

/* ==========================================================
   Silver Cow by Rickkh: page behaviour
   Sections: helpers, state, hero crystals, marquee, word fill,
   travelling tube, scroll effects, nav, menu, video, buttons, init
   ========================================================== */

document.documentElement.classList.add("js");

/* ---------- Helpers ---------- */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const easeOutBack = (t) => {
    const c1 = 1.25, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const desktop = matchMedia("(min-width: 900px)");
const finePointer = matchMedia("(pointer: fine)");

/* ---------- State ---------- */
const view = { w: innerWidth, h: innerHeight };
const pointer = { x: 0, y: 0 };          // -0.5 to 0.5 from the screen centre
const intro = { start: 0, duration: 1700 };

const el = {
    nav: $("#nav"),
    menu: $("#menu"),
    burger: $("#burger"),
    tube: $("#tube"),
    crystalBox: $("#crystals"),
    marquee: $("#marqueeTrack"),
    parallax: $$("[data-parallax]"),
    draws: $$("[data-draw], [data-in]"),
    stageWrap: $("#stageWrap"),
    stage: $("#stage"),
    chapters: $$(".chapter"),
    reveals: $$("[data-reveal]"),
    clip: $("#clip"),
    sections: $$("main section[id], footer[id]"),
    links: $$("[data-link]"),
    themed: $$("[data-theme]:not(#nav)"),
};

/* ---------- Hero crystals ---------- */
function seeded(seed) {
    return () => {
        seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createCrystals() {
    const rand = seeded(11);
    const shapes = ["a", "b", "c"];

    for (let i = 0; i < 7; i++) {
        const depth = rand();                      // 0 far away, 1 close
        const node = document.createElement("i");
        node.className = `salt salt-${shapes[i % 3]}`;
        if (depth > 0.8) node.classList.add("salt-near");

        node.style.setProperty("--x", `${(rand() * 94).toFixed(1)}%`);
        node.style.setProperty("--y", `${(rand() * 76).toFixed(1)}%`);
        node.style.setProperty("--sz", `${Math.round(20 + depth * 46)}px`);
        node.style.setProperty("--rot", `${Math.round(rand() * 360)}deg`);
        node.style.setProperty("--delay", `${(0.9 + rand() * 0.9).toFixed(2)}s`);
        node.dataset.depth = depth.toFixed(2);
        el.crystalBox.appendChild(node);
    }
}

function updateCrystals(y) {
    if (y > view.h * 1.2) return;
    $$(".salt", el.crystalBox).forEach((node) => {
        const d = Number(node.dataset.depth);
        const tx = pointer.x * d * 46;
        const ty = -y * d * 0.22 + pointer.y * d * 30;
        node.style.setProperty("--tx", `${tx.toFixed(1)}px`);
        node.style.setProperty("--ty", `${ty.toFixed(1)}px`);
    });
}

/* ---------- Marquee ---------- */
function buildMarquee() {
    const items = [
        "Himalayan salt toothpaste",
        "គោប្រាក់",
        "Pink salt and natural traditional medicines",
        "Silver Cow by Rickkh",
    ];
    const group = items
        .map((text) => `<span${/[ក-៿]/.test(text) ? ' lang="km"' : ""}>${text}</span><i class="gem"></i>`)
        .join("");
    const half = `<div>${group.repeat(3)}</div>`;
    el.marquee.innerHTML = half + half;      // two equal halves, so the loop is seamless
}

/* ---------- About: rules draw in, details drift ---------- */
function initDraw() {
    const observer = new IntersectionObserver(
        (entries) => entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
        }),
        { threshold: 0.4 }
    );
    el.draws.forEach((node) => observer.observe(node));
}

// Small vertical drift, so images sit at slightly different depths while scrolling
function updateParallax() {
    if (reduceMotion.matches) return;
    el.parallax.forEach((node) => {
        const rect = node.getBoundingClientRect();
        const offset = rect.top + rect.height / 2 - view.h / 2;
        node.style.translate = `0 ${(offset * Number(node.dataset.parallax)).toFixed(1)}px`;
    });
}

/* ---------- Travelling tube ---------- */
const tube = {
    anchors: [],
    cur: null,
};

function readAnchors() {
    tube.anchors = $$("[data-tube]")
        .map((node) => {
            const [x, y, s, r, o] = node.dataset.tube.split(",").map(Number);
            const rect = node.getBoundingClientRect();
            const top = rect.top + scrollY;
            const start = top - (view.h - Math.min(rect.height, view.h)) / 2;
            const end = node.hasAttribute("data-hold") ? Math.max(start, top + rect.height - view.h) : start;
            return { x, y, s, r, o, spin: Number(node.dataset.spin || 0), start, end };
        })
        .sort((a, b) => a.start - b.start);
}

function anchorState(a, y) {
    const p = a.end > a.start ? clamp((y - a.start) / (a.end - a.start)) : 0;
    return { x: a.x, y: a.y, s: a.s, r: a.r + a.spin * p, o: a.o };
}

function desktopTarget(y) {
    const list = tube.anchors;
    if (!list.length) return { x: 0, y: 0, s: 1, r: 0, o: 1 };
    if (y <= list[0].end) return anchorState(list[0], y);

    for (let i = 1; i < list.length; i++) {
        const prev = list[i - 1];
        const next = list[i];
        if (y < next.start) {
            const t = smooth(clamp((y - prev.end) / Math.max(1, next.start - prev.end)));
            const a = anchorState(prev, prev.end);
            const b = anchorState(next, next.start);
            return {
                x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), s: lerp(a.s, b.s, t),
                r: lerp(a.r, b.r, t), o: lerp(a.o, b.o, t),
            };
        }
        if (y <= next.end) return anchorState(next, y);
    }
    return anchorState(list[list.length - 1], y);
}

// On small screens the tube only lives in the hero; other sections show their own copy
function mobileTarget(y) {
    const t = clamp(y / (view.h * 0.7));
    return { x: lerp(-22, -12, t), y: lerp(-9, -16, t), s: lerp(1, 0.85, t), r: lerp(0, 6, t), o: 1 - t };
}

function drawTube(now, dt, y) {
    const target = desktop.matches ? desktopTarget(y) : mobileTarget(y);
    if (!tube.cur) tube.cur = { ...target };

    const k = reduceMotion.matches ? 1 : 1 - Math.exp(-dt * 8);
    for (const key of Object.keys(target)) tube.cur[key] = lerp(tube.cur[key], target[key], k);

    // One entrance: the tube drops into the hero between the two words
    const ip = reduceMotion.matches ? 1 : clamp((now - intro.start) / intro.duration);
    const drop = (1 - easeOutBack(ip)) * -view.h * 0.85;
    const fadeIn = clamp(ip * 5);

    // A little pointer drift while the hero is on screen
    const heroness = desktop.matches && finePointer.matches ? 1 - clamp(y / view.h) : 0;
    const px = pointer.x * 16 * heroness;
    const rx = pointer.x * 3 * heroness;

    const c = tube.cur;
    const tx = (c.x / 100) * view.w + px;
    const ty = (c.y / 100) * view.h + drop;
    el.tube.style.opacity = (c.o * fadeIn).toFixed(3);
    el.tube.style.transform =
        `translate(-50%, -50%) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${(c.r + rx).toFixed(2)}deg) scale(${c.s.toFixed(3)})`;
}

/* ---------- Scroll effects ---------- */
let lastY = -1;
let lastNavY = 0;

function updateReveals() {
    el.reveals.forEach((node) => {
        const rect = node.getBoundingClientRect();
        const r = reduceMotion.matches ? 1 : clamp((view.h * 0.95 - rect.top) / (view.h * 0.6));
        node.style.setProperty("--r", smooth(r).toFixed(3));
    });
}

function updateStage() {
    const rect = el.stageWrap.getBoundingClientRect();
    const total = Math.max(1, rect.height - view.h);
    const p = clamp(-rect.top / total);
    const active = Math.min(el.chapters.length - 1, Math.floor(p * el.chapters.length));
    el.chapters.forEach((chapter, i) => chapter.classList.toggle("on", i === active));
    el.stage.style.setProperty("--sp", p.toFixed(3));
}

function updateNav(y) {
    const dy = y - lastNavY;
    const menuOpen = document.body.classList.contains("menu-open");

    el.nav.classList.toggle("solid", y > 40);
    if (!menuOpen) {
        if (y > 160 && dy > 6) el.nav.classList.add("hide");
        else if (dy < -6 || y <= 160) el.nav.classList.remove("hide");
    }
    if (Math.abs(dy) > 6) lastNavY = y;

    // Nav colours follow the section under it
    const under = el.themed.find((node) => {
        const r = node.getBoundingClientRect();
        return r.top <= 40 && r.bottom > 40;
    });
    if (under) el.nav.dataset.theme = under.dataset.theme;

    // Current page link
    let current = "home";
    el.sections.forEach((section) => {
        if (section.getBoundingClientRect().top < view.h * 0.4) current = section.dataset.nav || section.id;
    });
    el.links.forEach((link) => {
        if (link.dataset.link === current) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
    });
}

function onScroll(y) {
    updateCrystals(y);
    updateParallax();
    updateStage();
    updateReveals();
    updateNav(y);
}

/* ---------- Mobile menu ---------- */
function setMenu(open) {
    document.body.classList.toggle("menu-open", open);
    el.burger.setAttribute("aria-expanded", String(open));
    if (open) el.nav.classList.remove("hide");
}

function initMenu() {
    el.burger.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
    $$("a", el.menu).forEach((link) => link.addEventListener("click", () => setMenu(false)));
    addEventListener("keydown", (event) => {
        if (event.key === "Escape" && document.body.classList.contains("menu-open")) {
            setMenu(false);
            el.burger.focus();
        }
    });
    desktop.addEventListener("change", () => setMenu(false));
}

/* ---------- Video: plays silently while visible ---------- */
function initVideo() {
    if (reduceMotion.matches) {
        el.clip.controls = true;               // no autoplay, let the person press play
        return;
    }
    new IntersectionObserver(
        ([entry]) => {
            if (entry.isIntersecting) el.clip.play().catch(() => {});
            else el.clip.pause();
        },
        { threshold: 0.35 }
    ).observe(el.clip);
}

/* ---------- Buttons lean slightly toward the pointer ---------- */
function initMagnetic() {
    if (!finePointer.matches || reduceMotion.matches) return;
    $$(".btn").forEach((btn) => {
        btn.addEventListener("pointermove", (event) => {
            const rect = btn.getBoundingClientRect();
            const dx = (event.clientX - rect.left - rect.width / 2) / rect.width;
            const dy = (event.clientY - rect.top - rect.height / 2) / rect.height;
            btn.style.transform = `translate(${(dx * 8).toFixed(1)}px, ${(dy * 6).toFixed(1)}px)`;
        });
        btn.addEventListener("pointerleave", () => (btn.style.transform = ""));
    });
}

/* ---------- Frame loop ---------- */
function start() {
    let last = performance.now();

    function frame(now) {
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
        last = now;
        const y = scrollY;

        drawTube(now, dt, y);
        if (y !== lastY || y === 0) {
            onScroll(y);
            lastY = y;
        } else if (y < view.h * 1.2) {
            updateCrystals(y);               // keep the hero drifting with the pointer
        }
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
}

function handleResize() {
    view.w = innerWidth;
    view.h = innerHeight;
    readAnchors();
    lastY = -1;
}

/* ---------- Init ---------- */
function init() {
    try {
        createCrystals();
        buildMarquee();
        initDraw();
        initMenu();
        initVideo();
        initMagnetic();

        addEventListener("pointermove", (event) => {
            pointer.x = event.clientX / view.w - 0.5;
            pointer.y = event.clientY / view.h - 0.5;
        }, { passive: true });

        addEventListener("resize", handleResize);
        addEventListener("load", handleResize);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(handleResize);
        new ResizeObserver(() => {
            if (Math.abs(document.body.scrollHeight - (init.height || 0)) > 2) {
                init.height = document.body.scrollHeight;
                readAnchors();
            }
        }).observe(document.body);

        readAnchors();
        start();
    } finally {
        // Start the hero entrance even if something above failed
        intro.start = performance.now() + 250;
        setTimeout(() => document.documentElement.classList.add("is-ready"), 250);
    }
}

init();
