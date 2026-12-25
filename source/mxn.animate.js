/*
 * mxn.animate.js -- animated data layers, the same on every map.
 *
 *   layer.animate('wind', { speedField: 'speed_ms' });          layer.stopAnimation();
 *   layer.animate('ripple', { sizeField: 'mag', palette: 'heat' });
 *   mxn.animations                                              // the types, their parameters and geometries
 *
 * One <canvas> over the map draws every animated layer each frame from the layer's features, through the engine's own
 * projection (map.latLonToPixel): 2D, rotated, tilted and 3D (globe) views alike, no WebGL needed. Particles live in
 * map space (a distance along a line, a place inside a polygon), so they stay put while the map pans and zooms.
 *
 * Parameters (all optional): speedField, sizeField (intensity: wave height, magnitude, rain rate ...), colorField
 * (categories or numbers), palette, color, speed (multiplier), density (particles), width, trail (px), direction (deg,
 * for areas), opacity, layerOpacity (how much of the layer's own drawing stays visible).
 */
(function () {

'use strict';

var MS = mxn.Mapstraction.prototype;
var TAU = Math.PI * 2;

// ------------------------------------------------------------------------------------------------- colours

/** colour ramps, 0..1 */
var PALETTES = {
	wind: ['#3d4fc4', '#2c7bb6', '#00a6ca', '#00ccbc', '#90eb9d', '#ffff8c', '#f9d057', '#f29e2e', '#d7191c', '#9e0168'],
	ocean: ['#0c2c84', '#225ea8', '#1d91c0', '#41b6c4', '#7fcdbb', '#c7e9b4', '#ffffff'],
	traffic: ['#b91c1c', '#ef4444', '#f97316', '#facc15', '#84cc16', '#22c55e'],
	heat: ['#fde047', '#fb923c', '#f43f5e', '#be123c', '#7e22ce'],
	fire: ['#fff7bc', '#fee391', '#fec44f', '#fe9929', '#ec7014', '#cc4c02', '#8c2d04'],
	storm: ['#e0e7ff', '#a5b4fc', '#818cf8', '#c084fc', '#e879f9', '#f472b6'],
	ice: ['#e0f2fe', '#bae6fd', '#7dd3fc', '#ffffff'],
	rain: ['#93c5fd', '#3b82f6', '#1d4ed8', '#312e81'],
	cool: ['#22d3ee', '#38bdf8', '#818cf8', '#c084fc', '#f472b6'],
	rainbow: ['#6e40aa', '#4c6edb', '#23abd8', '#1ddfa3', '#52f667', '#aff05b', '#e2b72f', '#ff7847', '#fe4b83', '#be3caf'],
	mono: ['#ffffff', '#ffffff']
};
var STEPS = 24;
var rampCache = {};
function hexRgb(h) {
	var c = mxn.util.parseColor ? mxn.util.parseColor(h) : null;
	if (c) { return [c.r, c.g, c.b]; }
	h = String(h).replace('#', '');
	if (h.length === 3) { h = h.replace(/./g, '$&$&'); }
	var n = parseInt(h, 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** the ramp as STEPS rgb triples */
function rampOf(name) {
	if (rampCache[name]) { return rampCache[name]; }
	var stops = (PALETTES[name] || PALETTES.wind).map(hexRgb), out = [];
	for (var i = 0; i < STEPS; i++) {
		var t = i / (STEPS - 1) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t)), f = t - k;
		out.push([0, 1, 2].map(function (j) { return Math.round(stops[k][j] + (stops[k + 1][j] - stops[k][j]) * f); }));
	}
	rampCache[name] = out;
	return out;
}
function bucket(t) { return Math.max(0, Math.min(STEPS - 1, Math.round((isFinite(t) ? t : 0.5) * (STEPS - 1)))); }
function css(rgb, a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (a === undefined ? 1 : Math.round(a * 1000) / 1000) + ')'; }

// ------------------------------------------------------------------------------------------------- small helpers

/** stable pseudo-random 0..1 from integers */
function hash(a, b) {
	var h = ((a | 0) * 374761393 + (b | 0) * 668265263) | 0;
	h = (h ^ (h >>> 13)) * 1274126177 | 0;
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }

/** stroke batches: one path per style key (colour bucket, alpha level, width) */
function Batch() { this.g = {}; this.keys = []; }
Batch.prototype.seg = function (key, x1, y1, x2, y2) {
	var g = this.g[key];
	if (!g) { g = this.g[key] = []; this.keys.push(key); }
	g.push(x1, y1, x2, y2);
};
Batch.prototype.flush = function (ctx, style) {
	for (var i = 0; i < this.keys.length; i++) {
		var k = this.keys[i], s = this.g[k];
		ctx.beginPath();
		for (var j = 0; j < s.length; j += 4) { ctx.moveTo(s[j], s[j + 1]); ctx.lineTo(s[j + 2], s[j + 3]); }
		style(ctx, k);
		ctx.stroke();
	}
	this.g = {}; this.keys = [];
};

/** a screen path: flat xy array, cumulative lengths */
function Path(xy, closed) {
	if (closed && xy.length >= 4 && (xy[0] !== xy[xy.length - 2] || xy[1] !== xy[xy.length - 1])) { xy.push(xy[0], xy[1]); }
	var cum = [0];
	for (var i = 2; i < xy.length; i += 2) { cum.push(cum[cum.length - 1] + Math.sqrt((xy[i] - xy[i - 2]) * (xy[i] - xy[i - 2]) + (xy[i + 1] - xy[i - 1]) * (xy[i + 1] - xy[i - 1]))); }
	this.xy = xy; this.cum = cum; this.len = cum[cum.length - 1]; this.closed = !!closed;
}
/** point (and unit tangent) at a distance along the path; closed paths wrap, open ones clamp */
Path.prototype.at = function (d, out) {
	var L = this.len, cum = this.cum, xy = this.xy;
	out = out || [0, 0, 1, 0];
	if (!(L > 0)) { out[0] = xy[0]; out[1] = xy[1]; return out; }
	if (this.closed) { d = ((d % L) + L) % L; } else { d = clamp(d, 0, L); }
	var lo = 0, hi = cum.length - 1;
	while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (cum[mid] <= d) { lo = mid; } else { hi = mid; } }
	var seg = cum[hi] - cum[lo] || 1, f = (d - cum[lo]) / seg;
	var x1 = xy[lo * 2], y1 = xy[lo * 2 + 1], x2 = xy[hi * 2], y2 = xy[hi * 2 + 1];
	out[0] = x1 + (x2 - x1) * f; out[1] = y1 + (y2 - y1) * f;
	out[2] = (x2 - x1) / seg; out[3] = (y2 - y1) / seg;
	return out;
};
Path.prototype.trace = function (ctx) {
	var xy = this.xy;
	ctx.moveTo(xy[0], xy[1]);
	for (var i = 2; i < xy.length; i += 2) { ctx.lineTo(xy[i], xy[i + 1]); }
};
function circlePath(x, y, r, n) {
	var xy = [];
	n = n || 24;
	for (var i = 0; i <= n; i++) { xy.push(x + r * Math.cos(i / n * TAU), y + r * Math.sin(i / n * TAU)); }
	return new Path(xy, true);
}

var tmp = [0, 0, 1, 0], tmp2 = [0, 0, 1, 0];
/** a fading tail behind dHead along a path, as `steps` segments with growing alpha */
function tail(batch, path, dHead, length, colorKey, steps, width) {
	var closed = path.closed;
	for (var s = 0; s < steps; s++) {
		var d2 = dHead - length * s / steps, d1 = dHead - length * (s + 1) / steps;
		if (!closed) {
			if (d2 < 0 || d1 > path.len) { continue; }
			d1 = Math.max(0, d1); d2 = Math.min(path.len, d2);
		}
		path.at(d1, tmp); path.at(d2, tmp2);
		batch.seg(colorKey + '|' + (steps - s) + '|' + width, tmp[0], tmp[1], tmp2[0], tmp2[1]);
	}
}
/** style for keys "palette:bucket|level|width" (level 1..steps, alpha grows with it) */
function tailStyle(steps, alphaMax) {
	return function (ctx, key) {
		var p = key.split('|'), c = p[0].split(':');
		ctx.strokeStyle = css(c[0] === '#' ? hexRgb(c[1]) : rampOf(c[0])[+c[1]], alphaMax * Math.pow(+p[1] / steps, 1.6));
		ctx.lineWidth = +p[2];
	};
}
/** colour key of an item: "#:<hex>" or "<palette>:<bucket>" */
function ckey(it) { return it.hex ? '#:' + it.hex : it.pal + ':' + it.cb; }
function rgbOf(it) { return it.hex ? hexRgb(it.hex) : rampOf(it.pal)[it.cb]; }

/** every screen path of an item: line paths, polygon rings, or a circle around each point */
function eachPath(it, fn, pointRadius) {
	if (it.kind === 'line') { it.paths.forEach(fn); }
	else if (it.kind === 'polygon') { it.rings.forEach(fn); }
	else if (pointRadius) { it.pts.forEach(function (p) { fn(circlePath(p[0], p[1], pointRadius)); }); }
}
function tracePolygon(ctx, it) { ctx.beginPath(); it.rings.forEach(function (r) { r.trace(ctx); ctx.closePath(); }); }
/** where an area effect lives: a polygon (clipped), or a box around a point / along a line */
function areaBoxes(it, pad) {
	if (it.kind === 'polygon') { return [{ x: it.box[0], y: it.box[1], w: it.box[2] - it.box[0], h: it.box[3] - it.box[1], clip: it }]; }
	if (it.kind === 'point') { return it.pts.map(function (p) { return { x: p[0] - pad, y: p[1] - pad, w: pad * 2, h: pad * 2, circle: [p[0], p[1], pad] }; }); }
	return [];
}
function clipTo(ctx, box) {
	if (box.clip) { tracePolygon(ctx, box.clip); ctx.clip('evenodd'); }
	else if (box.circle) { ctx.beginPath(); ctx.arc(box.circle[0], box.circle[1], box.circle[2], 0, TAU); ctx.clip(); }
}

/** particles that live inside a box as 0..1 fractions (they follow the area when the map moves) */
function particles(state, key, n, init) {
	var arr = state[key] || (state[key] = []);
	while (arr.length < n) { arr.push(init(arr.length)); }
	if (arr.length > n) { arr.length = n; }
	return arr;
}

/** jagged lightning bolt between two points (midpoint displacement) */
function bolt(x1, y1, x2, y2, rough, depth, out) {
	out = out || [x1, y1];
	if (depth <= 0) { out.push(x2, y2); return out; }
	var mx = (x1 + x2) / 2 + (Math.random() - 0.5) * rough, my = (y1 + y2) / 2 + (Math.random() - 0.5) * rough;
	bolt(x1, y1, mx, my, rough / 2, depth - 1, out);
	bolt(mx, my, x2, y2, rough / 2, depth - 1, out);
	return out;
}
function strokeXY(ctx, xy) { ctx.moveTo(xy[0], xy[1]); for (var i = 2; i < xy.length; i += 2) { ctx.lineTo(xy[i], xy[i + 1]); } }

// ------------------------------------------------------------------------------------------------- the animations

/**
 * Each animation: label, description, palette (default colours), colorBy ('speed' | 'size'), the fields it reads,
 * the geometries it draws, layerOpacity (the layer's own drawing under it) and draw(ctx, items, t, dt, o, env).
 */
var A = mxn.animations = {};

A.flow = {
	label: 'Flow', description: 'Glowing comets run along lines (traffic, migration, pipelines); around points, along polygon outlines.',
	palette: 'cool', colorBy: 'speed', fields: { speedField: 'speed of the comets', sizeField: 'tail length', colorField: 'colour' },
	geometries: ['line', 'polygon', 'point'], layerOpacity: 0.35,
	draw: function (ctx, items, t, dt, o, env) {
		var b = new Batch(), heads = [];
		items.forEach(function (it) {
			var v = (40 + 170 * it.sp) * o.speed, len0 = o.trail || (30 + 80 * it.sz), w = o.width || 2.2, k = ckey(it);
			eachPath(it, function (p) {
				if (p.len < 4) { return; }
				var n = Math.max(1, Math.min(14, Math.round(p.len / (o.spacing || 170)))), period = p.closed ? p.len : p.len + len0;
				for (var i = 0; i < n; i++) {
					var d = (t * v + (i / n + it.seed) * period) % period;
					tail(b, p, d, Math.min(len0, p.len * 0.8), k, 6, w);
					if (p.closed || d <= p.len) { p.at(d, tmp); heads.push(tmp[0], tmp[1], it); }
				}
			}, 10 + 16 * it.sz);
		});
		b.flush(ctx, tailStyle(6, 0.95));
		ctx.globalCompositeOperation = 'lighter';
		for (var i = 0; i < heads.length; i += 3) {
			ctx.beginPath(); ctx.arc(heads[i], heads[i + 1], (o.width || 2.2) * 1.6, 0, TAU);
			ctx.fillStyle = css(rgbOf(heads[i + 2]), 0.9); ctx.fill();
		}
	}
};

A.traffic = {
	label: 'Traffic', description: 'Dashes move along the roads at the speed of a field; slow red, fast green.',
	palette: 'traffic', colorBy: 'speed', fields: { speedField: 'speed (slow = red, fast = green)', sizeField: 'line width' },
	geometries: ['line', 'polygon', 'point'], layerOpacity: 0.3,
	draw: function (ctx, items, t, dt, o) {
		var groups = {};
		items.forEach(function (it) {
			var k = ckey(it) + '|' + Math.round(it.sp * 8) + '|' + Math.round(it.sz * 4);
			(groups[k] = groups[k] || []).push(it);
		});
		ctx.lineCap = 'round';
		Object.keys(groups).forEach(function (k) {
			var its = groups[k], it0 = its[0], v = (12 + 110 * it0.sp) * o.speed, w = (o.width || 3) * (0.8 + it0.sz * 0.8);
			ctx.beginPath();
			its.forEach(function (it) { eachPath(it, function (p) { p.trace(ctx); }, 9 + 6 * it.sz); });
			ctx.setLineDash([]); ctx.lineWidth = w + 2.5; ctx.strokeStyle = 'rgba(15,23,42,0.35)'; ctx.stroke();
			ctx.setLineDash([w * 2.6, w * 3.2]); ctx.lineDashOffset = -t * v; ctx.lineWidth = w; ctx.strokeStyle = css(rgbOf(it0), 0.95); ctx.stroke();
		});
		ctx.setLineDash([]);
	}
};

/** particles along lines, swirling around points, drifting across polygons: wind and currents */
function windDraw(cfg) {
	return function (ctx, items, t, dt, o, env) {
		var b = new Batch(), w = o.width || cfg.width, total = 0, dens = o.density * cfg.density;
		items.forEach(function (it) { if (it.kind === 'line') { it.paths.forEach(function (p) { total += p.len; }); } });
		var per = total > 0 ? Math.min(1 / (14 / dens), (cfg.max * dens) / total) : 0;   // particles per pixel of line
		items.forEach(function (it) {
			var v = (cfg.v0 + cfg.v1 * it.sp) * o.speed, k = ckey(it), st = it.state;
			if (it.kind === 'line') {
				it.paths.forEach(function (p, pi) {
					var n = Math.max(1, Math.round(p.len * per));
					for (var i = 0; i < n; i++) {
						var r = hash(it.idx * 131 + pi, i), vi = v * (0.65 + 0.7 * hash(i, it.idx + 7)), len = vi * cfg.trail * (o.trail ? o.trail / 30 : 1);
						var period = p.len + len, d = (r * period + t * vi) % period;
						tail(b, p, d, len, k, 4, w);
					}
				});
			}
			else if (it.kind === 'point') {
				it.pts.forEach(function (pt, pi) {
					var R = 18 + 70 * it.sz, n = Math.round(30 * dens * (0.5 + it.sz)), dir = it.lat >= 0 ? -1 : 1;
					var arr = particles(st, 'p' + pi, n, function (i) { return { r: 5 + R * hash(i, it.idx), a: hash(it.idx, i) * TAU }; });
					arr.forEach(function (q, i) {
						var om = v / Math.max(6, q.r);
						q.a += dir * om * dt; q.r -= dt * (4 + 6 * it.sp);
						if (q.r < 5) { q.r = R * (0.8 + 0.2 * Math.random()); q.a = Math.random() * TAU; }
						for (var s = 0; s < 3; s++) {
							var a1 = q.a - dir * om * 0.12 * (s + 1), a2 = q.a - dir * om * 0.12 * s;
							b.seg(k + '|' + (3 - s) + '|' + w, pt[0] + q.r * Math.cos(a1), pt[1] + q.r * Math.sin(a1), pt[0] + q.r * Math.cos(a2), pt[1] + q.r * Math.sin(a2));
						}
					});
				});
			}
			else {   // polygons: particles drift across in a direction
				var box = areaBoxes(it)[0], area = box.w * box.h;
				if (area < 9) { return; }
				var n2 = clamp(Math.round(area / 900 * dens), 4, 260), ang = ((o.direction !== undefined ? o.direction : (it.dir !== undefined ? it.dir : 90)) - 90) * Math.PI / 180;
				var vx = Math.cos(ang) * v, vy = Math.sin(ang) * v;
				var arr2 = particles(st, 'a', n2, function () { return { u: Math.random(), v: Math.random(), age: Math.random() * 3 }; });
				ctx.save(); clipTo(ctx, box);
				var b2 = new Batch();
				arr2.forEach(function (q) {
					q.u += vx * dt / box.w; q.v += vy * dt / box.h; q.age += dt;
					if (q.u < -0.05 || q.u > 1.05 || q.v < -0.05 || q.v > 1.05 || q.age > 4) { q.u = Math.random(); q.v = Math.random(); q.age = 0; }
					var x = box.x + q.u * box.w, y = box.y + q.v * box.h;
					for (var s = 0; s < 3; s++) { b2.seg(k + '|' + (3 - s) + '|' + w, x - vx * cfg.trail * (s + 1) / 3, y - vy * cfg.trail * (s + 1) / 3, x - vx * cfg.trail * s / 3, y - vy * cfg.trail * s / 3); }
				});
				b2.flush(ctx, tailStyle(3, 0.9));
				ctx.restore();
			}
		});
		b.flush(ctx, tailStyle(4, 0.95));
	};
}
A.wind = {
	label: 'Wind', description: 'Wind particles stream along the lines (streamlines), swirl around points (cyclones) and drift across areas.',
	palette: 'wind', colorBy: 'speed', fields: { speedField: 'wind speed (colour and pace)', sizeField: 'swirl size (points)' },
	geometries: ['line', 'point', 'polygon'], layerOpacity: 0,
	draw: windDraw({ v0: 25, v1: 150, trail: 0.42, width: 1.6, density: 1, max: 2600 })
};
A.currents = {
	label: 'Ocean currents', description: 'Slow, long particle trails in ocean colours (currents, rivers, any flow field).',
	palette: 'ocean', colorBy: 'speed', fields: { speedField: 'current speed', sizeField: 'swirl size (points)' },
	geometries: ['line', 'point', 'polygon'], layerOpacity: 0,
	draw: windDraw({ v0: 10, v1: 60, trail: 1.1, width: 1.3, density: 0.8, max: 2200 })
};

A.waves = {
	label: 'Waves', description: 'Moving swell: lines become travelling waves (height from a field), areas fill with moving crests, points send out rings.',
	palette: 'ocean', colorBy: 'size', fields: { sizeField: 'wave height', speedField: 'wave speed / period' },
	geometries: ['line', 'polygon', 'point'], layerOpacity: 0.25,
	draw: function (ctx, items, t, dt, o) {
		ctx.lineJoin = 'round'; ctx.lineCap = 'round';
		items.forEach(function (it) {
			var rgb = rgbOf(it), A0 = 2 + 9 * it.sz, lam = 24 + 34 * it.sz, om = TAU * (0.35 + 0.8 * it.sp) * o.speed, w = o.width || 2;
			var wavy = function (p, phase, amp) {
				ctx.beginPath();
				for (var d = 0; d <= p.len; d += 4) {
					p.at(d, tmp);
					var off = amp * Math.sin(TAU * d / lam - t * om + phase);
					var x = tmp[0] - tmp[3] * off, y = tmp[1] + tmp[2] * off;
					if (d === 0) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); }
				}
			};
			if (it.kind === 'line') {
				it.paths.forEach(function (p) {
					if (p.len < 6) { return; }
					wavy(p, Math.PI, A0 * 0.7); ctx.strokeStyle = css(rgb, 0.4); ctx.lineWidth = w; ctx.stroke();
					wavy(p, 0, A0); ctx.strokeStyle = css(rgb, 0.95); ctx.lineWidth = w; ctx.stroke();
					ctx.fillStyle = 'rgba(255,255,255,0.9)';
					// foam on the crests
					for (var d = ((t * om / TAU * lam) % lam) + lam / 4; d < p.len; d += lam) {
						p.at(d, tmp); ctx.beginPath(); ctx.arc(tmp[0] - tmp[3] * A0, tmp[1] + tmp[2] * A0, 1.2 + it.sz * 1.4, 0, TAU); ctx.fill();
					}
				});
			}
			else if (it.kind === 'polygon') {
				var box = areaBoxes(it)[0];
				if (box.w * box.h < 16) { return; }
				var ang = ((o.direction !== undefined ? o.direction : (it.dir !== undefined ? it.dir : 70)) - 90) * Math.PI / 180;
				var ux = Math.cos(ang), uy = Math.sin(ang), cx = box.x + box.w / 2, cy = box.y + box.h / 2, R = Math.sqrt(box.w * box.w + box.h * box.h) / 2, S = 24 + 18 * it.sz;
				var shift = (t * (10 + 30 * it.sp) * o.speed) % S;
				ctx.save(); clipTo(ctx, box);
				ctx.beginPath();
				for (var s = -R - S + shift; s < R; s += S) {
					for (var q = -R; q <= R; q += 6) {
						var off = A0 * 0.6 * Math.sin(TAU * q / lam + s * 0.15);
						var x = cx + ux * (s + off) - uy * q, y = cy + uy * (s + off) + ux * q;
						if (q === -R) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); }
					}
				}
				ctx.strokeStyle = css(rgb, 0.5); ctx.lineWidth = 1 + it.sz * 0.8; ctx.stroke();
				ctx.restore();
			}
			else {
				it.pts.forEach(function (pt) {
					for (var k = 0; k < 4; k++) {
						var ph = ((t * (0.25 + 0.5 * it.sp) * o.speed + k / 4 + it.seed) % 1), r = 4 + ph * (20 + 60 * it.sz);
						ctx.beginPath(); ctx.arc(pt[0], pt[1], r, 0, TAU);
						ctx.strokeStyle = css(rgb, (1 - ph) * 0.9); ctx.lineWidth = 1 + 2 * (1 - ph); ctx.stroke();
					}
				});
			}
		});
	}
};

