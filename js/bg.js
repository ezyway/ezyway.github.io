(function () {
  "use strict";

  // Lightweight, Antigravity-inspired ambient background:
  //  - CSS-driven soft gradient field (slow drift + gentle pointer parallax)
  //  - 2D canvas dot-swirl clusters in the corners that react to the pointer
  //  - A soft spotlight that follows the cursor
  // Only animates while the pointer is moving, so idle cost is near zero.
  var bg = document.getElementById("site-bg");
  var canvas = document.getElementById("site-bg-dots");
  if (!bg || !canvas || !canvas.getContext) return;

  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var reduceQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var reduced = !!(reduceQuery && reduceQuery.matches);

  var dots = [];
  var w = 0;
  var h = 0;
  var dpr = 1;
  var dotRgb = "148, 190, 255";
  var hiRgb = "140, 205, 255";

  // Pointer state (target vs. eased current values).
  var curX = 0;
  var curY = 0;
  var curInf = 0;
  var curMx = 0;
  var curMy = 0;
  var tgtX = 0;
  var tgtY = 0;
  var tgtInf = 0;
  var tgtMx = 0;
  var tgtMy = 0;
  var rafId = 0;
  var resizeRaf = 0;
  var pointerSeen = false;

  function rng(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function addCluster(cx, cy, rMin, rMax, aStart, aEnd, strength, seed) {
    var rand = rng(seed);
    var spacing = 17;
    for (var r = rMin; r <= rMax; r += spacing) {
      var count = Math.max(2, Math.round((r * Math.abs(aEnd - aStart)) / spacing));
      var radialT = (r - rMin) / Math.max(1, rMax - rMin);
      var fadeByRadius = Math.pow(1 - radialT, 0.9);
      for (var i = 0; i <= count; i++) {
        var t = i / count;
        var angle = aStart + (aEnd - aStart) * t;
        var edgeFade = Math.pow(Math.sin(Math.PI * t), 0.7);
        var alpha = strength * fadeByRadius * edgeFade * (0.55 + rand() * 0.6);
        var jx = (rand() - 0.5) * spacing * 0.55;
        var jy = (rand() - 0.5) * spacing * 0.55;
        var size = 0.85 + rand() * 1.05;
        var x = cx + Math.cos(angle) * r + jx;
        var y = cy + Math.sin(angle) * r + jy;
        if (alpha < 0.02) continue;
        if (x < -24 || x > w + 24 || y < -24 || y > h + 24) continue;
        dots.push({ x: x, y: y, r: size, a: Math.min(0.55, alpha), g: 0, tx: 0, ty: 0, tr: 0 });
      }
    }
  }

  function buildDots() {
    dots = [];
    var m = Math.min(w, h);
    // Top-right: main swirl
    addCluster(
      w * 1.02, -h * 0.04,
      Math.max(24, m * 0.04), Math.min(m * 0.6, 500),
      Math.PI * 0.42, Math.PI * 1.06,
      0.62, 101
    );
    // Bottom-left: medium swirl
    addCluster(
      -w * 0.02, h * 1.04,
      Math.max(20, m * 0.03), Math.min(m * 0.45, 380),
      -Math.PI * 0.56, Math.PI * 0.12,
      0.48, 202
    );
    // Bottom-right: subtle accent
    addCluster(
      w * 1.03, h * 0.98,
      18, Math.min(m * 0.27, 240),
      Math.PI * 0.88, Math.PI * 1.48,
      0.34, 303
    );
    // Top-left: subtle accent
    addCluster(
      -w * 0.03, -h * 0.02,
      16, Math.min(m * 0.22, 190),
      -Math.PI * 0.12, Math.PI * 0.54,
      0.28, 404
    );
  }

  function readColors() {
    var cs = getComputedStyle(bg);
    var a = cs.getPropertyValue("--bg-dot-rgb").trim();
    var b = cs.getPropertyValue("--bg-dot-hi-rgb").trim();
    if (a) dotRgb = a;
    if (b) hiRgb = b;
  }

  function draw() {
    if (!ctx || !w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var inf = curInf;
    var px = curX;
    var py = curY;
    var parX = curMx * 14;
    var parY = curMy * 10;
    var radius = 190;
    var radius2 = radius * radius;
    var i;
    var d;

    ctx.fillStyle = "rgb(" + dotRgb + ")";
    for (i = 0; i < dots.length; i++) {
      d = dots[i];
      var x = d.x + parX;
      var y = d.y + parY;
      var glow = 0;
      var ox = 0;
      var oy = 0;
      if (inf > 0.001) {
        var dx = x - px;
        var dy = y - py;
        var d2 = dx * dx + dy * dy;
        if (d2 < radius2) {
          var dist = Math.sqrt(d2) || 0.001;
          var f = 1 - dist / radius;
          var e = f * f * (3 - 2 * f);
          glow = e;
          var nx = dx / dist;
          var ny = dy / dist;
          var push = e * 15 * inf;
          var swirl = e * 6 * inf;
          ox = nx * push - ny * swirl;
          oy = ny * push + nx * swirl;
        }
      }
      var rx = x + ox;
      var ry = y + oy;
      var rad = d.r + glow * 0.85;
      ctx.globalAlpha = Math.min(1, d.a * (1 + glow * 1.15));
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, 6.2832);
      ctx.fill();
      d.tx = rx;
      d.ty = ry;
      d.tr = rad;
      d.g = glow;
    }

    if (inf > 0.001) {
      // Soft halo around dots near the pointer.
      ctx.fillStyle = "rgb(" + hiRgb + ")";
      for (i = 0; i < dots.length; i++) {
        d = dots[i];
        if (d.g > 0.08) {
          ctx.globalAlpha = d.g * inf * 0.14;
          ctx.beginPath();
          ctx.arc(d.tx, d.ty, d.tr * 3.4, 0, 6.2832);
          ctx.fill();
        }
      }
      // Bright core for dots close to the pointer.
      for (i = 0; i < dots.length; i++) {
        d = dots[i];
        if (d.g > 0.03) {
          ctx.globalAlpha = Math.min(1, d.g * inf * 0.9);
          ctx.beginPath();
          ctx.arc(d.tx, d.ty, d.tr + 0.35, 0, 6.2832);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function tick() {
    rafId = 0;
    var k = 0.16;
    curX += (tgtX - curX) * k;
    curY += (tgtY - curY) * k;
    curInf += (tgtInf - curInf) * 0.12;
    curMx += (tgtMx - curMx) * 0.08;
    curMy += (tgtMy - curMy) * 0.08;

    bg.style.setProperty("--mx", curMx.toFixed(3));
    bg.style.setProperty("--my", curMy.toFixed(3));
    bg.style.setProperty("--cx", curX.toFixed(1) + "px");
    bg.style.setProperty("--cy", curY.toFixed(1) + "px");
    draw();

    var moving =
      Math.abs(tgtX - curX) > 0.3 ||
      Math.abs(tgtY - curY) > 0.3 ||
      Math.abs(tgtInf - curInf) > 0.004 ||
      Math.abs(tgtMx - curMx) > 0.002 ||
      Math.abs(tgtMy - curMy) > 0.002;
    if (moving) rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId || reduced) return;
    rafId = requestAnimationFrame(tick);
  }

  function onPointerMove(e) {
    if (reduced || e.pointerType === "touch") return;
    var x = e.clientX;
    var y = e.clientY;
    if (!pointerSeen) {
      pointerSeen = true;
      curX = x;
      curY = y;
    }
    tgtX = x;
    tgtY = y;
    tgtInf = 1;
    tgtMx = w ? (x / w - 0.5) * 2 : 0;
    tgtMy = h ? (y / h - 0.5) * 2 : 0;
    bg.classList.add("is-active");
    startLoop();
  }

  function onPointerLeave() {
    if (reduced) return;
    tgtInf = 0;
    tgtMx = 0;
    tgtMy = 0;
    bg.classList.remove("is-active");
    startLoop();
  }

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    buildDots();
    draw();
  }

  function onResize() {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(function () {
      resizeRaf = 0;
      resize();
    });
  }

  function syncPointerListeners() {
    if (reduced) {
      onPointerLeave();
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("blur", onPointerLeave);
    } else {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onPointerLeave);
      window.addEventListener("blur", onPointerLeave);
    }
  }

  readColors();
  syncPointerListeners();
  resize();
  window.addEventListener("resize", onResize, { passive: true });

  // Update dot colors when the theme changes.
  if (window.MutationObserver) {
    new MutationObserver(function () {
      readColors();
      if (!rafId) draw();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  if (reduceQuery) {
    var onReduceChange = function () {
      reduced = reduceQuery.matches;
      syncPointerListeners();
      if (reduced) {
        tgtInf = 0;
        curInf = 0;
        curMx = 0;
        curMy = 0;
        tgtMx = 0;
        tgtMy = 0;
        bg.style.setProperty("--mx", "0");
        bg.style.setProperty("--my", "0");
        bg.classList.remove("is-active");
        draw();
      }
    };
    if (reduceQuery.addEventListener) reduceQuery.addEventListener("change", onReduceChange);
    else if (reduceQuery.addListener) reduceQuery.addListener(onReduceChange);
  }
})();
