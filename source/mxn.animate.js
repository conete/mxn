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
 * (categories or numbers), directionField, palette, color, speed (multiplier), density (particles), width, trail (px),
 * direction (deg, for areas), opacity, layerOpacity (how much of the layer's own drawing stays visible).
 * Wind, currents and waves draw like a weather map (one field from the features): background (false = only the motion
 * on the map), backgroundOpacity (0..1), mask (a polygon layer, e.g. land, where the field stops), field (true / false
 * to force it on or off; by default dense lines and features with a direction use it).
 */
(function () {

'use strict';

var MS = mxn.Mapstraction.prototype;
var TAU = Math.PI * 2;

// ------------------------------------------------------------------------------------------------- colours

/** hue (deg), saturation and lightness (%) -> #rrggbb */
function hsl(h, sat, l) {
	sat /= 100; l /= 100;
	var k = function (n) { return (n + h / 30) % 12; }, a = sat * Math.min(l, 1 - l);
	var f = function (n) { return Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))); };
	return '#' + [f(0), f(8), f(4)].map(function (v) { return (v < 16 ? '0' : '') + v.toString(16); }).join('');
}
/** colour ramps, 0..1 (mxn's own, as hue / saturation / lightness stops) */
var PALETTES = {};
var STOPS = {
	wind: [[232, 58, 44], [206, 72, 46], [186, 78, 42], [162, 58, 48], [96, 52, 60], [58, 84, 66], [40, 90, 57], [22, 88, 51], [358, 74, 46], [318, 78, 34]],
	ocean: [[226, 72, 24], [214, 64, 36], [199, 68, 46], [187, 58, 54], [168, 44, 66], [148, 40, 82], [0, 0, 100]],
	traffic: [[0, 70, 40], [5, 80, 55], [25, 88, 52], [47, 90, 52], [86, 58, 44], [140, 58, 42]],
	heat: [[52, 94, 62], [29, 94, 58], [348, 84, 58], [339, 74, 42], [274, 64, 43]],
	fire: [[54, 100, 87], [47, 95, 72], [39, 95, 60], [30, 94, 52], [21, 90, 46], [17, 94, 38], [14, 88, 26]],
	storm: [[229, 88, 94], [233, 84, 81], [241, 78, 72], [274, 84, 75], [296, 80, 70], [331, 84, 70]],
	ice: [[199, 88, 94], [200, 84, 85], [201, 84, 74], [0, 0, 100]],
	rain: [[214, 88, 78], [219, 84, 60], [223, 78, 46], [244, 54, 34]],
	cool: [[189, 78, 52], [201, 84, 58], [236, 84, 72], [274, 84, 75], [331, 84, 70]],
	mono: [[0, 0, 100], [0, 0, 100]],
	currents: [[234, 62, 26], [222, 70, 38], [205, 74, 44], [176, 62, 40], [142, 52, 44], [92, 56, 50], [56, 86, 56], [32, 92, 56]],
	waves: [[252, 40, 44], [232, 52, 52], [212, 62, 50], [176, 48, 44], [128, 40, 48], [58, 78, 56], [34, 86, 56], [352, 66, 52], [330, 62, 34]]
};
Object.keys(STOPS).forEach(function (k) { PALETTES[k] = STOPS[k].map(function (x) { return hsl(x[0], x[1], x[2]); }); });
// a hue wheel from violet round to pink
PALETTES.rainbow = [];
for (var hi = 0; hi < 10; hi++) { PALETTES.rainbow.push(hsl((270 - hi * 34 + 360) % 360, 78, 56)); }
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