A.ripple = {
	label: 'Ripple', description: 'Rings spread from each point (earthquakes, alerts), along a line from vertex to vertex, out of each polygon.',
	palette: 'heat', colorBy: 'size', fields: { sizeField: 'ring size (magnitude)', speedField: 'ring frequency' },
	geometries: ['point', 'line', 'polygon'], layerOpacity: 1,
	draw: function (ctx, items, t, dt, o) {
		var b = new Batch(), centres = [];
		var ring = function (it, x, y, ph, R) {
			var r = 3 + ph * R, lvl = Math.max(1, Math.round((1 - ph) * 8));
			b.seg(ckey(it) + '|' + lvl + '|' + Math.max(1, Math.round((1 - ph) * 3 + 1)), x, y, r, 0);
		};
		items.forEach(function (it) {
			var P = 2.4 / ((0.45 + 1.1 * it.sp) * o.speed), R = 10 + 70 * it.sz;
			if (it.kind === 'point') {
				it.pts.forEach(function (pt) {
					for (var k = 0; k < 3; k++) { ring(it, pt[0], pt[1], (t / P + k / 3 + it.seed) % 1, R); }
					centres.push(pt[0], pt[1], it);
				});
			}
			else if (it.kind === 'line') {
				it.paths.forEach(function (p) {
					var n = Math.max(2, Math.min(40, Math.round(p.len / 45)));
					for (var i = 0; i <= n; i++) { p.at(p.len * i / n, tmp); ring(it, tmp[0], tmp[1], ((t / P - i * 0.09 + it.seed) % 1 + 1) % 1, R * 0.5); }
				});
			}
			else {
				var c = it.centre;
				for (var k2 = 0; k2 < 2; k2++) {
					var ph = (t / P + k2 / 2 + it.seed) % 1, s = 1 + ph * 0.45;
					ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(s, s); ctx.translate(-c[0], -c[1]);
					tracePolygon(ctx, it); ctx.restore();
					ctx.strokeStyle = css(rgbOf(it), (1 - ph) * 0.85); ctx.lineWidth = 2; ctx.stroke();
				}
			}
		});
		// rings: stored as (x, y, r, 0) "segments"
		b.keys.forEach(function (key) {
			var s = b.g[key], p = key.split('|'), c = p[0].split(':');
			ctx.beginPath();
			for (var j = 0; j < s.length; j += 4) { ctx.moveTo(s[j] + s[j + 2], s[j + 1]); ctx.arc(s[j], s[j + 1], s[j + 2], 0, TAU); }
			ctx.strokeStyle = css(c[0] === '#' ? hexRgb(c[1]) : rampOf(c[0])[+c[1]], Math.pow(+p[1] / 8, 1.4)); ctx.lineWidth = +p[2]; ctx.stroke();
		});
		for (var i = 0; i < centres.length; i += 3) {
			ctx.beginPath(); ctx.arc(centres[i], centres[i + 1], 3 + 3 * centres[i + 2].sz, 0, TAU); ctx.fillStyle = css(rgbOf(centres[i + 2]), 0.95); ctx.fill();
		}
	}
};

