// Renderer: a hand-written 3D projection over Canvas 2D — sky, sun and
// clouds, a coloured terrain mesh, runway, city, trees, checkpoint rings,
// a built-looking 3D aircraft, cockpit and chase views, HUD, map and menus.
// No images, no fonts and no network: every pixel is drawn from code.
import { PALETTE, FONT, AIRPORT, MISSIONS } from './config.js';
import { terrainHeight, isWater, isRunway, isRoad, fieldId, buildCity, buildTrees, buildClouds, riverX } from './terrain.js';
import { nextRing, fmtTime, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN } from './world.js';
import { speedKts, altitudeFt, rad, deg, clamp } from './physics.js';

const W = 1280, H = 720;

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const city = buildCity();
  const trees = buildTrees();
  const clouds = buildClouds();
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = '100%'; canvas.style.height = '100%';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  // ---- camera ----
  function cameraFor(world) {
    const p = world.plane;
    const h = rad(p.heading), ph = rad(p.pitch);
    const fx = Math.sin(h) * Math.cos(ph), fy = Math.sin(ph), fz = -Math.cos(h) * Math.cos(ph);
    if (world.view === 'cockpit') {
      const pos = { x: p.x + fx * 2.5, y: p.y + 1.4, z: p.z + fz * 2.5 };
      return { pos, yaw: p.heading, pitch: p.pitch, roll: p.roll };
    }
    const pos = { x: p.x - fx * 24 + 0, y: p.y - fy * 24 + 7.5, z: p.z - fz * 24 };
    const ground = terrainHeight(pos.x, pos.z);
    if (pos.y < ground + 3) pos.y = ground + 3;
    const look = { x: p.x + fx * 60, y: p.y + fy * 60, z: p.z + fz * 60 };
    const dx = look.x - pos.x, dy = look.y - pos.y, dz = look.z - pos.z;
    const len = Math.hypot(dx, dy, dz);
    const pitch = deg(Math.asin(dy / len));
    let yaw = deg(Math.atan2(dx, -dz));
    return { pos, yaw, pitch, roll: p.roll * 0.35 };
  }

  function basis(cam) {
    const h = rad(cam.yaw), ph = rad(cam.pitch);
    const fwd = { x: Math.sin(h) * Math.cos(ph), y: Math.sin(ph), z: -Math.cos(h) * Math.cos(ph) };
    let right = { x: Math.cos(h), y: 0, z: Math.sin(h) };
    let up = {
      x: right.y * fwd.z - right.z * fwd.y,
      y: right.z * fwd.x - right.x * fwd.z,
      z: right.x * fwd.y - right.y * fwd.x,
    };
    // Apply roll around the forward axis.
    const r = rad(cam.roll), c = Math.cos(r), s = Math.sin(r);
    const right2 = { x: right.x * c + up.x * s, y: right.y * c + up.y * s, z: right.z * c + up.z * s };
    const up2 = { x: up.x * c - right.x * s, y: up.y * c - right.y * s, z: up.z * c - right.z * s };
    return { fwd, right: right2, up: up2 };
  }

  const FOCAL = (H / 2) / Math.tan(rad(35));
  function project(pt, cam, bas) {
    const dx = pt.x - cam.pos.x, dy = pt.y - cam.pos.y, dz = pt.z - cam.pos.z;
    const cx = dx * bas.right.x + dy * bas.right.y + dz * bas.right.z;
    const cy = dx * bas.up.x + dy * bas.up.y + dz * bas.up.z;
    const cz = dx * bas.fwd.x + dy * bas.fwd.y + dz * bas.fwd.z;
    if (cz < 8) return null;
    return { x: W / 2 + (cx / cz) * FOCAL, y: H / 2 - (cy / cz) * FOCAL, d: cz, cx, cy };
  }

  function poly(points, fill) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
  }

  // ---- terrain colour ----
  function groundColor(x, z, h) {
    if (isWater(x, z)) return '#2f7fc4';
    if (isRunway(x, z)) return PALETTE.runway;
    if (isRoad(x, z)) return PALETTE.road;
    // Mountains stay rock/snow even where a field cell would fall.
    if (h > 300) return PALETTE.snow;
    if (h > 210) return PALETTE.rock;
    const f = fieldId(x, z);
    if (f === 0) return PALETTE.fieldA;
    if (f === 1) return PALETTE.fieldB;
    if (f === 2) return PALETTE.fieldC;
    if (h > 120) return shade(PALETTE.hill, 0.9 + h / 900);
    const t = Math.max(0, Math.min(1, (h - 20) / 90));
    return shade(PALETTE.grass, 1 - t * 0.25);
  }

  function drawSky(cam, bas, t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, PALETTE.skyTop); g.addColorStop(0.55, PALETTE.skyMid); g.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Sun.
    const sun = project({ x: cam.pos.x + 2600, y: cam.pos.y + 900, z: cam.pos.z - 3200 }, cam, bas);
    if (sun) {
      ctx.fillStyle = PALETTE.sun;
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,243,196,0.25)';
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 62, 0, Math.PI * 2); ctx.fill();
    }
    // Clouds as soft ellipses.
    for (const c of clouds) {
      const cx = c.x + t * c.speed;
      const pt = project({ x: cx, y: c.y, z: c.z }, cam, bas);
      if (!pt || pt.d > 6000) continue;
      const s = (c.r / pt.d) * FOCAL;
      ctx.fillStyle = PALETTE.cloud;
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y, s, s * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(pt.x - s * 0.5, pt.y + s * 0.06, s * 0.6, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawTerrain(cam, bas) {
    const cell = 170, half = 16;
    const cx0 = Math.round(cam.pos.x / cell) * cell, cz0 = Math.round(cam.pos.z / cell) * cell;
    const quads = [];
    for (let ix = -half; ix < half; ix++) {
      for (let iz = -half; iz < half; iz++) {
        const x0 = cx0 + ix * cell, z0 = cz0 + iz * cell;
        const x1 = x0 + cell, z1 = z0 + cell;
        const mx = x0 + cell / 2, mz = z0 + cell / 2;
        const h = terrainHeight(mx, mz);
        const corners = [
          { x: x0, y: terrainHeight(x0, z0), z: z0 },
          { x: x1, y: terrainHeight(x1, z0), z: z0 },
          { x: x1, y: terrainHeight(x1, z1), z: z1 },
          { x: x0, y: terrainHeight(x0, z1), z: z1 },
        ];
        const proj = corners.map((c) => project(c, cam, bas));
        if (proj.some((p) => p === null)) continue;
        const d = Math.hypot(mx - cam.pos.x, mz - cam.pos.z);
        quads.push({ proj, d, fill: groundColor(mx, mz, h) });
      }
    }
    quads.sort((a, b) => b.d - a.d);
    for (const q of quads) poly(q.proj, q.fill);
  }

  function drawBox(cam, bas, b, topFill, sideFill) {
    const y0 = terrainHeight(b.x, b.z), y1 = y0 + b.h;
    const hw = b.w / 2, hd = b.d / 2;
    const c = [
      { x: b.x - hw, y: y0, z: b.z - hd }, { x: b.x + hw, y: y0, z: b.z - hd },
      { x: b.x + hw, y: y0, z: b.z + hd }, { x: b.x - hw, y: y0, z: b.z + hd },
      { x: b.x - hw, y: y1, z: b.z - hd }, { x: b.x + hw, y: y1, z: b.z - hd },
      { x: b.x + hw, y: y1, z: b.z + hd }, { x: b.x - hw, y: y1, z: b.z + hd },
    ].map((p) => project(p, cam, bas));
    if (c.some((p) => p === null)) return;
    poly([c[4], c[5], c[6], c[7]], topFill);
    poly([c[5], c[6], c[2], c[1]], sideFill);
    poly([c[6], c[7], c[3], c[2]], shade(sideFill, 0.8));
  }

  function drawRunway(cam, bas) {
    const L = AIRPORT.runwayLength / 2, Wd = AIRPORT.runwayWidth / 2, y = AIRPORT.groundY + 0.4;
    const corners = [
      { x: -L, y, z: -Wd }, { x: L, y, z: -Wd }, { x: L, y, z: Wd }, { x: -L, y, z: Wd },
    ].map((p) => project(p, cam, bas));
    if (corners.some((p) => p === null)) return;
    poly(corners, PALETTE.runway);
    // Centreline dashes.
    ctx.fillStyle = PALETTE.runwayLine;
    for (let x = -L + 40; x < L - 40; x += 90) {
      const a = project({ x, y: y + 0.1, z: -3 }, cam, bas);
      const b = project({ x: x + 45, y: y + 0.1, z: -3 }, cam, bas);
      const c2 = project({ x: x + 45, y: y + 0.1, z: 3 }, cam, bas);
      const d = project({ x, y: y + 0.1, z: 3 }, cam, bas);
      if (a && b && c2 && d) poly([a, b, c2, d], PALETTE.runwayLine);
    }
    // Threshold bars and numbers.
    ctx.fillStyle = PALETTE.runwayLine;
    ctx.font = 'bold 15px ' + FONT;
    const label = project({ x: -L + 30, y: y + 0.2, z: 0 }, cam, bas);
    if (label) ctx.fillText('09', label.x, label.y);
    // Taxiway + hangar.
    const taxi = [
      { x: -300, y, z: Wd }, { x: 300, y, z: Wd }, { x: 300, y, z: Wd + 26 }, { x: -300, y, z: Wd + 26 },
    ].map((p) => project(p, cam, bas));
    if (!taxi.some((p) => p === null)) poly(taxi, PALETTE.taxi);
    drawBox(cam, bas, { x: -260, z: 130, w: 90, d: 60, h: 26 }, '#c65a3a', '#8f3f2a');
    drawBox(cam, bas, { x: -140, z: 130, w: 70, d: 50, h: 20 }, '#3a6ea8', '#2a4f78');
  }

  function drawRings(world, cam, bas) {
    const rings = world.mission.rings;
    rings.forEach((ring, i) => {
      if (i < world.ringIndex) return;
      const isNext = i === world.ringIndex;
      const centre = project({ x: ring.x, y: ring.y, z: ring.z }, cam, bas);
      if (!centre || centre.d > 4200) return;
      // Ring plane faces the aircraft: its circle lies in the plane
      // spanned by the horizontal perpendicular to the ring->plane
      // direction and the vertical axis.
      const p = world.plane;
      const dx = p.x - ring.x, dz = p.z - ring.z;
      const len = Math.hypot(dx, dz) || 1;
      const hx = dx / len, hz = dz / len;
      const pts = [];
      for (let a = 0; a <= 28; a++) {
        const ang = (a / 28) * Math.PI * 2;
        const px = ring.x - hz * Math.cos(ang) * ring.r;
        const py = ring.y + Math.sin(ang) * ring.r;
        const pz = ring.z + hx * Math.cos(ang) * ring.r;
        const q = project({ x: px, y: py, z: pz }, cam, bas);
        if (q) pts.push(q);
      }
      if (pts.length < 4) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i2 = 1; i2 < pts.length; i2++) ctx.lineTo(pts[i2].x, pts[i2].y);
      ctx.closePath();
      ctx.strokeStyle = isNext ? PALETTE.ringNext : 'rgba(255,180,0,0.45)';
      ctx.lineWidth = isNext ? 7 : 4;
      ctx.stroke();
      if (isNext) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 20px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText(`RING ${i + 1}`, centre.x, centre.y - (ring.r / centre.d) * FOCAL - 14);
        ctx.textAlign = 'left';
      }
    });
  }

  // ---- the aircraft, built from polygons in its own frame ----
  function drawPlane(world, cam, bas) {
    const p = world.plane;
    const h = rad(p.heading), ph = rad(p.pitch), ro = rad(p.roll);
    // Local axes: forward, up, right for the aircraft.
    const fwd = { x: Math.sin(h) * Math.cos(ph), y: Math.sin(ph), z: -Math.cos(h) * Math.cos(ph) };
    const right0 = { x: Math.cos(h), y: 0, z: Math.sin(h) };
    const up0 = { x: right0.y * fwd.z - right0.z * fwd.y, y: right0.z * fwd.x - right0.x * fwd.z, z: right0.x * fwd.y - right0.y * fwd.x };
    const c = Math.cos(ro), s = Math.sin(ro);
    const right = { x: right0.x * c + up0.x * s, y: right0.y * c + up0.y * s, z: right0.z * c + up0.z * s };
    const up = { x: up0.x * c - right0.x * s, y: up0.y * c - right0.y * s, z: up0.z * c - right0.z * s };
    const at = (lf, lu, lr) => ({
      x: p.x + fwd.x * lf + up.x * lu + right.x * lr,
      y: p.y + fwd.y * lf + up.y * lu + right.y * lr,
      z: p.z + fwd.z * lf + up.z * lu + right.z * lr,
    });
    const P = (lf, lu, lr) => project(at(lf, lu, lr), cam, bas);
    const face = (pts, fill) => {
      const q = pts.map((pt) => P(pt[0], pt[1], pt[2]));
      if (q.some((v) => v === null)) return;
      poly(q, fill);
    };
    // Fuselage: tapered box, nose forward.
    face([[7.5, 0, 0], [5, 1.1, -0.9], [5, 1.1, 0.9]], PALETTE.plane);
    face([[-5.5, 0.9, -0.8], [-5.5, 0.9, 0.8], [5, 1.1, 0.9], [5, 1.1, -0.9]], PALETTE.plane);
    face([[-5.5, -0.7, -0.8], [-5.5, -0.7, 0.8], [5, -0.6, 0.9], [5, -0.6, -0.9]], shade(PALETTE.plane, 0.72));
    face([[5, 1.1, -0.9], [5, -0.6, -0.9], [-5.5, -0.7, -0.8], [-5.5, 0.9, -0.8]], shade(PALETTE.plane, 0.85));
    face([[5, 1.1, 0.9], [5, -0.6, 0.9], [-5.5, -0.7, 0.8], [-5.5, 0.9, 0.8]], shade(PALETTE.plane, 0.85));
    face([[-5.5, 0.9, -0.8], [-5.5, 0.9, 0.8], [-5.5, -0.7, 0.8], [-5.5, -0.7, -0.8]], shade(PALETTE.plane, 0.6));
    // Canopy.
    face([[4.6, 1.1, -0.7], [2.2, 2.0, -0.6], [0.4, 1.9, -0.55], [0.4, 1.1, -0.7]], '#bfe3f5');
    face([[4.6, 1.1, 0.7], [2.2, 2.0, 0.6], [0.4, 1.9, 0.55], [0.4, 1.1, 0.7]], '#9fcbe8');
    // Main wings: full-span panels, root at the fuselage, tip tapered.
    face([[2.6, 0.2, -0.8], [2.6, 0.2, -7.5], [-1.2, 0.2, -6.2], [-1.2, 0.2, -0.8]], PALETTE.planeTrim);
    face([[2.6, 0.2, 0.8], [2.6, 0.2, 7.5], [-1.2, 0.2, 6.2], [-1.2, 0.2, 0.8]], PALETTE.planeTrim);
    // Tailplane + fin.
    face([[-4.4, 0.5, -0.4], [-4.4, 0.5, -2.8], [-5.8, 0.5, -2.2], [-5.8, 0.5, -0.4]], PALETTE.plane);
    face([[-4.4, 0.5, 0.4], [-4.4, 0.5, 2.8], [-5.8, 0.5, 2.2], [-5.8, 0.5, 0.4]], PALETTE.plane);
    face([[-5.4, 0.8, 0], [-6.2, 0.8, 0], [-6.2, 3.0, 0], [-5.0, 2.6, 0]], PALETTE.plane);
    // Propeller: faint disc ring + two spinning blades + spinner.
    const prop = P(7.8, 0, 0);
    if (prop) {
      const pr = 30, a = p.propAngle;
      ctx.strokeStyle = 'rgba(220,228,235,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(prop.x, prop.y, pr, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(50,60,70,0.8)'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(prop.x - Math.cos(a) * pr, prop.y - Math.sin(a) * pr);
      ctx.lineTo(prop.x + Math.cos(a) * pr, prop.y + Math.sin(a) * pr);
      ctx.stroke();
      ctx.fillStyle = PALETTE.planeDark;
      ctx.beginPath(); ctx.arc(prop.x, prop.y, 5, 0, Math.PI * 2); ctx.fill();
    }
    // Landing gear.
    if (p.gearDown) {
      face([[3.4, -0.6, -1.1], [3.4, -2.0, -1.1], [3.4, -2.0, -0.7], [3.4, -0.6, -0.7]], PALETTE.planeDark);
      face([[3.4, -0.6, 1.1], [3.4, -2.0, 1.1], [3.4, -2.0, 0.7], [3.4, -0.6, 0.7]], PALETTE.planeDark);
    }
  }

  function drawTrees(cam, bas, plane) {
    for (const t of trees) {
      const d = Math.hypot(t.x - plane.x, t.z - plane.z);
      if (d > 1600 || d < 30) continue;
      const ground = project({ x: t.x, y: t.y, z: t.z }, cam, bas);
      const pt = project({ x: t.x, y: t.y + t.r, z: t.z }, cam, bas);
      if (!pt || !ground) continue;
      const s = (t.r / pt.d) * FOCAL;
      if (s < 1.5) continue;
      // Trunk, so the canopy does not float.
      ctx.strokeStyle = '#5a4028'; ctx.lineWidth = Math.max(1, s * 0.14);
      ctx.beginPath(); ctx.moveTo(ground.x, ground.y); ctx.lineTo(pt.x, pt.y - s * 0.5); ctx.stroke();
      ctx.fillStyle = shade('#2f6b2e', t.shade);
      ctx.beginPath(); ctx.arc(pt.x, pt.y - s * 0.5, s * 0.9, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ---- HUD ----
  function hudBox(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  }
  function drawHUD(world) {
    const p = world.plane;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    // Top-left: speed + altitude.
    hudBox(16, 14, 210, 86);
    ctx.fillStyle = PALETTE.hud; ctx.font = 'bold 26px ' + FONT;
    ctx.fillText(`${speedKts(p)} kt`, 30, 46);
    ctx.font = '16px ' + FONT;
    ctx.fillText(`ALT ${altitudeFt(p)} ft  ·  VS ${Math.round(p.verticalSpeed * 197)} fpm`, 30, 72);
    ctx.fillText(`HDG ${String(Math.round(p.heading)).padStart(3, '0')}°`, 30, 92);
    // Compass strip.
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath(); ctx.roundRect(W / 2 - 190, 14, 380, 34, 10); ctx.fill();
    ctx.fillStyle = PALETTE.hud; ctx.font = '15px ' + FONT; ctx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 15) {
      const hdg = (Math.round(p.heading) + d + 360) % 360;
      const x = W / 2 + d * 2.4;
      ctx.fillText(d === 0 ? `▼ ${hdg}°` : String(hdg), x, 36);
    }
    ctx.textAlign = 'left';
    // Top-right: fuel, time, rings.
    hudBox(W - 226, 14, 210, 86);
    ctx.fillStyle = PALETTE.hud; ctx.font = '16px ' + FONT;
    ctx.fillText(`FUEL ${Math.round(p.fuel)}%`, W - 212, 40);
    ctx.fillStyle = p.fuel < 20 ? PALETTE.hudWarn : PALETTE.hud;
    ctx.fillRect(W - 212, 48, 182 * (p.fuel / 100), 8);
    ctx.fillStyle = PALETTE.hud;
    ctx.fillText(`TIME ${fmtTime(world.time)} / ${fmtTime(world.mission.timeLimit)}`, W - 212, 74);
    ctx.fillText(`RINGS ${world.ringsDone}/${world.mission.rings.length}`, W - 212, 94);
    // Bottom-left: throttle / flaps / gear.
    hudBox(16, H - 96, 250, 82);
    ctx.fillStyle = PALETTE.hud; ctx.font = '15px ' + FONT;
    ctx.fillText(`THR ${Math.round(p.throttle * 100)}%`, 30, H - 68);
    ctx.fillStyle = '#7fb2e8'; ctx.fillRect(110, H - 80, 140 * p.throttle, 10);
    ctx.fillStyle = PALETTE.hud;
    ctx.fillText(`FLAPS ${['UP', '1', 'FULL'][p.flaps]}   GEAR ${p.gearDown ? 'DOWN' : 'UP'}`, 30, H - 42);
    ctx.fillText(`DAMAGE ${Math.round(p.damage)}%`, 30, H - 22);
    // Stall warning.
    if (p.stalled && !p.onGround) {
      ctx.fillStyle = Math.floor(performance.now() / 250) % 2 ? PALETTE.hudWarn : '#fff';
      ctx.font = 'bold 30px ' + FONT; ctx.textAlign = 'center';
      ctx.fillText('⚠ STALL — NOSE DOWN ⚠', W / 2, 110);
      ctx.textAlign = 'left';
    }
    // Mission banner (skip in cockpit view: the panel occupies the
    // same strip at the bottom centre).
    if (world.view !== 'cockpit') {
      ctx.fillStyle = PALETTE.hud; ctx.font = 'bold 17px ' + FONT; ctx.textAlign = 'center';
      ctx.fillText(`${world.mission.name}  ·  ${world.mission.short}`, W / 2, H - 24);
      ctx.textAlign = 'left';
    }
    // Message.
    if (world.message && world.time < world.messageUntil) {
      ctx.fillStyle = 'rgba(10,18,28,0.8)';
      const wdt = ctx.measureText(world.message).width + 36;
      ctx.beginPath(); ctx.roundRect(W / 2 - wdt / 2, 118, wdt, 36, 10); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '16px ' + FONT; ctx.textAlign = 'center';
      ctx.fillText(world.message, W / 2, 142);
      ctx.textAlign = 'left';
    }
    // Next-ring distance.
    const ring = nextRing(world);
    if (ring) {
      const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
      ctx.fillStyle = PALETTE.ringNext; ctx.font = 'bold 16px ' + FONT; ctx.textAlign = 'center';
      ctx.fillText(`NEXT RING ${Math.round(d)} m`, W / 2, 168);
      ctx.textAlign = 'left';
    }
    if (world.showHelp) drawHelp();
  }

  function drawHelp() {
    hudBox(W / 2 - 260, 190, 520, 330);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px ' + FONT; ctx.textAlign = 'center';
    ctx.fillText('HOW TO FLY', W / 2, 222);
    ctx.font = '15px ' + FONT; ctx.textAlign = 'left';
    const lines = [
      'W / S or ↑ / ↓ — throttle up / down',
      'A / D or ← / → — turn   ·   Q / E or , / . — roll',
      'Mouse — steer: sideways rolls, up/down pitches',
      'Space — brake   ·   Shift — boost',
      'G — landing gear   ·   F — flaps (up / 1 / full)',
      'V — cockpit / chase view   ·   M — map   ·   H — help',
      'R — restart mission   ·   P / Esc — pause',
      '',
      'Take off past 60 kt, fly the gold rings in order,',
      'then land on the runway: gear down, flaps full,',
      'slow and gentle. Crashing, ditching or running',
      'out of fuel or time ends the mission.',
    ];
    lines.forEach((l, i) => ctx.fillText(l, W / 2 - 240, 252 + i * 22));
  }

  function drawCockpit(world) {
    const p = world.plane;
    // Nose + frame.
    ctx.fillStyle = '#20242a';
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W * 0.22, H - 150); ctx.lineTo(W * 0.78, H - 150); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.plane;
    ctx.beginPath(); ctx.moveTo(W * 0.36, H - 150); ctx.lineTo(W * 0.64, H - 150); ctx.lineTo(W * 0.58, H - 118); ctx.lineTo(W * 0.42, H - 118); ctx.closePath(); ctx.fill();
    // Instrument panel.
    hudBox(W / 2 - 300, H - 118, 600, 104);
    // Artificial horizon.
    const cx = W / 2 - 220, cy = H - 66, r = 38;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#3a7fd0'; ctx.fillRect(cx - r, cy - r - p.pitch, r * 2, r);
    ctx.fillStyle = '#7a5a34'; ctx.fillRect(cx - r, cy - p.pitch, r * 2, r);
    ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - r, cy - p.pitch); ctx.lineTo(cx + r, cy - p.pitch); ctx.stroke();
    // Dials: speed, altitude, heading.
    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px ' + FONT; ctx.textAlign = 'center';
    ctx.fillText(`${speedKts(p)}`, W / 2 - 110, H - 58);
    ctx.fillText(`${altitudeFt(p)}`, W / 2, H - 58);
    ctx.fillText(`${Math.round(p.heading)}°`, W / 2 + 110, H - 58);
    ctx.font = '12px ' + FONT; ctx.fillStyle = '#9fb6c8';
    ctx.fillText('KT', W / 2 - 110, H - 36); ctx.fillText('FT', W / 2, H - 36); ctx.fillText('HDG', W / 2 + 110, H - 36);
    ctx.textAlign = 'left';
    // Crosshair.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W / 2, H / 2 - 40, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W / 2 - 22, H / 2 - 40); ctx.lineTo(W / 2 + 22, H / 2 - 40); ctx.stroke();
  }

  function drawMap(world) {
    const p = world.plane;
    const size = 420, ox = W - size - 20, oy = 120;
    ctx.fillStyle = 'rgba(8,16,24,0.88)';
    ctx.beginPath(); ctx.roundRect(ox, oy, size, size, 12); ctx.fill();
    const scale = size / 5600;
    const toMap = (x, z) => [ox + size / 2 + x * scale, oy + size / 2 + z * scale];
    // Water + runway.
    ctx.fillStyle = '#2f7fc4';
    ctx.beginPath(); ctx.arc(...toMap(-1250, -950), 560 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(...toMap(-450, -2600), 360 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c8ccd2';
    const [rx, ry] = toMap(0, 0);
    ctx.fillRect(rx - 600 * scale, ry - 22 * scale, 1200 * scale, 44 * scale);
    // Rings.
    world.mission.rings.forEach((r, i) => {
      const [x, y] = toMap(r.x, r.z);
      ctx.strokeStyle = i === world.ringIndex ? '#ffd94d' : 'rgba(255,180,0,0.5)';
      ctx.lineWidth = i === world.ringIndex ? 3 : 1.5;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '11px ' + FONT;
      ctx.fillText(String(i + 1), x + 11, y + 4);
    });
    // Aircraft.
    const [px, py] = toMap(p.x, p.z);
    ctx.save(); ctx.translate(px, py); ctx.rotate(rad(p.heading));
    ctx.fillStyle = '#ff5340';
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px ' + FONT;
    ctx.fillText('MAP — M to close', ox + 14, oy + 22);
  }

  function overlay(title, lines, foot) {
    ctx.fillStyle = 'rgba(6,12,20,0.62)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 44px ' + FONT; ctx.textAlign = 'center';
    ctx.fillText(title, W / 2, 250);
    ctx.font = '19px ' + FONT;
    lines.forEach((l, i) => ctx.fillText(l, W / 2, 300 + i * 32));
    ctx.font = '16px ' + FONT; ctx.fillStyle = '#cfe0ee';
    ctx.fillText(foot, W / 2, 300 + lines.length * 32 + 30);
    ctx.textAlign = 'left';
  }

  function drawTitle(world, t) {
    // Title over a live 3D scene: camera south of the runway, looking
    // north-west at the parked Kestrel, rings and city beyond it.
    const cam = { pos: { x: -360, y: terrainHeight(-360, 130) + 9, z: 130 }, yaw: -49, pitch: -3, roll: 0 };
    const bas = basis(cam);
    drawSky(cam, bas, t);
    drawTerrain(cam, bas);
    drawRunway(cam, bas);
    for (const b of city) drawBox(cam, bas, b, shade(PALETTE.buildingTop, b.shade), shade(PALETTE.building, b.shade));
    drawTrees(cam, bas, world.plane);
    drawPlane(world, cam, bas);
    ctx.fillStyle = 'rgba(6,12,20,0.45)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = 'bold 64px ' + FONT;
    ctx.fillText('SKYLINE VALLEY', W / 2, 150);
    ctx.font = '24px ' + FONT; ctx.fillStyle = '#ffd94d';
    ctx.fillText('A little flight game — take off, chase the rings, bring her home', W / 2, 192);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('CHOOSE A MISSION  (press 1, 2 or 3, or click)', W / 2, 258);
    MISSIONS.forEach((m, i) => {
      const y = 300 + i * 62;
      ctx.fillStyle = i === world.missionIndex ? 'rgba(255,217,77,0.22)' : 'rgba(10,18,28,0.55)';
      ctx.beginPath(); ctx.roundRect(W / 2 - 330, y - 26, 660, 50, 10); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 19px ' + FONT; ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}  ${m.name}`, W / 2 - 310, y + 6);
      ctx.font = '15px ' + FONT; ctx.fillStyle = '#cfe0ee';
      ctx.fillText(m.short, W / 2 - 310, y + 26 - 6);
      ctx.fillStyle = '#ffd94d'; ctx.font = '15px ' + FONT; ctx.textAlign = 'right';
      ctx.fillText(`⏱ ${fmtTime(m.timeLimit)}`, W / 2 + 310, y + 6);
      ctx.textAlign = 'center';
    });
    ctx.fillStyle = '#dfeaf5'; ctx.font = '16px ' + FONT;
    ctx.fillText('W/S throttle · A/D turn · mouse steers · Space brake · Shift boost · G gear · F flaps · V view · M map', W / 2, 512);
    ctx.fillText('Enter or click to start  ·  H for full help in flight', W / 2, 540);
    if (world.best > 0) {
      ctx.fillStyle = '#ffd94d'; ctx.font = 'bold 17px ' + FONT;
      ctx.fillText(`Best score so far: ${world.best}`, W / 2, 576);
    }
    ctx.textAlign = 'left';
  }

  return {
    resize,
    draw(world, t) {
      const cam = cameraFor(world);
      const bas = basis(cam);
      if (world.screen === SCREEN_TITLE) { drawTitle(world, t); return; }
      drawSky(cam, bas, t);
      drawTerrain(cam, bas);
      drawRunway(cam, bas);
      for (const b of city) {
        if (Math.hypot(b.x - world.plane.x, b.z - world.plane.z) > 2600) continue;
        drawBox(cam, bas, b, shade(PALETTE.buildingTop, b.shade), shade(PALETTE.building, b.shade));
      }
      drawTrees(cam, bas, world.plane);
      drawRings(world, cam, bas);
      if (world.view === 'chase') drawPlane(world, cam, bas);
      else drawCockpit(world);
      drawHUD(world);
      if (world.showMap) drawMap(world);
      if (world.screen === SCREEN_PAUSED) overlay('PAUSED', ['Take a breath. The valley will wait.'], 'P / Esc to resume  ·  R to restart');
      if (world.screen === SCREEN_OVER) overlay('MISSION FAILED', [world.message, `Score: ${world.score}   ·   Best: ${world.best}`], 'Enter to try again  ·  Esc for the menu');
      if (world.screen === SCREEN_WIN) overlay('MISSION COMPLETE ✈', [world.message, `Score: ${world.score}   ·   Best: ${world.best}`], 'Enter to fly again  ·  Esc for the menu');
    },
  };
}