/** stable pseudo-random 0..1 from two integers (multiply, shift and xor with mxn's own odd constants) */
function hash(a, b) {
	var x = Math.imul((a | 0) + 0x2f6b3c1d, 0x7a4e9b35) ^ Math.imul((b | 0) - 0x1c3d5a77, 0x3b8e6f2b);
	x ^= x >>> 15; x = Math.imul(x, 0x5d1f3a97); x ^= x >>> 13; x = Math.imul(x, 0x26c4e9b1); x ^= x >>> 16;
	return (x >>> 0) / 4294967296;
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

// ------------------------------------------------------------------------------------------------- fields (weather-map style)

/*
 * Wind, currents and waves can draw like a weather map: the features become one smooth field (direction + value) on a
 * Web Mercator grid, built once -- lines give their own direction, polygons and points the direction of directionField
 * (degrees from north, the way it flows or travels). Then a coloured background, and particles or wave crests spread
 * evenly over the field, moving with it.
 */
var DEG = Math.PI / 180;
function lonOf(mx) { return mx * 360 - 180; }
function latOf(my) { return Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180 / Math.PI; }

/** should this animation use a field? (dense lines, or areas / points with a direction) */
function wantsField(a) {
	if (a.o.field === false) { return false; }
	if (a.o.field === true) { return true; }
	var lines = 0, dirs = 0, areas = 0;
	a.items.forEach(function (it) { if (it.kind === 'line') { lines++; } else if (it.dir !== undefined) { dirs++; } if (it.kind === 'polygon') { areas++; } });
	if (a.type === 'waves') { return lines > 0 || areas > 0 || dirs >= 10; }
	return lines >= 25 || dirs >= 10 || (areas > 0 && a.o.direction !== undefined);
}

function buildField(items, def, o, maskFeatures) {
	var segs = [], areas = [], dots = [], bb = [Infinity, Infinity, -Infinity, -Infinity], total = 0;
	var grow = function (x, y) { if (x < bb[0]) { bb[0] = x; } if (y < bb[1]) { bb[1] = y; } if (x > bb[2]) { bb[2] = x; } if (y > bb[3]) { bb[3] = y; } };
	var M = function (c) { return [mxn.util.mercX(c[0]), mxn.util.mercY(c[1])]; };
	items.forEach(function (it) {
		var v = def.colorBy === 'size' ? it.sz : it.sp;
		var deg = it.dir !== undefined ? it.dir : (o.direction !== undefined ? o.direction : null);
		var dv = deg === null ? null : [Math.sin(deg * DEG), -Math.cos(deg * DEG)];
		if (it.kind === 'line') {
			it.ll.forEach(function (path) {
				for (var i = 1; i < path.length; i++) {
					var p = M(path[i - 1]), q = M(path[i]), L = Math.sqrt((q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]));
					if (!(L > 0)) { continue; }
					grow(p[0], p[1]); grow(q[0], q[1]); total += L;
					segs.push(p[0], p[1], q[0], q[1], v);
				}
			});
		}
		else if (it.kind === 'polygon') {
			it.ll.forEach(function (poly) {
				var rings = poly.map(function (r) { return r.map(M); }), b = [Infinity, Infinity, -Infinity, -Infinity];
				rings[0].forEach(function (c) { grow(c[0], c[1]); b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]; });
				areas.push({ rings: rings, b: b, v: v, d: dv || [1, 0] });
			});
		}
		else if (dv) { it.ll.forEach(function (c) { var m = M(c); grow(m[0], m[1]); dots.push(m[0], m[1], v, dv[0], dv[1]); }); }
	});
	if (!isFinite(bb[0])) { return null; }
	var bw = Math.max(bb[2] - bb[0], 1e-6), bh = Math.max(bb[3] - bb[1], 1e-6), res = Math.max(bw, bh) / 320;
	// how far a line reaches: about the spacing between the lines (area / length), a few cells at least
	var spacing = total > 0 ? bw * bh / total : (dots.length ? Math.sqrt(bw * bh / (dots.length / 5)) : res * 4);
	var reach = clamp(Math.round(0.85 * spacing / res), 2, 12), pad = reach + 1;
	var F = { x0: bb[0] - pad * res, y0: bb[1] - pad * res, res: res };
	F.gw = Math.ceil(bw / res) + pad * 2 + 1; F.gh = Math.ceil(bh / res) + pad * 2 + 1;
	var n = F.gw * F.gh, vx = new Float32Array(n), vy = new Float32Array(n), val = new Float32Array(n), wt = new Float32Array(n);
	var splat = function (x, y, ux, uy, v, r) {
		var ci = (x - F.x0) / res - 0.5, cj = (y - F.y0) / res - 0.5;
		for (var j = Math.max(0, Math.floor(cj - r)); j <= Math.min(F.gh - 1, Math.ceil(cj + r)); j++) {
			for (var i = Math.max(0, Math.floor(ci - r)); i <= Math.min(F.gw - 1, Math.ceil(ci + r)); i++) {
				var d2 = ((i - ci) * (i - ci) + (j - cj) * (j - cj)) / (r * r);
				if (d2 > 1) { continue; }
				var w = (1 - d2) * (1 - d2), k = j * F.gw + i;
				vx[k] += ux * w; vy[k] += uy * w; val[k] += v * w; wt[k] += w;
			}
		}
	};
	for (var s = 0; s < segs.length; s += 5) {
		var dx = segs[s + 2] - segs[s], dy = segs[s + 3] - segs[s + 1], L = Math.sqrt(dx * dx + dy * dy), steps = Math.max(1, Math.ceil(L / res));
		for (var q = 0; q < steps; q++) { splat(segs[s] + dx * (q + 0.5) / steps, segs[s + 1] + dy * (q + 0.5) / steps, dx / L, dy / L, segs[s + 4], reach); }
	}
	for (var d = 0; d < dots.length; d += 5) { splat(dots[d], dots[d + 1], dots[d + 3], dots[d + 4], dots[d + 2], reach * 1.5); }
	areas.forEach(function (ar) {
		for (var j = Math.max(0, Math.floor((ar.b[1] - F.y0) / res)); j <= Math.min(F.gh - 1, Math.ceil((ar.b[3] - F.y0) / res)); j++) {
			for (var i = Math.max(0, Math.floor((ar.b[0] - F.x0) / res)); i <= Math.min(F.gw - 1, Math.ceil((ar.b[2] - F.x0) / res)); i++) {
				var c = [F.x0 + (i + 0.5) * res, F.y0 + (j + 0.5) * res];
				if (!mxn.geo.inRing(c, ar.rings[0])) { continue; }
				var hole = false;
				for (var h = 1; h < ar.rings.length; h++) { if (mxn.geo.inRing(c, ar.rings[h])) { hole = true; break; } }
				if (hole) { continue; }
				var k = j * F.gw + i;
				vx[k] += ar.d[0]; vy[k] += ar.d[1]; val[k] += ar.v; wt[k] += 1;
			}
		}
	});
	if (areas.length) { smooth(F, vx, vy, val, wt, Math.max(2, Math.round(reach * 0.8))); }
	if (segs.length) { fillGaps(F, vx, vy, val, wt, 10); }
	if (maskFeatures && maskFeatures.length) { applyMask(F, wt, maskFeatures, M); }
	var filled = [];
	for (var k = 0; k < n; k++) {
		if (wt[k] > 0) { var m = Math.sqrt(vx[k] * vx[k] + vy[k] * vy[k]) || 1; vx[k] /= m; vy[k] /= m; val[k] /= wt[k]; filled.push(wt[k]); }
	}
	if (!filled.length) { return null; }
	filled.sort(function (a, b) { return a - b; });
	F.vx = vx; F.vy = vy; F.val = val; F.wt = wt; F.edge = filled[Math.floor(filled.length / 2)] * 0.4;
	return F;
}