A.lightning = {
	label: 'Thunderstorm', description: 'Lightning strikes the points, crawls along the lines and flashes inside storm cells; the rate follows a field.',
	palette: 'storm', colorBy: 'size', fields: { speedField: 'strike rate', sizeField: 'flash size' },
	geometries: ['polygon', 'point', 'line'], layerOpacity: 1,
	draw: function (ctx, items, t, dt, o, env) {
		var live = env.state.bolts = (env.state.bolts || []).filter(function (x) { return t - x.t0 < x.dur; });
		items.forEach(function (it) {
			var rate = (0.12 + 1.6 * it.sp) * o.speed;
			if (live.length < 60 && Math.random() < rate * dt) { live.push({ it: it, t0: t, dur: 0.18 + Math.random() * 0.3, seed: Math.random(), branch: Math.random() < 0.6 }); }
		});
		ctx.lineCap = 'round'; ctx.lineJoin = 'round';
		live.forEach(function (x) {
			var it = x.it, age = (t - x.t0) / x.dur, a = (1 - age) * (0.55 + 0.45 * Math.abs(Math.sin(age * 40)));
			if (it.sx === undefined && !it.pts && !it.paths && !it.rings) { return; }
			var rgb = rgbOf(it), xy = null, flash = null;
			if (it.kind === 'point' && it.pts.length) {
				var pt = it.pts[Math.floor(x.seed * it.pts.length)], h = 70 + 70 * it.sz;
				if (!x.shape) { x.shape = bolt(0, -h, 0, 0, h * 0.35, 5); x.dx = (Math.random() - 0.5) * 40; }
				xy = x.shape.map(function (v, i) { return i % 2 ? pt[1] + v : pt[0] + v + (x.dx * (1 + v / h)); });
				flash = [pt[0], pt[1], 18 + 40 * it.sz];
			}
			else if (it.kind === 'line' && it.paths.length) {
				var p = it.paths[Math.floor(x.seed * it.paths.length)];
				if (!x.offs) { x.d0 = Math.random() * p.len; x.L = 60 + Math.random() * 120; x.offs = []; for (var i = 0; i < 16; i++) { x.offs.push((Math.random() - 0.5) * 12); } }
				xy = [];
				for (var j = 0; j < 16; j++) { p.at(x.d0 + x.L * j / 15, tmp); xy.push(tmp[0] - tmp[3] * x.offs[j], tmp[1] + tmp[2] * x.offs[j]); }
			}
			else if (it.kind === 'polygon') {
				var bx = areaBoxes(it)[0];
				if (!x.uv) { x.uv = [Math.random(), Math.random() * 0.5, Math.random(), 0.5 + Math.random() * 0.5]; }
				var x1 = bx.x + x.uv[0] * bx.w, y1 = bx.y + x.uv[1] * bx.h, x2 = bx.x + x.uv[2] * bx.w, y2 = bx.y + x.uv[3] * bx.h;
				if (!x.shape) { x.shape = bolt(0, 0, 1, 1, 0.3, 5); }
				xy = x.shape.map(function (v, i) { return i % 2 ? y1 + (y2 - y1) * v : x1 + (x2 - x1) * v; });
				ctx.save(); tracePolygon(ctx, it); ctx.fillStyle = css(rgb, 0.28 * a); ctx.fill('evenodd'); ctx.restore();
				flash = [x2, y2, 14 + 30 * it.sz];
			}
			if (!xy) { return; }
			ctx.globalCompositeOperation = 'lighter';
			if (flash) {
				var g = ctx.createRadialGradient(flash[0], flash[1], 0, flash[0], flash[1], flash[2]);
				g.addColorStop(0, css(rgb, 0.8 * a)); g.addColorStop(1, css(rgb, 0));
				ctx.fillStyle = g; ctx.beginPath(); ctx.arc(flash[0], flash[1], flash[2], 0, TAU); ctx.fill();
			}
			ctx.beginPath(); strokeXY(ctx, xy);
			ctx.strokeStyle = css(rgb, 0.45 * a); ctx.lineWidth = 6; ctx.stroke();
			ctx.strokeStyle = 'rgba(255,255,255,' + a + ')'; ctx.lineWidth = 1.6; ctx.stroke();
			ctx.globalCompositeOperation = 'source-over';
		});
	}
};