/** small holes between the lines take the average of their filled neighbours (a few passes): a continuous field */
function fillGaps(F, vx, vy, val, wt, passes) {
	var gw = F.gw, gh = F.gh;
	for (var pass = 0; pass < passes; pass++) {
		var add = [];
		for (var j = 1; j < gh - 1; j++) {
			for (var i = 1; i < gw - 1; i++) {
				var k = j * gw + i;
				if (wt[k] > 0) { continue; }
				var n = 0, sx = 0, sy = 0, sv = 0, sw = 0;
				for (var dj = -1; dj <= 1; dj++) {
					for (var di = -1; di <= 1; di++) {
						var q = k + dj * gw + di;
						if (wt[q] > 0) { n++; var w = wt[q]; sx += vx[q] / w * w; sy += vy[q] / w * w; sv += val[q] / w * w; sw += w; }
					}
				}
				if (n >= 3) { add.push(k, sx, sy, sv, sw); }
			}
		}
		// the sums are weighted like the splats: what the neighbours hold, at a third of their weight
		for (var a = 0; a < add.length; a += 5) { var kk = add[a], f = add[a + 4]; wt[kk] = f / 3; vx[kk] = add[a + 1] / 3; vy[kk] = add[a + 2] / 3; val[kk] = add[a + 3] / 3; }
		if (!add.length) { break; }
	}
}

/** clear the cells inside the mask polygons (land, for a sea): the field keeps to the coast */
function applyMask(F, wt, feats, M) {
	feats.forEach(function (f) {
		var g = f.geometry;
		if (!g || !/Polygon/.test(g.type)) { return; }
		(g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach(function (poly) {
			var ring = poly[0].map(M), b = [Infinity, Infinity, -Infinity, -Infinity];
			ring.forEach(function (c) { b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]; });
			for (var wrap = -1; wrap <= 1; wrap++) {
				var i0 = Math.max(0, Math.floor((b[0] + wrap - F.x0) / F.res)), i1 = Math.min(F.gw - 1, Math.ceil((b[2] + wrap - F.x0) / F.res));
				var j0 = Math.max(0, Math.floor((b[1] - F.y0) / F.res)), j1 = Math.min(F.gh - 1, Math.ceil((b[3] - F.y0) / F.res));
				for (var j = j0; j <= j1; j++) {
					for (var i = i0; i <= i1; i++) {
						var k = j * F.gw + i;
						if (wt[k] > 0 && mxn.geo.inRing([F.x0 + (i + 0.5) * F.res - wrap, F.y0 + (j + 0.5) * F.res], ring)) { wt[k] = 0; }
					}
				}
			}
		});
	});
}

/** blur the sums of an area field (two box passes, radius r cells) so neighbouring cells blend; empty cells stay empty */
function smooth(F, vx, vy, val, wt, r) {
	var gw = F.gw, gh = F.gh, n = gw * gh, keep = new Uint8Array(n);
	for (var k = 0; k < n; k++) { keep[k] = wt[k] > 0 ? 1 : 0; }
	[vx, vy, val, wt].forEach(function (arr) {
		var tmpA = new Float32Array(n);
		for (var pass = 0; pass < 2; pass++) {
			for (var j = 0; j < gh; j++) {   // rows
				var acc = 0, cnt = 0;
				for (var i = -r; i < gw + r; i++) {
					if (i + r < gw) { acc += arr[j * gw + i + r]; cnt++; }
					if (i - r - 1 >= 0) { acc -= arr[j * gw + i - r - 1]; cnt--; }
					if (i >= 0 && i < gw) { tmpA[j * gw + i] = acc / (2 * r + 1); }
				}
			}
			for (var i2 = 0; i2 < gw; i2++) {   // columns
				var acc2 = 0;
				for (var j2 = -r; j2 < gh + r; j2++) {
					if (j2 + r < gh) { acc2 += tmpA[(j2 + r) * gw + i2]; }
					if (j2 - r - 1 >= 0) { acc2 -= tmpA[(j2 - r - 1) * gw + i2]; }
					if (j2 >= 0 && j2 < gh) { arr[j2 * gw + i2] = acc2 / (2 * r + 1); }
				}
			}
		}
	});
	// the blurred sums reach a little over the coast: cells that were empty stay empty
	for (var q = 0; q < n; q++) { if (!keep[q]) { wt[q] = 0; } }
}

/** direction (unit, Mercator) and value at a Mercator point: [ux, uy, value], or null outside the field */
function sampleField(F, mx, my, out) {
	for (var wi = 0; wi < 3; wi++) {
		var wrap = wi === 0 ? 0 : (wi === 1 ? -1 : 1);   // this world first, then its neighbours (across the antimeridian)
		var fx = (mx + wrap - F.x0) / F.res - 0.5, fy = (my - F.y0) / F.res - 0.5;
		if (fx < 0 || fy < 0 || fx > F.gw - 1 || fy > F.gh - 1) { continue; }
		var i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j, sx = 0, sy = 0, sv = 0, sw = 0;
		for (var c = 0; c < 4; c++) {
			var ii = i + (c & 1), jj = j + (c >> 1);
			if (ii >= F.gw || jj >= F.gh) { continue; }
			var k = jj * F.gw + ii;
			if (!(F.wt[k] > 0)) { continue; }
			var b = ((c & 1) ? tx : 1 - tx) * ((c >> 1) ? ty : 1 - ty);
			sx += F.vx[k] * b; sy += F.vy[k] * b; sv += F.val[k] * b; sw += b;
		}
		if (sw < 0.3) { return null; }
		var m = Math.sqrt(sx * sx + sy * sy) || 1;
		out[0] = sx / m; out[1] = sy / m; out[2] = sv / sw;
		return out;
	}
	return null;
}