/** falling particles inside polygons, around points and along lines: rain and snow */
function precipitation(cfg) {
	return function (ctx, items, t, dt, o) {
		var dens = o.density;
		var drawBox = function (it, box, key) {
			var area = box.w * box.h;
			if (area < 16) { return; }
			var n = clamp(Math.round(area / cfg.area * dens * (0.35 + it.sz)), 3, cfg.max);
			var slant = Math.tan(((o.direction !== undefined ? o.direction : 180) - 180) * Math.PI / 180) * 0.35;
			var vy = (cfg.v0 + cfg.v1 * it.sp) * o.speed;
			var arr = particles(it.state, key, n, function (i) { return { u: hash(i, it.idx * 3 + 1), v: hash(it.idx, i * 7 + 3), ph: hash(i, 99) * TAU }; });
			ctx.save(); clipTo(ctx, box);
			ctx.beginPath();
			arr.forEach(function (q) {
				q.v += vy * dt / box.h; q.u += (slant * vy + (cfg.sway ? Math.sin(t * 1.7 + q.ph) * cfg.sway : 0)) * dt / box.w;
				if (q.v > 1.02) { q.v -= 1.04; q.u = Math.random(); }
				if (q.u > 1) { q.u -= 1; } else if (q.u < 0) { q.u += 1; }
				var x = box.x + q.u * box.w, y = box.y + q.v * box.h;
				if (cfg.flake) { ctx.moveTo(x + cfg.flake, y); ctx.arc(x, y, cfg.flake * (0.7 + 0.6 * hash(q.ph * 1000 | 0, 1)), 0, TAU); }
				else { ctx.moveTo(x, y); ctx.lineTo(x - slant * cfg.len, y - cfg.len); }
			});
			if (cfg.flake) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill(); ctx.strokeStyle = 'rgba(15,23,42,0.35)'; ctx.lineWidth = 0.7; ctx.stroke(); }
			else { ctx.strokeStyle = css(rgbOf(it), 0.75); ctx.lineWidth = o.width || 1.2; ctx.stroke(); }
			ctx.restore();
		};
		items.forEach(function (it) {
			if (it.kind === 'line') {
				// a band along the line: particles fall from it
				var band = 12 + 24 * it.sz, rgb = rgbOf(it);
				ctx.beginPath();
				it.paths.forEach(function (p, pi) {
					var n = clamp(Math.round(p.len / cfg.lineGap * dens * (0.4 + it.sz)), 2, cfg.max);
					var arr = particles(it.state, 'l' + pi, n, function (i) { return { d: hash(i, it.idx) * p.len, off: (hash(it.idx, i) - 0.5) * band, f: hash(i, 5) }; });
					var life = band * 2 / ((cfg.v0 + cfg.v1 * it.sp) * o.speed);
					arr.forEach(function (q) {
						q.f += dt / life;
						if (q.f > 1) { q.f -= 1; q.d = Math.random() * p.len; q.off = (Math.random() - 0.5) * band; }
						p.at(q.d, tmp);
						var x = tmp[0] - tmp[3] * q.off, y = tmp[1] + tmp[2] * q.off - band + q.f * band * 2;
						if (cfg.flake) { ctx.moveTo(x + cfg.flake, y); ctx.arc(x + Math.sin(t * 2 + q.d) * 3, y, cfg.flake, 0, TAU); }
						else { ctx.moveTo(x, y); ctx.lineTo(x, y - cfg.len); }
					});
				});
				if (cfg.flake) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill(); ctx.strokeStyle = 'rgba(15,23,42,0.35)'; ctx.lineWidth = 0.7; ctx.stroke(); }
				else { ctx.strokeStyle = css(rgb, 0.75); ctx.lineWidth = o.width || 1.2; ctx.stroke(); }
				return;
			}
			areaBoxes(it, 16 + 46 * it.sz).forEach(function (box, bi) { drawBox(it, box, 'b' + bi); });
		});
	};
}
A.rain = {
	label: 'Rain', description: 'Rain falls inside the areas, around the points and along the lines; the rate follows a field.',
	palette: 'rain', colorBy: 'size', fields: { sizeField: 'rain rate (density)', speedField: 'fall speed' },
	geometries: ['polygon', 'point', 'line'], layerOpacity: 0.6,
	draw: precipitation({ v0: 260, v1: 260, area: 160, max: 700, len: 9, lineGap: 9 })
};
A.snow = {
	label: 'Snow', description: 'Snowflakes drift down inside the areas, around the points and along the lines.',
	palette: 'ice', colorBy: 'size', fields: { sizeField: 'snowfall (density)', speedField: 'fall speed' },
	geometries: ['polygon', 'point', 'line'], layerOpacity: 0.6,
	draw: precipitation({ v0: 18, v1: 30, area: 260, max: 500, flake: 1.8, sway: 14, lineGap: 14 })
};