/** the field as a soft coloured image under the particles (north-up and rotated maps; tilted and 3D views skip it) */
function drawFieldBackground(ctx, F, pr, pal, alpha) {
	if (!pr.aff || !(alpha > 0)) { return; }
	var key = pal + alpha;
	if (F.bgKey !== key) {
		var c = F.bg || (F.bg = document.createElement('canvas'));
		c.width = F.gw; c.height = F.gh;
		var g = c.getContext('2d'), img = g.createImageData(F.gw, F.gh), ramp = rampOf(pal);
		for (var k = 0; k < F.gw * F.gh; k++) {
			if (!(F.wt[k] > 0)) { continue; }
			var rgb = ramp[bucket(F.val[k])];
			img.data[k * 4] = rgb[0]; img.data[k * 4 + 1] = rgb[1]; img.data[k * 4 + 2] = rgb[2];
			// full colour inside, half at the edge (the image is drawn smoothed, so the edge is soft)
			var gw = F.gw, inside = k % gw > 0 && k % gw < gw - 1 && F.wt[k - 1] > 0 && F.wt[k + 1] > 0 && F.wt[k - gw] > 0 && F.wt[k + gw] > 0;
			img.data[k * 4 + 3] = Math.round(255 * alpha * (inside ? 1 : 0.45));
		}
		g.putImageData(img, 0, 0);
		F.bgKey = key;
	}
	var A = pr.aff, x0 = F.x0 + Math.round(A.mx0 - (F.x0 + F.gw * F.res / 2));   // the copy nearest the view
	ctx.save();
	ctx.imageSmoothingEnabled = true;
	if ('imageSmoothingQuality' in ctx) { ctx.imageSmoothingQuality = 'high'; }
	ctx.transform(A.ax * F.res, A.ay * F.res, A.bx * F.res, A.by * F.res, A.ox + A.ax * (x0 - A.mx0) + A.bx * (F.y0 - A.my0), A.oy + A.ay * (x0 - A.mx0) + A.by * (F.y0 - A.my0));
	ctx.drawImage(F.bg, 0, 0);
	ctx.restore();
}

/** the field of an animation (built once); 'wait' while its mask layer is still loading */
function fieldOf(a) {
	if (a.field !== undefined) { return a.field; }
	var m = a.o.mask, feats = null;
	if (m) {
		var layer = typeof m === 'string' ? a.layer.map.getDataLayer(m) : (m.features && m.ready !== undefined ? m : null);
		if (layer) {
			if (!layer.features || !layer.features.features.length) {
				if (!a.maskWait && layer.ready) { a.maskWait = true; layer.ready.then(function () { a.field = undefined; a.maskWait = false; }); }
				return 'wait';
			}
			feats = layer.features.features;
		}
		else if (m.type === 'FeatureCollection') { feats = m.features; }
	}
	a.field = buildField(a.items, a.def, a.o, feats);
	return a.field;
}
var fout = [0, 0, 0];
/** a new place for a particle: a random point of the screen inside the field */
function respawn(p, F, env) {
	for (var tries = 0; tries < 4; tries++) {
		var m = env.pr.unxy(Math.random() * env.w, Math.random() * env.h);
		if (m && sampleField(F, m[0], m[1], fout)) { p.x = m[0]; p.y = m[1]; p.h = [m[0], m[1]]; p.age = 0; p.dead = false; return true; }
	}
	p.dead = true;
	return false;
}

/** nullschool-style flow: particles everywhere in the field, thin trails, over a coloured background */
function fieldFlow(cfg) {
	return function (ctx, a, t, dt, o, env) {
		var F = fieldOf(a);
		if (F === 'wait') { return true; }
		if (!F) { return false; }
		var pal = o.palette || a.def.palette, bg = o.background === false || !env.pr.aff ? 0 : cfg.bg * (o.backgroundOpacity !== undefined ? Number(o.backgroundOpacity) : 1);   // 3D views: no background, coloured particles
		drawFieldBackground(ctx, F, env.pr, pal, bg);
		var pr = env.pr, scale = pr.scale, K = Math.round(cfg.tail * (o.trail ? o.trail / 30 : 1));
		var n = Math.round(clamp(env.w * env.h / cfg.area * o.density, 150, pr.per ? cfg.max / 3 : cfg.max));
		var P = particles(a.state, 'field', n, function () { return { dead: true, life: cfg.life * (0.5 + Math.random()) }; });
		var white = bg > 0 && !o.color, b = new Batch(), w = o.width || cfg.width * (white ? 1 : 1.35);   // a little thicker on the bare map
		P.forEach(function (p) {
			if (dt > 0) {
				if (p.dead || p.age > p.life) { p.life = cfg.life * (0.5 + Math.random()); if (!respawn(p, F, env)) { return; } }
				var s = sampleField(F, p.x, p.y, fout);
				if (!s) { p.dead = true; return; }
				var v = (cfg.v0 + cfg.v1 * s[2]) * o.speed;
				p.x += s[0] * v * dt / scale; p.y += s[1] * v * dt / scale; p.age += dt; p.v = s[2];
				// the trail: a point every 40 ms (the head always where the particle is), so it is as long as the speed
				p.ht = (p.ht || 0) + dt;
				if (p.ht >= 0.04 || p.h.length < 4) { p.ht = 0; p.h.push(p.x, p.y); if (p.h.length > K * 2) { p.h.splice(0, 2); } }
				else { p.h[p.h.length - 2] = p.x; p.h[p.h.length - 1] = p.y; }
			}
			if (p.dead || !p.h || p.h.length < 4) { return; }
			var key = white ? '#:#ffffff' : (o.color ? '#:' + o.color : pal + ':' + bucket(p.v)), prev = pr.mxy(p.h[0], p.h[1]), steps = p.h.length / 2 - 1;
			for (var i = 1; i <= steps; i++) {
				var q = pr.mxy(p.h[i * 2], p.h[i * 2 + 1]);
				if (prev && q) { b.seg(key + '|' + Math.max(1, Math.round(i / steps * 4)) + '|' + w, prev[0], prev[1], q[0], q[1]); }
				prev = q;
			}
		});
		ctx.lineCap = 'round';
		b.flush(ctx, tailStyle(4, white ? 0.78 : 0.95));
		return true;
	};
}