A.fire = {
	label: 'Fire', description: 'Flames rise from the points, burn along the lines (fire fronts) and around the polygons (perimeters).',
	palette: 'fire', colorBy: 'size', fields: { sizeField: 'fire intensity (flame height)', speedField: 'flicker' },
	geometries: ['polygon', 'point', 'line'], layerOpacity: 0.55,
	draw: function (ctx, items, t, dt, o) {
		var fire = rampOf('fire'), flames = [];
		var emit = function (it, key, x, y, n, H) {
			var arr = particles(it.state, key, n, function (i) { return { f: hash(i, it.idx + key.length), dx: (hash(it.idx, i) - 0.5) * 10, life: 0.5 + hash(i, 3) * 0.7 }; });
			arr.forEach(function (q) {
				q.f += dt * o.speed * (0.8 + it.sp) / q.life;
				if (q.f > 1) { q.f -= 1; q.dx = (Math.random() - 0.5) * 10; }
				flames.push(x + q.dx * (1 - q.f) + Math.sin(t * 9 + q.dx) * 1.5 * q.f, y - q.f * H, (1 - q.f) * (2.5 + H / 9), q.f);
			});
		};
		items.forEach(function (it) {
			var H = 14 + 42 * it.sz;
			if (it.kind === 'point') { it.pts.forEach(function (p, i) { emit(it, 'p' + i, p[0], p[1], Math.round(14 + 16 * it.sz), H); }); }
			else {
				var paths = it.kind === 'line' ? it.paths : it.rings;
				if (it.kind === 'polygon') {
					tracePolygon(ctx, it);
					ctx.fillStyle = css(fire[bucket(0.6)], 0.12 + 0.08 * Math.sin(t * 7 + it.seed * 10)); ctx.fill('evenodd');
				}
				paths.forEach(function (p, pi) {
					var gap = 16, n = Math.min(80, Math.floor(p.len / gap));
					for (var i = 0; i < n; i++) { p.at((i + 0.5) * p.len / n, tmp); emit(it, 'q' + pi + ':' + i, tmp[0], tmp[1], 4, H * 0.7); }
				});
			}
		});
		ctx.globalCompositeOperation = 'lighter';
		for (var i = 0; i < flames.length; i += 4) {
			var f = flames[i + 3], c = fire[bucket(f)];
			ctx.beginPath(); ctx.arc(flames[i], flames[i + 1], Math.max(0.5, flames[i + 2]), 0, TAU);
			ctx.fillStyle = css(c, 0.55 * (1 - f * 0.7)); ctx.fill();
		}
		ctx.globalCompositeOperation = 'source-over';
	}
};

A.pulse = {
	label: 'Pulse', description: 'The features breathe: lines glow, points pulse, polygons fade in and out (alerts, live status).',
	palette: 'cool', colorBy: 'size', fields: { speedField: 'pulse rate', sizeField: 'glow size', colorField: 'colour' },
	geometries: ['point', 'line', 'polygon'], layerOpacity: 0.6,
	draw: function (ctx, items, t, dt, o) {
		ctx.lineCap = 'round'; ctx.lineJoin = 'round';
		items.forEach(function (it) {
			var s = (Math.sin(t * TAU * (0.4 + 0.9 * it.sp) * o.speed + it.seed * TAU) + 1) / 2, rgb = rgbOf(it), w = o.width || 3;
			if (it.kind === 'line') {
				ctx.beginPath(); it.paths.forEach(function (p) { p.trace(ctx); });
				ctx.globalCompositeOperation = 'lighter';
				ctx.strokeStyle = css(rgb, 0.18 + 0.3 * s); ctx.lineWidth = w * (2.5 + 3 * s * (0.5 + it.sz)); ctx.stroke();
				ctx.globalCompositeOperation = 'source-over';
				ctx.strokeStyle = css(rgb, 0.95); ctx.lineWidth = w; ctx.stroke();
			}
			else if (it.kind === 'polygon') {
				tracePolygon(ctx, it); ctx.fillStyle = css(rgb, 0.08 + 0.35 * s); ctx.fill('evenodd');
				ctx.strokeStyle = css(rgb, 0.5 + 0.5 * s); ctx.lineWidth = 1.5 + 2 * s; ctx.stroke();
			}
			else {
				it.pts.forEach(function (p) {
					var r = 5 + (8 + 18 * it.sz) * s;
					var g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 1.8);
					g.addColorStop(0, css(rgb, 0.75)); g.addColorStop(1, css(rgb, 0));
					ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], r * 1.8, 0, TAU); ctx.fill();
					ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, TAU); ctx.fillStyle = css(rgb, 1); ctx.fill();
				});
			}
		});
	}
};