/** Ventusky-style sea: wave crests (bright crescents, convex the way they travel) drifting over the wave-height colours */
function fieldWaves(ctx, a, t, dt, o, env) {
	var F = fieldOf(a);
	if (F === 'wait') { return true; }
	if (!F) { return false; }
	var pal = o.palette || 'waves', bg = o.background === false || !env.pr.aff ? 0 : 0.6 * (o.backgroundOpacity !== undefined ? Number(o.backgroundOpacity) : 1);
	drawFieldBackground(ctx, F, env.pr, pal, bg);
	var pr = env.pr, scale = pr.scale, size = o.size ? Number(o.size) : 1;
	var n = Math.round(clamp(env.w * env.h / 2300 * o.density, 40, pr.per ? 300 : 900));
	var P = particles(a.state, 'crests', n, function () { return { dead: true, life: 2 + Math.random() * 2.5, swell: Math.random() < 0.35 }; });
	var crest = {}, swell = {};
	var add = function (g, lvl, item) { (g[lvl] = g[lvl] || []).push(item); };
	P.forEach(function (p) {
		if (dt > 0) {
			if (p.dead || p.age > p.life) { p.life = 2 + Math.random() * 2.5; if (!respawn(p, F, env)) { return; } }
			var s = sampleField(F, p.x, p.y, fout);
			if (!s) { p.dead = true; return; }
			var v = (5 + 16 * s[2]) * o.speed * (0.8 + 0.2 * Math.sin(t + p.life));
			p.x += s[0] * v * dt / scale; p.y += s[1] * v * dt / scale; p.age += dt;
			p.v = s[2]; p.ux = s[0]; p.uy = s[1];
		}
		if (p.dead || p.ux === undefined) { return; }
		var c = pr.mxy(p.x, p.y), e = pr.mxy(p.x + p.ux * 4 / scale, p.y + p.uy * 4 / scale);
		if (!c || !e) { return; }
		var dx = e[0] - c[0], dy = e[1] - c[1], dl = Math.sqrt(dx * dx + dy * dy) || 1;
		dx /= dl; dy /= dl;
		var fade = Math.pow(Math.sin(Math.PI * clamp(p.age / p.life, 0, 1)), 0.8), L = (5 + 18 * p.v) * size, ang = Math.atan2(dy, dx);
		var lvl = Math.max(1, Math.round(fade * 8)) + (bg > 0 ? '' : '|' + bucket(p.v));   // no background: crests in the height colour
		// the crest: arcs round a centre behind it, so the line bulges the way the wave travels
		add(crest, lvl, [c[0] - dx * L * 0.7, c[1] - dy * L * 0.7, L, ang]);
		if (p.swell && p.v > 0.25) {
			for (var k = 1; k <= 3; k++) { add(swell, lvl, [c[0] - dx * (L * 0.7 + k * 3.2), c[1] - dy * (L * 0.7 + k * 3.2), L * 0.45, ang]); }
		}
	});
	ctx.lineCap = 'round';
	var ramp = rampOf(pal);
	var stroke = function (groups, layers) {
		Object.keys(groups).forEach(function (key) {
			var part = key.split('|'), lvl = part[0], tint = part.length > 1 ? ramp[+part[1]] : null;
			layers.forEach(function (ly0) {
				var ly = ly0;
				if (tint && ly0.color.indexOf('255,255,255') >= 0) { ly = { r: ly0.r, span: ly0.span, w: ly0.w, a: Math.min(1, ly0.a * 1.1), color: 'rgba(' + tint.join(',') + ',A)' }; }
				ctx.beginPath();
				groups[key].forEach(function (m) {
					var r = m[2] * ly.r;
					ctx.moveTo(m[0] + r * Math.cos(m[3] - ly.span), m[1] + r * Math.sin(m[3] - ly.span));
					ctx.arc(m[0], m[1], r, m[3] - ly.span, m[3] + ly.span);
				});
				if (tint && ly0 === layers[layers.length - 1]) {   // a dark edge so coloured crests read on any basemap
					ctx.strokeStyle = 'rgba(15,23,42,' + (0.35 * (+lvl / 8)) + ')'; ctx.lineWidth = ly.w + 1.6; ctx.stroke();
				}
				ctx.strokeStyle = ly.color.replace('A', String(Math.round(ly.a * (+lvl / 8) * 1000) / 1000)); ctx.lineWidth = ly.w; ctx.stroke();
			});
		});
	};
	stroke(swell, [{ r: 1, span: 0.75, w: 1.3, a: 0.5, color: 'rgba(25,18,45,A)' }]);
	stroke(crest, [{ r: 0.74, span: 0.9, w: 1.4, a: 0.22, color: 'rgba(255,255,255,A)' }, { r: 0.87, span: 0.95, w: 1.8, a: 0.5, color: 'rgba(255,255,255,A)' }, { r: 1, span: 1, w: 2.3, a: 0.95, color: 'rgba(255,255,255,A)' }]);
	return true;
}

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
/** the field drawing when the data suits it (dense lines, directions), else the per-feature one */
function withField(fieldDraw, plain) {
	return function (ctx, items, t, dt, o, env) {
		if (env.anim && wantsField(env.anim) && fieldDraw(ctx, env.anim, t, dt, o, env)) { return; }
		plain(ctx, items, t, dt, o, env);
	};
}
A.wind = {
	label: 'Wind', description: 'Wind like a weather map: particles flow everywhere over the wind-speed colours (streamlines, or areas and points with a direction); a few lines get particles along them, points swirl (cyclones).',
	palette: 'wind', colorBy: 'speed', fields: { speedField: 'wind speed (colour and pace)', directionField: 'direction (areas, points)', sizeField: 'swirl size (points)' },
	geometries: ['line', 'point', 'polygon'], layerOpacity: 0,
	draw: withField(fieldFlow({ v0: 24, v1: 140, tail: 8, life: 2.8, area: 260, max: 2600, width: 1.3, bg: 0.45 }), windDraw({ v0: 25, v1: 150, trail: 0.42, width: 1.6, density: 1, max: 2600 }))
};
A.currents = {
	label: 'Ocean currents', description: 'Currents like nullschool: slow, long trails flowing over the speed colours (streamlines, or areas with a direction); mask keeps them off the land.',
	palette: 'currents', colorBy: 'speed', fields: { speedField: 'current speed', directionField: 'direction (areas, points)', sizeField: 'swirl size (points)' },
	geometries: ['line', 'point', 'polygon'], layerOpacity: 0,
	draw: withField(fieldFlow({ v0: 12, v1: 70, tail: 12, life: 4, area: 230, max: 3000, width: 1.2, bg: 0.55 }), windDraw({ v0: 10, v1: 60, trail: 1.1, width: 1.3, density: 0.8, max: 2200 }))
};