/** spiral cloud bands of a tropical cyclone, radius R px, rotating */
function cyclone(ctx, x, y, R, angle, rgb, strength) {
	var g = ctx.createRadialGradient(x, y, R * 0.08, x, y, R);
	g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.35, css(rgb, 0.28)); g.addColorStop(1, css(rgb, 0));
	ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
	ctx.lineCap = 'round';
	for (var arm = 0; arm < 4; arm++) {
		var a0 = angle + arm * TAU / 4;
		for (var s = 0; s < 10; s++) {
			var r1 = R * (0.12 + 0.088 * s), r2 = R * (0.12 + 0.088 * (s + 1));
			var b1 = a0 - Math.log(r1 / (R * 0.12)) * 1.9, b2 = a0 - Math.log(r2 / (R * 0.12)) * 1.9;
			ctx.beginPath(); ctx.moveTo(x + r1 * Math.cos(b1), y + r1 * Math.sin(b1)); ctx.lineTo(x + r2 * Math.cos(b2), y + r2 * Math.sin(b2));
			ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * (1 - s / 10)) + ')'; ctx.lineWidth = (R * 0.11) * (1 - s / 12) * (0.6 + 0.4 * strength); ctx.stroke();
		}
	}
	ctx.beginPath(); ctx.arc(x, y, Math.max(2, R * 0.07), 0, TAU); ctx.fillStyle = 'rgba(15,23,42,0.75)'; ctx.fill();
}
A.hurricane = {
	label: 'Hurricane', description: 'Rotating spiral cloud bands on the points (storms now), travelling along the lines (tracks), on each polygon.',
	palette: 'storm', colorBy: 'speed', fields: { sizeField: 'storm size', speedField: 'wind speed (rotation, colour)' },
	geometries: ['point', 'line', 'polygon'], layerOpacity: 0.5,
	draw: function (ctx, items, t, dt, o) {
		items.forEach(function (it) {
			var rgb = rgbOf(it), dir = it.lat >= 0 ? -1 : 1, ang = dir * t * (0.6 + 2.2 * it.sp) * o.speed + it.seed * TAU;
			if (it.kind === 'point') { it.pts.forEach(function (p) { cyclone(ctx, p[0], p[1], 22 + 80 * it.sz, ang, rgb, it.sp); }); }
			else if (it.kind === 'line') {
				it.paths.forEach(function (p) {
					ctx.beginPath(); p.trace(ctx); ctx.setLineDash([6, 6]); ctx.strokeStyle = css(rgb, 0.8); ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
					var d = (t * (25 + 40 * it.sp) * o.speed + it.seed * p.len) % (p.len || 1);
					p.at(d, tmp); cyclone(ctx, tmp[0], tmp[1], 14 + 34 * it.sz, ang, rgb, it.sp);
				});
			}
			else { var c = it.centre, R = Math.min(it.box[2] - it.box[0], it.box[3] - it.box[1]) / 2; if (R > 6) { cyclone(ctx, c[0], c[1], R, ang, rgb, it.sp); } }
		});
	}
};

A.arcs = {
	label: 'Flow arcs', description: 'Origin to destination: each line becomes an arc (lifted in 3D when the map is tilted) with particles flying along it.',
	palette: 'cool', colorBy: 'size', fields: { sizeField: 'volume (width)', speedField: 'speed', colorField: 'colour' },
	geometries: ['line'], fallback: 'ripple', layerOpacity: 0.1,
	draw: function (ctx, items, t, dt, o, env) {
		var lift = 0.18 + 0.5 * clamp(env.pitch / 60, 0, 1), b = new Batch(), heads = [];
		items.forEach(function (it) {
			it.paths.forEach(function (p, pi) {
				var xy = p.xy, ax = xy[0], ay = xy[1], bx = xy[xy.length - 2], by = xy[xy.length - 1], dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy);
				if (L < 6) { return; }
				var cx = (ax + bx) / 2 - dy * 0.18, cy = (ay + by) / 2 + dx * 0.18 - L * lift;
				var arc = [];
				for (var i = 0; i <= 32; i++) { var u = i / 32, v = 1 - u; arc.push(v * v * ax + 2 * v * u * cx + u * u * bx, v * v * ay + 2 * v * u * cy + u * u * by); }
				var path = new Path(arc, false), w = (o.width || 1.5) * (0.6 + 2 * it.sz), k = ckey(it);
				ctx.beginPath(); path.trace(ctx); ctx.strokeStyle = css(rgbOf(it), 0.28); ctx.lineWidth = w; ctx.stroke();
				var n = Math.max(1, Math.round(path.len / 140)), v0 = (60 + 160 * it.sp) * o.speed, len = Math.min(70, path.len * 0.3);
				for (var j = 0; j < n; j++) {
					var d = (t * v0 + (j / n + hash(it.idx, pi)) * (path.len + len)) % (path.len + len);
					tail(b, path, d, len, k, 6, w + 0.8);
					if (d <= path.len) { path.at(d, tmp); heads.push(tmp[0], tmp[1], it, w); }
				}
			});
		});
		b.flush(ctx, tailStyle(6, 1));
		ctx.globalCompositeOperation = 'lighter';
		for (var i = 0; i < heads.length; i += 4) { ctx.beginPath(); ctx.arc(heads[i], heads[i + 1], heads[i + 3] + 1.4, 0, TAU); ctx.fillStyle = css(rgbOf(heads[i + 2]), 0.95); ctx.fill(); }
		ctx.globalCompositeOperation = 'source-over';
	}
};

A.columns = {
	label: '3D columns', description: 'A 3D column rises on each point (or polygon centre), as tall as a field, growing in and gently pulsing.',
	palette: 'cool', colorBy: 'size', fields: { sizeField: 'column height', speedField: 'pulse rate', colorField: 'colour' },
	geometries: ['point', 'polygon', 'line'], layerOpacity: 0.4,
	draw: function (ctx, items, t, dt, o, env) {
		var bars = [];
		items.forEach(function (it) {
			var pts = it.kind === 'point' ? it.pts : [it.centre];
			pts.forEach(function (p) { if (p) { bars.push([p[0], p[1], it]); } });
		});
		bars.sort(function (a, b) { return a[1] - b[1]; });
		var grow = 1 - Math.pow(1 - clamp(t / 1.6, 0, 1), 3), tilt = 0.45 + 0.4 * clamp(env.pitch / 60, 0, 1);
		bars.forEach(function (bar) {
			var it = bar[2], x = bar[0], y = bar[1], rgb = rgbOf(it), w = (o.width || 7) * (0.8 + 0.5 * it.sz);
			var H = (8 + 130 * it.sz) * grow * (1 + 0.06 * Math.sin(t * TAU * (0.3 + 0.6 * it.sp) * o.speed + it.seed * TAU)) * tilt * 1.6, d = w * 0.55;
			var shade = function (f) { return css(rgb.map(function (c) { return Math.round(c * f); }), 0.95); };
			ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x, y + d); ctx.lineTo(x, y + d - H); ctx.lineTo(x - w, y - H); ctx.closePath(); ctx.fillStyle = shade(0.72); ctx.fill();
			ctx.beginPath(); ctx.moveTo(x, y + d); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y - H); ctx.lineTo(x, y + d - H); ctx.closePath(); ctx.fillStyle = shade(0.52); ctx.fill();
			ctx.beginPath(); ctx.moveTo(x - w, y - H); ctx.lineTo(x, y + d - H); ctx.lineTo(x + w, y - H); ctx.lineTo(x, y - d - H); ctx.closePath(); ctx.fillStyle = shade(1.15 > 1 ? 1 : 1.15); ctx.fill();
			ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.7; ctx.stroke();
		});
	}
};