A.waves = {
	label: 'Waves', description: 'A sea like a weather map: wave crests drift the way the waves travel (along the lines, or directionField), as big as the wave height, over the height colours.',
	palette: 'waves', colorBy: 'size', fields: { sizeField: 'wave height (crest size, colour)', speedField: 'wave speed / period', directionField: 'direction of travel (areas, points)' },
	geometries: ['line', 'polygon', 'point'], layerOpacity: 0,
	draw: function (ctx, items, t, dt, o, env) {
		if (env.anim && wantsField(env.anim) && fieldWaves(ctx, env.anim, t, dt, o, env)) { return; }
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
		// the centre's coordinates too: when the map pans, the centre stays in the middle of the screen
		sig = 'p' + q(a).concat(q(b), q(cc), [z, pitch]).map(function (v) { return Math.round(v * 4) / 4; }).join(',') + '@' + mx0.toFixed(9) + ',' + my0.toFixed(9);
		var sc = b && a ? Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) / d : 256 * Math.pow(2, z);
		return { per: true, sig: sig, pitch: pitch, lon0: c.lon, scale: sc || 256 * Math.pow(2, z), xy: function (lon, lat) { var q = P(lat, lon); return q ? [q.x, q.y] : null; },
			mxy: function (mx, my) { var q = P(latOf(my), lonOf(mx)); return q ? [q.x, q.y] : null; },
			unxy: function (x, y) { var g = ms.pixelToLatLon(x, y); return g && isFinite(g.lat) ? [mxn.util.mercX(g.lon) + Math.round(mx0 - mxn.util.mercX(g.lon)), mxn.util.mercY(g.lat)] : null; } };
	}
	sig = 'a' + [a.x, a.y, ax, ay, bx, by].map(function (v) { return Math.round(v * 8) / 8; }).join(',') + '@' + mx0.toFixed(9) + ',' + my0.toFixed(9);
	// a north-up view wider than the world shows copies of it: draw the animation on each copy too
	var copies = [0];
	if (Math.abs(ay) < 1e-6 && Math.abs(bx) < 1e-6 && ax > 0 && ax < w * 2) {
		for (var k = 1; k <= 3; k++) {
			if (a.x - ax * (k - 0.5) > 0) { copies.push(-ax * k); }
			if (a.x + ax * (k - 0.5) < w) { copies.push(ax * k); }
		}
	}
	var det = ax * by - bx * ay;
	return { per: false, sig: sig, pitch: pitch, copies: copies, lon0: c.lon, scale: Math.sqrt(ax * ax + ay * ay), aff: { ax: ax, ay: ay, bx: bx, by: by, ox: a.x, oy: a.y, mx0: mx0, my0: my0 },
		mxy: function (mx, my) { return [a.x + ax * (mx - mx0) + bx * (my - my0), a.y + ay * (mx - mx0) + by * (my - my0)]; },
		unxy: function (x, y) { var dx = x - a.x, dy = y - a.y; return [mx0 + (by * dx - bx * dy) / det, my0 + (ax * dy - ay * dx) / det]; },
		xy: function (lon, lat, raw) {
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
			if (a.dirty) { a.items = itemsOf(a.features(), a.def, a.o); a.dirty = false; a.sig = null; a.field = undefined; a.state = {}; }
			if (a.sig !== pr.sig || a.w !== w || a.h !== h) {
				a.items.forEach(function (it) { project(it, pr, w, h); });
				a.sig = pr.sig; a.w = w; a.h = h;
			}
			var copies = pr.copies || [0], vis = copies.length > 1 ? a.items : a.items.filter(function (it) { return it.onScreen; });
			for (var c = 0; c < copies.length; c++) {
				ctx.save();
				ctx.globalAlpha = a.o.opacity;
				if (copies[c]) { ctx.translate(copies[c], 0); }
				try { a.def.draw(ctx, vis, t - a.t0, c ? 0 : dt, a.o, { w: w, h: h, pitch: pr.pitch, state: a.state, ms: ms, pr: pr, anim: a }); }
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