A.march = {
	label: 'Marching ants', description: 'Black and white dashes march along lines and outlines (selections, boundaries, works in progress).',
	palette: 'mono', colorBy: 'size', fields: { speedField: 'speed' },
	geometries: ['line', 'polygon', 'point'], layerOpacity: 1,
	draw: function (ctx, items, t, dt, o) {
		ctx.beginPath();
		items.forEach(function (it) { eachPath(it, function (p) { p.trace(ctx); }, 9 + 6 * it.sz); });
		ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = (o.width || 2) + 1; ctx.stroke();
		ctx.setLineDash([6, 6]); ctx.lineDashOffset = -t * 24 * o.speed; ctx.strokeStyle = 'rgba(17,24,39,0.95)'; ctx.lineWidth = o.width || 2; ctx.stroke();
		ctx.setLineDash([]);
	}
};

// ------------------------------------------------------------------------------------------------- projection

/**
 * screen projection for this frame: an affine map from Web Mercator (exact for north-up and rotated 2D maps, 3 engine
 * calls per frame) checked against a 4th point; tilted and 3D views project every vertex with the engine.
 */
function projector(ms, w, h) {
	var c = ms.getCenter(), z = ms.getZoom ? Number(ms.getZoom()) || 3 : 3;
	if (!c || !isFinite(c.lat)) { return null; }
	var mx0 = mxn.util.mercX(c.lon), my0 = mxn.util.mercY(c.lat), d = Math.pow(2, -z) * 0.25;
	var ll = function (mx, my) { return { lon: mx * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180 / Math.PI }; };
	var P = function (lat, lon) { var q = ms.latLonToPixel(lat, lon); return q && isFinite(q.x) ? q : null; };
	var a = P(c.lat, c.lon), bq = ll(mx0 + d, my0), cq = ll(mx0, my0 + d), b = P(bq.lat, bq.lon), cc = P(cq.lat, cq.lon);
	var pitch = ms.invoker.has('getPitch') ? (Number(ms.invoker.go('getPitch', [])) || 0) : 0;
	var per = !a || !b || !cc;
	var ax, ay, bx, by;
	if (!per) {
		ax = (b.x - a.x) / d; ay = (b.y - a.y) / d; bx = (cc.x - a.x) / d; by = (cc.y - a.y) / d;
		// a far point tells whether the view is flat: tilted maps and globes need the engine for every vertex
		var spanX = w / (Math.abs(ax) + Math.abs(bx) || 1) * 0.42, spanY = h / (Math.abs(ay) + Math.abs(by) || 1) * 0.42, fq = ll(mx0 + spanX, my0 + spanY), f = P(fq.lat, fq.lon);
		var ex = a.x + ax * spanX + bx * spanY, ey = a.y + ay * spanX + by * spanY;
		per = !f || Math.abs(f.x - ex) + Math.abs(f.y - ey) > 1.5;
	}
	var sig;
	if (per) {
		var q = function (o) { return o ? [o.x, o.y] : [0, 0]; };
		sig = 'p' + q(a).concat(q(b), q(cc), [z, pitch]).map(function (v) { return Math.round(v * 4) / 4; }).join(',');
		return { per: true, sig: sig, pitch: pitch, lon0: c.lon, xy: function (lon, lat) { var q = P(lat, lon); return q ? [q.x, q.y] : null; } };
	}
	sig = 'a' + [a.x, a.y, ax, ay, bx, by].map(function (v) { return Math.round(v * 8) / 8; }).join(',');
	// a north-up view wider than the world shows copies of it: draw the animation on each copy too
	var copies = [0];
	if (Math.abs(ay) < 1e-6 && Math.abs(bx) < 1e-6 && ax > 0 && ax < w * 2) {
		for (var k = 1; k <= 3; k++) {
			if (a.x - ax * (k - 0.5) > 0) { copies.push(-ax * k); }
			if (a.x + ax * (k - 0.5) < w) { copies.push(ax * k); }
		}
	}
	return { per: false, sig: sig, pitch: pitch, copies: copies, lon0: c.lon, xy: function (lon, lat, raw) {
		var dx = mxn.util.mercX(lon) - mx0, dy = mxn.util.mercY(lat) - my0;
		if (!raw) { if (dx > 0.5) { dx -= 1; } else if (dx < -0.5) { dx += 1; } }
		return [a.x + ax * dx + bx * dy, a.y + ay * dx + by * dy];
	} };
}

// ------------------------------------------------------------------------------------------------- features -> items

function range(feats, field) {
	var lo = Infinity, hi = -Infinity;
	feats.forEach(function (f) { var v = Number(f.properties && f.properties[field]); if (isFinite(v)) { if (v < lo) { lo = v; } if (v > hi) { hi = v; } } });
	return isFinite(lo) ? [lo, hi] : null;
}
function norm(v, r) { v = Number(v); return r && isFinite(v) ? (r[1] > r[0] ? clamp((v - r[0]) / (r[1] - r[0]), 0, 1) : 0.5) : 0.5; }

/** the layer's features as animation items: kind, lon/lat parts, normalised speed / size, colour */
function itemsOf(feats, def, o) {
	var sr = o.speedField ? (o.speedRange || range(feats, o.speedField)) : null, zr = o.sizeField ? (o.sizeRange || range(feats, o.sizeField)) : null;
	var cats = null, cr = null;
	if (o.colorField) {
		cr = range(feats, o.colorField);
		if (!cr || feats.some(function (f) { var v = f.properties && f.properties[o.colorField]; return v !== null && v !== undefined && typeof v !== 'number' && !isFinite(Number(v)); })) {
			cats = {}; cr = null;
			feats.forEach(function (f) { var v = String(f.properties ? f.properties[o.colorField] : ''); if (!(v in cats)) { cats[v] = Object.keys(cats).length; } });
		}
	}
	var pal = o.palette || def.palette, catColors = o.colors || mxn.ramps.categorical;
	var out = [];
	feats.forEach(function (f, idx) {
		var g = f.geometry;
		if (!g || !g.type) { return; }
		var kind = /Point/.test(g.type) ? 'point' : /LineString/.test(g.type) ? 'line' : /Polygon/.test(g.type) ? 'polygon' : null;
		if (!kind) { return; }
		var p = f.properties || {}, it = { f: f, idx: idx, kind: kind, seed: hash(idx, 17), state: {} };
		it.sp = norm(p[o.speedField], sr);
		it.sz = norm(p[o.sizeField], zr);
		if (o.directionField && isFinite(Number(p[o.directionField]))) { it.dir = Number(p[o.directionField]); }
		if (o.color) { it.hex = o.color; }
		else if (cats) { it.hex = catColors[cats[String(p[o.colorField])] % catColors.length]; }
		else { it.pal = pal; it.cb = bucket(cr ? norm(p[o.colorField], cr) : (def.colorBy === 'size' ? it.sz : it.sp)); }
		if (pal === 'mono' && !it.hex) { it.hex = '#ffffff'; }
		var c = g.coordinates;
		// lines and rings without jumps at the antimeridian (lon 179 -> -179 continues as 181)
		var unwrap = function (path) {
			var out = [], prev = null;
			path.forEach(function (q) { var lon = q[0]; if (prev !== null) { while (lon - prev > 180) { lon -= 360; } while (prev - lon > 180) { lon += 360; } } out.push([lon, q[1]]); prev = lon; });
			return out;
		};
		it.ll = kind === 'point' ? (g.type === 'Point' ? [c] : c)
			: kind === 'line' ? (g.type === 'LineString' ? [c] : c).map(unwrap)
			: (g.type === 'Polygon' ? [c] : c).map(function (poly) { return poly.map(unwrap); });
		var first = mxn.geo.vertices(g)[0] || [0, 0];
		it.lat = first[1];
		out.push(it);
	});
	return out;
}

/** screen geometry of an item for this frame's projector */
function project(it, pr, w, h) {
	var m = 80, box = [Infinity, Infinity, -Infinity, -Infinity];
	var grow = function (x, y) { if (x < box[0]) { box[0] = x; } if (y < box[1]) { box[1] = y; } if (x > box[2]) { box[2] = x; } if (y > box[3]) { box[3] = y; } };
	var toPaths = function (coords, closed) {
		var paths = [], cur = [];
		var flush = function () { if (cur.length >= 4) { paths.push(new Path(cur, closed)); } cur = []; };
		// the whole line on the copy of the world nearest the view (lines are unwrapped across the antimeridian)
		var shift = coords.length ? Math.round((pr.lon0 - coords[0][0]) / 360) * 360 : 0;
		for (var i = 0; i < coords.length; i++) {
			var q = pr.xy(coords[i][0] + shift, coords[i][1], true);
			if (!q) { flush(); continue; }
			cur.push(q[0], q[1]); grow(q[0], q[1]);
		}
		flush();
		return paths;
	};
	if (it.kind === 'point') {
		it.pts = [];
		it.ll.forEach(function (c) { var q = pr.xy(c[0], c[1]); if (q) { it.pts.push(q); grow(q[0], q[1]); } });
	}
	else if (it.kind === 'line') {
		it.paths = [];
		it.ll.forEach(function (line) { it.paths = it.paths.concat(toPaths(line, false)); });
	}
	else {
		it.rings = [];
		it.ll.forEach(function (poly) { poly.forEach(function (ring) { it.rings = it.rings.concat(toPaths(ring, true)); }); });
	}
	it.box = box;
	it.centre = isFinite(box[0]) ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] : null;
	if (it.kind === 'polygon' && it.rings.length) {
		// a better centre for polygons: the average of the outer ring's vertices
		var xy = it.rings[0].xy, sx = 0, sy = 0, n = xy.length / 2;
		for (var i = 0; i < xy.length; i += 2) { sx += xy[i]; sy += xy[i + 1]; }
		it.centre = [sx / n, sy / n];
	}
	it.onScreen = isFinite(box[0]) && box[2] > -m && box[0] < w + m && box[3] > -m && box[1] < h + m;
}

// ------------------------------------------------------------------------------------------------- the loop (one per map)

function runner(ms) {
	if (ms._animRunner) { return ms._animRunner; }
	var el = ms.currentElement;
	if (getComputedStyle(el).position === 'static') { el.style.position = 'relative'; }
	var canvas = document.createElement('canvas');
	canvas.className = 'mxn-animation';
	canvas.setAttribute('aria-hidden', 'true');
	canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:450';
	el.appendChild(canvas);
	var R = ms._animRunner = { list: [], canvas: canvas, ctx: canvas.getContext('2d'), raf: 0, last: 0, state: {} };
	var frame = function (now) {
		R.raf = requestAnimationFrame(frame);
		if (document.hidden) { return; }
		var w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
		if (!w || !h) { return; }
		if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
		var ctx = R.ctx, t = now / 1000, dt = R.last ? Math.min(0.05, t - R.last) : 0.016;
		R.last = t;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, w, h);
		var pr;
		try { pr = projector(ms, w, h); } catch (e) { pr = null; }
		if (!pr) { return; }
		R.list.forEach(function (a) {
			if (a.paused || a.layer.visible === false || (a.layer.inZoomRange && !a.layer.inZoomRange())) { return; }
			if (a.dirty) { a.items = itemsOf(a.features(), a.def, a.o); a.dirty = false; a.sig = null; }
			if (a.sig !== pr.sig || a.w !== w || a.h !== h) {
				a.items.forEach(function (it) { project(it, pr, w, h); });
				a.sig = pr.sig; a.w = w; a.h = h;
			}
			var copies = pr.copies || [0], vis = copies.length > 1 ? a.items : a.items.filter(function (it) { return it.onScreen; });
			for (var c = 0; c < copies.length; c++) {
				ctx.save();
				ctx.globalAlpha = a.o.opacity;
				if (copies[c]) { ctx.translate(copies[c], 0); }
				try { a.def.draw(ctx, vis, t - a.t0, c ? 0 : dt, a.o, { w: w, h: h, pitch: pr.pitch, state: a.state, ms: ms }); }
				catch (e) { if (window.console) { console.error('mxn animation ' + a.type + ': ' + e.message); } a.stop(); ctx.restore(); break; }
				ctx.restore();
			}
		});
	};
	R.raf = requestAnimationFrame(frame);
	return R;
}
function release(ms) {
	var R = ms._animRunner;
	if (R && !R.list.length) { cancelAnimationFrame(R.raf); R.canvas.remove(); ms._animRunner = null; }
}

/** which animation draws this geometry: the type, or its fallback when it does not draw that geometry */
function defFor(type) { return A[type]; }

/**
 * Animates a data layer. type: one of mxn.animations (flow, traffic, wind, currents, waves, ripple, lightning, rain,
 * snow, fire, pulse, hurricane, arcs, columns, march); opts: speedField, sizeField, colorField, directionField,
 * palette, color, colors, speed, density, width, trail, direction, opacity, layerOpacity. Returns a handle
 * { type, stop(), pause(), resume(), set(opts) }. One animation per layer: a new one replaces the old.
 */
mxn.animate = function (layer, type, opts) {
	var def = defFor(type);
	if (!def) { throw new Error('Unknown animation "' + type + '" (' + Object.keys(A).join(', ') + ')'); }
	var ms = layer.map;
	if (layer.stopAnimation) { layer.stopAnimation(); }
	opts = opts || {};
	var o = mxn.util.merge({ speed: 1, density: 1, opacity: 1 }, opts);
	['speed', 'density', 'opacity', 'width', 'trail', 'direction'].forEach(function (k) { if (o[k] !== undefined && o[k] !== null && o[k] !== '') { o[k] = Number(o[k]); } else if (k !== 'speed' && k !== 'density' && k !== 'opacity') { delete o[k]; } });
	['speedField', 'sizeField', 'colorField', 'directionField', 'palette', 'color'].forEach(function (k) { if (!o[k]) { delete o[k]; } });
	if (!(o.speed > 0)) { o.speed = 1; }
	if (!(o.density > 0)) { o.density = 1; }
	var R = runner(ms);
	var keepOpacity = layer.opacity;
	var a = {
		type: type, def: def, o: o, layer: layer, t0: performance.now() / 1000, dirty: true, paused: false, state: {}, items: [],
		features: function () {
			if (layer.native) { return a.nativeFeatures || []; }
			return layer.visibleFeatures ? layer.visibleFeatures() : (layer.features ? layer.features.features : []);
		},
		stop: function () {
			var i = R.list.indexOf(a);
			if (i >= 0) { R.list.splice(i, 1); }
			if (layer.changed && a.onChange) { layer.changed.removeHandler(a.onChange); }
			if (layer.animation === a) { layer.animation = null; }
			if (a.dimmed && layer.setOpacity) { layer.setOpacity(keepOpacity); }
			release(ms);
		},
		pause: function () { a.paused = true; return a; },
		resume: function () { a.paused = false; return a; },
		set: function (more) { mxn.util.merge(a.o, more || {}); a.dirty = true; return a; }
	};
	a.onChange = function () { a.dirty = true; };
	if (layer.changed) { layer.changed.addHandler(a.onChange); }
	// server-drawn layers: fetch the features once (up to 5000) and animate those
	if (layer.native && layer.query) {
		layer.query('1=1', { limit: 5000 }).then(function (f) { a.nativeFeatures = f || []; a.dirty = true; })['catch'](function () { a.nativeFeatures = []; });
	}
	var lo = o.layerOpacity !== undefined && o.layerOpacity !== null && o.layerOpacity !== '' ? Number(o.layerOpacity) : def.layerOpacity;
	if (lo < 1 && layer.setOpacity && !layer.native3D) { a.dimmed = true; layer.setOpacity(keepOpacity * lo); }
	R.list.push(a);
	layer.animation = a;
	return a;
};

/** stops every animation of the map */
MS.stopAnimations = function () {
	var R = this._animRunner;
	if (R) { R.list.slice().forEach(function (a) { a.stop(); }); }
	return true;
};

/** add your own animation: mxn.animations.myEffect = { label, description, geometries, draw(ctx, items, t, dt, o, env) } */
mxn.animate.Path = Path;
mxn.animate.palettes = PALETTES;
mxn.animate.ramp = function (name, t) { return css(rampOf(name)[bucket(t)]); };

})();
