/*
 * mxn.data.js -- provider-neutral data layers.
 *
 *   var layer = map.addData({ type: 'geojson', url: 'data/parks.geojson', name: 'Parks', style: { color: 'green' } });
 *   layer.ready.then(function () { layer.select("AREA > 1000"); layer.setLabel('NAME'); layer.zoomTo(); });
 *
 * Sources (type): geojson | wfs | featureservice (ArcGIS) | mapservice (ArcGIS, server rendered) | overpass (OpenStreetMap)
 *                 | csv | wms | xyz | kml
 * Operations: query, select / invertSelection / clearSelection, filter / clearFilter, setStyle / setSymbol, setLabel,
 *             classify, heatmap, buffer, nearby (spatial query), animate, zoomTo, show / hide / setOpacity / setZoomRange.
 *
 * Design (merges the 2010 ideLab WFS layers, the 2016 mxn interactive adapters and the 2026 ArcGIS feature-layer
 * functions into one model): every layer keeps its features as GeoJSON in memory, and all queries, selections and
 * filters run here with the same SQL-subset `where` syntax on every provider. Providers only draw (data/mxn.<impl>.data.js);
 * a provider without a data module falls back to plain mxn Markers and Polylines, so data layers work everywhere.
 * ArcGIS feature services on the ArcGIS SDK are the exception: they stay server-side (FeatureLayer) and queries run on
 * the server -- with the same API.
 *
 * Licensing: mxn.policy refuses sources a provider's terms do not allow (ArcGIS services only on ArcGIS maps / Esri Leaflet,
 * etc. -- see docs/LICENSING.md). Set mxn.config.strictLicensing = false to turn the checks into warnings.
 */
(function () {

'use strict';

// ------------------------------------------------------------------------------------------------- policy

var POLICY_TEXT = {
	featureservice: 'ArcGIS feature services are ArcGIS location-platform content: show them with the ArcGIS SDK (esri) or Esri Leaflet (esrileaflet). ' +
		'Most map vendors do not allow mixing another vendor\'s services into their maps (and Esri\'s terms expect ArcGIS clients).',
	mapservice: 'ArcGIS map services are drawn by ArcGIS clients only (esri, esrileaflet).',
	kml: 'This provider has no KML support in its SDK.',
	wfs: 'This provider\'s data rules or SDK do not cover OGC WFS here; load the WFS as GeoJSON on an open provider (Leaflet, OpenLayers, MapLibre, ArcGIS).',
	wms: 'This provider cannot draw WMS images.',
	overpass: 'OpenStreetMap data is ODbL: allowed on open maps with attribution; this provider is not set up for it.',
	geocoder: 'Geocoding results must be shown on the geocoder vendor\'s own map (Google, ArcGIS, HERE, Mapbox terms).'
};

mxn.policy = {
	/** true when provider `api` may use data source `kind` */
	/** open formats your own server or file delivers (GeoJSON, WFS, OGC API Features, GML, CSV): drawn on the client, allowed on every map */
	open: ['geojson', 'wfs', 'ogcapi', 'gml', 'csv'],
	allows: function (api, kind) {
		var r = mxn.libs && mxn.libs.loaded[api];
		var allowed = r ? (r.provider.data || []) : [];
		return allowed.indexOf(kind) !== -1 || mxn.policy.open.indexOf(kind) !== -1;
	},
	check: function (api, kind) {
		if (mxn.policy.allows(api, kind)) { return true; }
		var r = mxn.libs && mxn.libs.loaded[api];
		var msg = (r ? r.provider.name : api) + ' cannot use "' + kind + '" data: ' + (POLICY_TEXT[kind] || 'not in the provider\'s allowed data sources.');
		if (mxn.config.strictLicensing === false) {
			if (window.console) { console.warn('mxn.policy (not enforced): ' + msg); }
			return true;
		}
		throw mxn.ProviderError(msg, 'policy');
	},
	text: POLICY_TEXT
};

// ------------------------------------------------------------------------------------------------- SQL where subset

/**
 * Parses an SQL-92 style where clause (the subset used by ArcGIS and OGC filters) into an evaluator.
 *   field = 'x'  field <> 3  a >= 1 AND (b < 2 OR c IS NULL)  name LIKE 'Ba%'  UPPER(name) LIKE UPPER('%park%')
 *   type IN ('a','b')  pop BETWEEN 10 AND 20  NOT x = 1  1=1
 * No eval: tokens -> AST -> interpreter. Throws a readable error on anything else, so it also validates
 * clauses before they are sent to a server.
 */
var where = mxn.where = (function () {
	var KW = ['AND', 'OR', 'NOT', 'LIKE', 'IN', 'IS', 'NULL', 'BETWEEN', 'TRUE', 'FALSE', 'ILIKE'];
	function tokenize(src) {
		var toks = [], i = 0, s = String(src);
		while (i < s.length) {
			var c = s[i];
			if (/\s/.test(c)) { i++; continue; }
			if (c === "'") {
				var j = i + 1, v = '';
				for (;;) {
					if (j >= s.length) { throw new Error('Unterminated string in where clause'); }
					if (s[j] === "'") { if (s[j + 1] === "'") { v += "'"; j += 2; continue; } break; }
					v += s[j++];
				}
				toks.push({ t: 'str', v: v }); i = j + 1; continue;
			}
			if (c === '"' || c === '[' || c === '`') {
				var close = c === '[' ? ']' : c, k = s.indexOf(close, i + 1);
				if (k < 0) { throw new Error('Unterminated identifier in where clause'); }
				toks.push({ t: 'id', v: s.slice(i + 1, k) }); i = k + 1; continue;
			}
			var num = s.slice(i).match(/^-?\d+(\.\d+)?([eE][-+]?\d+)?/);
			if (num && !(toks.length && (toks[toks.length - 1].t === 'id' || toks[toks.length - 1].t === 'num' || toks[toks.length - 1].v === ')'))) {
				toks.push({ t: 'num', v: Number(num[0]) }); i += num[0].length; continue;
			}
			var op = s.slice(i).match(/^(<>|!=|>=|<=|=|<|>|\(|\)|,)/);
			if (op) { toks.push({ t: 'op', v: op[0] }); i += op[0].length; continue; }
			var id = s.slice(i).match(/^[A-Za-z_][A-Za-z0-9_.]*/);
			if (id) {
				var up = id[0].toUpperCase();
				toks.push(KW.indexOf(up) >= 0 ? { t: 'kw', v: up } : { t: 'id', v: id[0] });
				i += id[0].length; continue;
			}
			throw new Error('Unexpected character "' + c + '" in where clause');
		}
		return toks;
	}

	function parse(src) {
		var toks = tokenize(src), p = 0;
		var peek = function () { return toks[p]; };
		var is = function (t, v) { var k = toks[p]; return k && k.t === t && (v === undefined || k.v === v); };
		var eat = function (t, v) { if (!is(t, v)) { throw new Error('Expected ' + (v || t) + ' in where clause near token ' + (p + 1)); } return toks[p++]; };
		function orExpr() { var l = andExpr(); while (is('kw', 'OR')) { p++; l = { k: 'or', a: l, b: andExpr() }; } return l; }
		function andExpr() { var l = notExpr(); while (is('kw', 'AND')) { p++; l = { k: 'and', a: l, b: notExpr() }; } return l; }
		function notExpr() { if (is('kw', 'NOT')) { p++; return { k: 'not', a: notExpr() }; } return cmp(); }
		function cmp() {
			var l = value();
			if (is('op') && ['=', '<>', '!=', '<', '>', '<=', '>='].indexOf(peek().v) >= 0) { var o = toks[p++].v; return { k: 'cmp', o: o, a: l, b: value() }; }
			var neg = false;
			if (is('kw', 'NOT')) { neg = true; p++; }
			if (is('kw', 'LIKE') || is('kw', 'ILIKE')) { var ci = peek().v === 'ILIKE'; p++; return wrap(neg, { k: 'like', ci: ci, a: l, b: value() }); }
			if (is('kw', 'IN')) {
				p++; eat('op', '(');
				var list = [value()];
				while (is('op', ',')) { p++; list.push(value()); }
				eat('op', ')');
				return wrap(neg, { k: 'in', a: l, list: list });
			}
			if (is('kw', 'BETWEEN')) { p++; var lo = value(); eat('kw', 'AND'); return wrap(neg, { k: 'between', a: l, lo: lo, hi: value() }); }
			if (is('kw', 'IS')) { p++; var n = false; if (is('kw', 'NOT')) { n = true; p++; } eat('kw', 'NULL'); return wrap(n, { k: 'isnull', a: l }); }
			if (neg) { throw new Error('NOT must be followed by LIKE, IN or BETWEEN here'); }
			return l;
		}
		function wrap(neg, node) { return neg ? { k: 'not', a: node } : node; }
		function value() {
			var t = peek();
			if (!t) { throw new Error('Unexpected end of where clause'); }
			if (t.t === 'op' && t.v === '(') { p++; var e = orExpr(); eat('op', ')'); return e; }
			if (t.t === 'str') { p++; return { k: 'lit', v: t.v }; }
			if (t.t === 'num') { p++; return { k: 'lit', v: t.v }; }
			if (t.t === 'kw' && (t.v === 'TRUE' || t.v === 'FALSE')) { p++; return { k: 'lit', v: t.v === 'TRUE' }; }
			if (t.t === 'kw' && t.v === 'NULL') { p++; return { k: 'lit', v: null }; }
			if (t.t === 'id') {
				p++;
				if (is('op', '(')) {
					var fn = t.v.toUpperCase();
					if (['UPPER', 'LOWER', 'TRIM', 'LENGTH', 'CHAR_LENGTH', 'ABS', 'ROUND'].indexOf(fn) < 0) { throw new Error('Unsupported function ' + t.v + '() in where clause'); }
					p++; var arg = orExpr(); eat('op', ')');
					return { k: 'fn', f: fn, a: arg };
				}
				return { k: 'field', v: t.v };
			}
			throw new Error('Unexpected "' + t.v + '" in where clause');
		}
		var ast = orExpr();
		if (p < toks.length) { throw new Error('Unexpected "' + toks[p].v + '" in where clause'); }
		return ast;
	}

	function fieldValue(props, name) {
		if (props.hasOwnProperty(name)) { return props[name]; }
		var lower = name.toLowerCase();
		for (var k in props) { if (props.hasOwnProperty(k) && k.toLowerCase() === lower) { return props[k]; } }
		return undefined;
	}
	function likeRe(pat, ci) {
		var re = String(pat).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
		return new RegExp('^' + re + '$', ci ? 'i' : '');
	}
	function cmpv(a, b) {
		if (typeof a === 'number' || typeof b === 'number') { var x = Number(a), y = Number(b); if (!isNaN(x) && !isNaN(y)) { return x < y ? -1 : (x > y ? 1 : 0); } }
		a = a === null || a === undefined ? '' : String(a); b = b === null || b === undefined ? '' : String(b);
		return a < b ? -1 : (a > b ? 1 : 0);
	}
	function ev(n, props) {
		switch (n.k) {
			case 'lit': return n.v;
			case 'field': return fieldValue(props, n.v);
			case 'fn':
				var v = ev(n.a, props);
				if (v === null || v === undefined) { return v; }
				switch (n.f) {
					case 'UPPER': return String(v).toUpperCase();
					case 'LOWER': return String(v).toLowerCase();
					case 'TRIM': return String(v).trim();
					case 'LENGTH': case 'CHAR_LENGTH': return String(v).length;
					case 'ABS': return Math.abs(Number(v));
					case 'ROUND': return Math.round(Number(v));
				}
				return v;
			case 'and': return !!ev(n.a, props) && !!ev(n.b, props);
			case 'or': return !!ev(n.a, props) || !!ev(n.b, props);
			case 'not': return !ev(n.a, props);
			case 'isnull': var iv = ev(n.a, props); return iv === null || iv === undefined || iv === '';
			case 'like': var lv = ev(n.a, props); return lv !== null && lv !== undefined && likeRe(ev(n.b, props), n.ci).test(String(lv));
			case 'in': var x = ev(n.a, props); return n.list.some(function (e) { return cmpv(x, ev(e, props)) === 0; });
			case 'between': var bv = ev(n.a, props); return cmpv(bv, ev(n.lo, props)) >= 0 && cmpv(bv, ev(n.hi, props)) <= 0;
			case 'cmp':
				var a = ev(n.a, props), b = ev(n.b, props);
				if ((a === null || a === undefined) && n.o !== '<>' && n.o !== '!=') { return false; }
				var c = cmpv(a, b);
				switch (n.o) {
					case '=': return c === 0;
					case '<>': case '!=': return c !== 0;
					case '<': return c < 0;
					case '>': return c > 0;
					case '<=': return c <= 0;
					case '>=': return c >= 0;
				}
		}
		return false;
	}
	function fields(n, out) {
		out = out || [];
		if (!n) { return out; }
		if (n.k === 'field' && out.indexOf(n.v) < 0) { out.push(n.v); }
		['a', 'b', 'lo', 'hi'].forEach(function (k) { if (n[k]) { fields(n[k], out); } });
		(n.list || []).forEach(function (e) { fields(e, out); });
		return out;
	}
	return {
		/** returns function(properties) -> boolean; empty / '1=1' -> always true */
		compile: function (src) {
			if (src === undefined || src === null || String(src).trim() === '') { return function () { return true; }; }
			if (typeof src === 'function') { return src; }
			var ast = parse(src);
			return function (props) { return !!ev(ast, props || {}); };
		},
		/** throws on invalid syntax; returns the field names used */
		validate: function (src) { return fields(parse(src)); },
		parse: parse
	};
})();

// ------------------------------------------------------------------------------------------------- geometry helpers

var geo = mxn.geo = {
	R: 6371008.8,

	distance: function (lat1, lon1, lat2, lon2) {
		var r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
		var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
		return 2 * geo.R * Math.asin(Math.min(1, Math.sqrt(a)));
	},

	/** length in metres of a [lon,lat] path */
	length: function (coords) {
		var d = 0;
		for (var i = 1; i < coords.length; i++) { d += geo.distance(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]); }
		return d;
	},

	/** geodesic polygon area in m2 of a [lon,lat] ring */
	area: function (ring) {
		var r = Math.PI / 180, a = 0;
		for (var i = 0, n = ring.length; i < n; i++) {
			var p1 = ring[i], p2 = ring[(i + 1) % n];
			a += (p2[0] - p1[0]) * r * (2 + Math.sin(p1[1] * r) + Math.sin(p2[1] * r));
		}
		return Math.abs(a * geo.R * geo.R / 2);
	},

	/** geodesic circle polygon ring around a point */
	circle: function (lat, lon, metres, steps) {
		steps = steps || 64;
		var ring = [];
		for (var i = 0; i <= steps; i++) {
			var d = mxn.util.destination(lat, lon, 360 * i / steps, metres);
			ring.push([d.lon, d.lat]);
		}
		return ring;
	},

	/** all [lon,lat] vertices of a geometry */
	vertices: function (g) {
		var out = [];
		var walk = function (c) { if (typeof c[0] === 'number') { out.push(c); } else { c.forEach(walk); } };
		if (!g) { return out; }
		if (g.type === 'GeometryCollection') { g.geometries.forEach(function (x) { out = out.concat(geo.vertices(x)); }); return out; }
		walk(g.coordinates);
		return out;
	},

	bbox: function (features) {
		var b = [Infinity, Infinity, -Infinity, -Infinity];
		features.forEach(function (f) {
			geo.vertices(f.geometry).forEach(function (c) {
				if (c[0] < b[0]) { b[0] = c[0]; } if (c[1] < b[1]) { b[1] = c[1]; }
				if (c[0] > b[2]) { b[2] = c[0]; } if (c[1] > b[3]) { b[3] = c[1]; }
			});
		});
		return isFinite(b[0]) ? b : null;
	},

	/** representative point of a geometry (centroid of vertices; good enough for labels) */
	center: function (g) {
		if (g && g.type === 'Point') { return g.coordinates; }
		var v = geo.vertices(g);
		if (!v.length) { return null; }
		var x = 0, y = 0;
		v.forEach(function (c) { x += c[0]; y += c[1]; });
		return [x / v.length, y / v.length];
	},

	/** convex hull (monotone chain) of [lon,lat] points */
	hull: function (pts) {
		pts = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
		if (pts.length < 3) { return pts; }
		var cross = function (o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); };
		var lower = [], upper = [], i;
		for (i = 0; i < pts.length; i++) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pts[i]) <= 0) { lower.pop(); } lower.push(pts[i]); }
		for (i = pts.length - 1; i >= 0; i--) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pts[i]) <= 0) { upper.pop(); } upper.push(pts[i]); }
		upper.pop(); lower.pop();
		var h = lower.concat(upper);
		h.push(h[0]);
		return h;
	},

	/**
	 * Buffer polygon of a geometry: exact geodesic circle for points; for lines/polygons the convex hull of the
	 * vertex circles (exact for convex shapes, an outer approximation otherwise -- documented, no topology engine).
	 */
	buffer: function (g, metres) {
		if (g.type === 'Point') { return { type: 'Polygon', coordinates: [geo.circle(g.coordinates[1], g.coordinates[0], metres)] }; }
		var pts = [];
		geo.vertices(g).forEach(function (c) { pts = pts.concat(geo.circle(c[1], c[0], metres, 24)); });
		return { type: 'Polygon', coordinates: [geo.hull(pts)] };
	},

	/** point-in-ring (ray casting) */
	inRing: function (pt, ring) {
		var inside = false;
		for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
			if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) { inside = !inside; }
		}
		return inside;
	},

	/** does geometry g touch the polygon ring (a vertex inside either one, or crossing edges)? Planar, in lon/lat */
	intersects: function (g, ring) {
		var v = geo.vertices(g);
		for (var i = 0; i < v.length; i++) { if (geo.inRing(v[i], ring)) { return true; } }
		var polys = g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(function (p) { return p[0]; }) : [];
		for (var k = 0; k < polys.length; k++) { if (geo.inRing(ring[0], polys[k])) { return true; } }
		var cross = function (a, b, c, d) {
			var o = function (p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); };
			return (o(a, b, c) > 0) !== (o(a, b, d) > 0) && (o(c, d, a) > 0) !== (o(c, d, b) > 0);
		};
		var paths = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? [].concat.apply([], g.coordinates) : [];
		for (var p = 0; p < paths.length; p++) {
			for (var s1 = 1; s1 < paths[p].length; s1++) {
				for (var s2 = 1; s2 < ring.length; s2++) { if (cross(paths[p][s1 - 1], paths[p][s1], ring[s2 - 1], ring[s2])) { return true; } }
			}
		}
		return false;
	},

	/** approximate minimum distance in metres between two geometries (vertex based, 0 when a point lies inside a polygon) */
	near: function (g1, g2) {
		var v1 = geo.vertices(g1), v2 = geo.vertices(g2), best = Infinity;
		var polys = function (g) { return g.type === 'Polygon' ? [g.coordinates[0]] : (g.type === 'MultiPolygon' ? g.coordinates.map(function (p) { return p[0]; }) : []); };
		var p2 = polys(g2), p1 = polys(g1);
		for (var i = 0; i < v1.length; i++) {
			for (var k = 0; k < p2.length; k++) { if (geo.inRing(v1[i], p2[k])) { return 0; } }
			for (var j = 0; j < v2.length; j++) {
				var d = geo.distance(v1[i][1], v1[i][0], v2[j][1], v2[j][0]);
				if (d < best) { best = d; }
			}
		}
		for (var m = 0; m < v2.length && p1.length; m++) {
			for (var q = 0; q < p1.length; q++) { if (geo.inRing(v2[m], p1[q])) { return 0; } }
		}
		return best;
	}
};

// ------------------------------------------------------------------------------------------------- symbols

/** SVG for the point symbols shared by all providers: circle, square, triangle, star, diamond, cross, x, pin */
mxn.symbols = {
	names: ['circle', 'square', 'triangle', 'star', 'diamond', 'cross', 'x', 'pin'],
	svg: function (symbol, fill, size, stroke, strokeWidth) {
		size = size || 14; stroke = stroke || '#ffffff'; strokeWidth = strokeWidth === undefined ? 1.5 : strokeWidth;
		var s = size, h = s / 2, w = strokeWidth, path;
		switch (symbol) {
			case 'square': path = '<rect x="' + w + '" y="' + w + '" width="' + (s - 2 * w) + '" height="' + (s - 2 * w) + '"/>'; break;
			case 'triangle': path = '<polygon points="' + h + ',' + w + ' ' + (s - w) + ',' + (s - w) + ' ' + w + ',' + (s - w) + '"/>'; break;
			case 'diamond': path = '<polygon points="' + h + ',' + w + ' ' + (s - w) + ',' + h + ' ' + h + ',' + (s - w) + ' ' + w + ',' + h + '"/>'; break;
			case 'star':
				var pts = [];
				for (var i = 0; i < 10; i++) {
					var r = i % 2 === 0 ? h - w : (h - w) * 0.45, a = Math.PI / 2 + i * Math.PI / 5;
					pts.push((h + r * Math.cos(a)).toFixed(2) + ',' + (h - r * Math.sin(a)).toFixed(2));
				}
				path = '<polygon points="' + pts.join(' ') + '"/>'; break;
			case 'cross': var t = s / 3; path = '<polygon points="' + t + ',' + w + ' ' + (2 * t) + ',' + w + ' ' + (2 * t) + ',' + t + ' ' + (s - w) + ',' + t + ' ' + (s - w) + ',' + (2 * t) + ' ' + (2 * t) + ',' + (2 * t) + ' ' + (2 * t) + ',' + (s - w) + ' ' + t + ',' + (s - w) + ' ' + t + ',' + (2 * t) + ' ' + w + ',' + (2 * t) + ' ' + w + ',' + t + ' ' + t + ',' + t + '"/>'; break;
			case 'x': path = '<path d="M' + w * 2 + ' ' + w * 2 + 'L' + (s - w * 2) + ' ' + (s - w * 2) + 'M' + (s - w * 2) + ' ' + w * 2 + 'L' + w * 2 + ' ' + (s - w * 2) + '" stroke-width="' + Math.max(2, s / 5) + '" stroke="' + fill + '"/>'; break;
			case 'pin': return '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(s * 0.62) + '" height="' + s + '" viewBox="0 0 25 41"><path d="M12.5 0C5.6 0 0 5.6 0 12.5 0 21.9 12.5 41 12.5 41S25 21.9 25 12.5C25 5.6 19.4 0 12.5 0z" fill="' + fill + '" stroke="' + stroke + '"/><circle cx="12.5" cy="12.5" r="5" fill="#fff"/></svg>';
			default: path = '<circle cx="' + h + '" cy="' + h + '" r="' + (h - w) + '"/>';
		}
		return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '"><g fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + w + '">' + path + '</g></svg>';
	},
	dataUrl: function (symbol, fill, size, stroke, strokeWidth) {
		return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(mxn.symbols.svg(symbol, fill, size, stroke, strokeWidth));
	}
};

/** colour ramps (ColorBrewer-like, colour-blind safe first) used by classify() and heatmap() */
mxn.ramps = {
	// ten hues far apart, mid lightness (mxn's own: hue / saturation / lightness)
	categorical: [[212, 48, 48], [30, 86, 56], [356, 70, 58], [174, 34, 56], [112, 40, 46], [48, 76, 58], [292, 26, 58], [342, 80, 78], [24, 22, 46], [30, 8, 70]].map(function (x) {
		var sat = x[1] / 100, l = x[2] / 100, a = sat * Math.min(l, 1 - l);
		var f = function (n) { var k = (n + x[0] / 30) % 12; var v = Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); return (v < 16 ? '0' : '') + v.toString(16); };
		return '#' + f(0) + f(8) + f(4);
	}),
	sequential: function (from, to, n) {
		var a = mxn.util.parseColor(from), b = mxn.util.parseColor(to), out = [];
		for (var i = 0; i < n; i++) {
			var t = n === 1 ? 0 : i / (n - 1);
			out.push(new mxn.util.Color(Math.round(a.r + (b.r - a.r) * t), Math.round(a.g + (b.g - a.g) * t), Math.round(a.b + (b.b - a.b) * t)).getHexColor());
		}
		return out;
	}
};

// ------------------------------------------------------------------------------------------------- loaders

/**
 * Pages opened from file:// cannot fetch() local files. Every data file in data/ therefore has a .js companion
 * (world-cities.geojson -> world-cities.geojson.js, written by npm run build) that registers window.mxnData['<file name>']; it is loaded with a <script> tag,
 * which file:// allows. Works for your own files too: put (window.mxnData = window.mxnData || {})['x.geojson'] = {...}
 * in x.geojson.js next to x.geojson.
 */
function localFallback(url, err) {
	var isLocal = typeof location !== 'undefined' && location.protocol === 'file:' && !/^https?:/i.test(url);
	if (!isLocal) { return Promise.reject(err); }
	var name = String(url).split(/[?#]/)[0].split('/').pop();
	var store = window.mxnData = window.mxnData || {};
	if (store[name] !== undefined) { return Promise.resolve(store[name]); }
	var js = String(url).split(/[?#]/)[0] + '.js';
	return mxn.util.loadScript(js).then(function () {
		if (store[name] === undefined) { throw err; }
		return store[name];
	}, function () { throw new Error(err.message + ' -- pages opened from file:// cannot fetch() files; add ' + js.split('/').pop() + ' (see mxn.data.js)'); });
}

function isLocalFile(url) {
	return typeof location !== 'undefined' && location.protocol === 'file:' && !/^https?:/i.test(url);
}

function fetchJSON(url, opts) {
	if (isLocalFile(url)) { return localFallback(url, new Error('file:// page')); }
	return fetch(url, opts).then(function (r) {
		if (!r.ok) { throw new Error('HTTP ' + r.status + ' for ' + url); }
		return r.json();
	})['catch'](function (e) { return localFallback(url, e); });
}

function fetchText(url) {
	if (isLocalFile(url)) { return localFallback(url, new Error('file:// page')); }
	return fetch(url).then(function (r) {
		if (!r.ok) { throw new Error('HTTP ' + r.status + ' for ' + url); }
		return r.text();
	})['catch'](function (e) { return localFallback(url, e); });
}

function normalise(fc) {
	if (!fc) { return { type: 'FeatureCollection', features: [] }; }
	if (Array.isArray(fc)) { fc = { type: 'FeatureCollection', features: fc }; }
	if (fc.type === 'Feature') { fc = { type: 'FeatureCollection', features: [fc] }; }
	if (fc.type && fc.type !== 'FeatureCollection' && fc.coordinates) { fc = { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: fc, properties: {} }] }; }
	var n = 0;
	fc.features = (fc.features || []).filter(function (f) { return f && f.geometry; }).map(function (f) {
		f.properties = f.properties || {};
		n += 1;
		f.__mxnId = f.id !== undefined && f.id !== null ? String(f.id) : (f.properties.OBJECTID !== undefined ? String(f.properties.OBJECTID) : 'f' + n);
		return f;
	});
	return fc;
}

/** OSM Overpass JSON (out geom) -> GeoJSON; nodes -> Point, ways -> LineString / Polygon (closed + area-ish tags) */
function overpassToGeoJSON(data) {
	var AREA = /^(building|landuse|leisure|natural|amenity|area|place|water|waterway=riverbank|park|shop|tourism)$/;
	var feats = [];
	(data.elements || []).forEach(function (e) {
		var props = mxn.util.merge({ osm_id: e.type + '/' + e.id }, e.tags || {});
		if (e.type === 'node' && typeof e.lat === 'number') {
			feats.push({ type: 'Feature', id: e.type + '/' + e.id, geometry: { type: 'Point', coordinates: [e.lon, e.lat] }, properties: props });
		}
		else if (e.type === 'way' && e.geometry) {
			var c = e.geometry.map(function (p) { return [p.lon, p.lat]; });
			var closed = c.length > 3 && c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1];
			var isArea = closed && Object.keys(e.tags || {}).some(function (k) { return AREA.test(k) || (k === 'area' && e.tags[k] === 'yes'); });
			feats.push({ type: 'Feature', id: e.type + '/' + e.id, geometry: isArea ? { type: 'Polygon', coordinates: [c] } : { type: 'LineString', coordinates: c }, properties: props });
		}
		else if (e.type === 'relation' && e.members) {
			var outers = e.members.filter(function (m) { return m.role === 'outer' && m.geometry; }).map(function (m) { return m.geometry.map(function (p) { return [p.lon, p.lat]; }); });
			if (outers.length) {
				feats.push({ type: 'Feature', id: e.type + '/' + e.id, geometry: { type: 'MultiLineString', coordinates: outers }, properties: props });
			}
		}
	});
	return { type: 'FeatureCollection', features: feats };
}

function csvToGeoJSON(text, opts) {
	opts = opts || {};
	var rows = [], row = [], cell = '', q = false;
	for (var i = 0; i < text.length; i++) {
		var ch = text[i];
		if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else { q = false; } } else { cell += ch; } }
		else if (ch === '"') { q = true; }
		else if (ch === ',' || ch === ';' || ch === '\t') { row.push(cell); cell = ''; }
		else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') { i++; } row.push(cell); rows.push(row); row = []; cell = ''; }
		else { cell += ch; }
	}
	if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
	rows = rows.filter(function (r) { return r.length > 1 || (r[0] || '').trim() !== ''; });
	var head = rows.shift() || [];
	var find = function (cands) { for (var k = 0; k < head.length; k++) { if (cands.indexOf(head[k].trim().toLowerCase()) >= 0) { return k; } } return -1; };
	var la = opts.latField ? head.indexOf(opts.latField) : find(['lat', 'latitude', 'y', 'lat_dd']);
	var lo = opts.lonField ? head.indexOf(opts.lonField) : find(['lon', 'lng', 'long', 'longitude', 'x', 'lon_dd']);
	if (la < 0 || lo < 0) { throw new Error('CSV needs latitude/longitude columns (lat, lon, latitude, longitude, x, y)'); }
	return {
		type: 'FeatureCollection',
		features: rows.map(function (r) {
			var p = {};
			head.forEach(function (h, k) { var v = r[k]; p[h] = v !== undefined && v !== '' && !isNaN(Number(v)) ? Number(v) : v; });
			return { type: 'Feature', geometry: { type: 'Point', coordinates: [Number(r[lo]), Number(r[la])] }, properties: p };
		}).filter(function (f) { return !isNaN(f.geometry.coordinates[0]) && !isNaN(f.geometry.coordinates[1]); })
	};
}

/** ArcGIS FeatureServer layer url (.../FeatureServer/0) -> GeoJSON via the REST query endpoint (paged) */
function loadFeatureService(o) {
	var base = String(o.url).replace(/\/+$/, '').replace(/\/query$/, '');
	if (!/\/(FeatureServer|MapServer)\/\d+$/i.test(base)) { base += '/0'; }
	var max = o.maxFeatures || 2000, out = [];
	var token = mxn.keys.get('esri');
	function page(offset) {
		var qs = 'where=' + encodeURIComponent(o.where || '1=1') + '&outFields=*&outSR=4326&f=geojson&resultOffset=' + offset +
			'&resultRecordCount=' + Math.min(1000, max - out.length) + (token ? '&token=' + encodeURIComponent(token) : '');
		return fetchJSON(base + '/query?' + qs).then(function (fc) {
			if (fc.error) { throw new Error('ArcGIS: ' + (fc.error.message || JSON.stringify(fc.error))); }
			out = out.concat(fc.features || []);
			var more = fc.properties && fc.properties.exceededTransferLimit || fc.exceededTransferLimit;
			if (more && out.length < max && (fc.features || []).length) { return page(offset + fc.features.length); }
			return { type: 'FeatureCollection', features: out };
		});
	}
	return page(0);
}

/** the GeoJSON output format name each server family understands (GML is the fallback for everything else) */
var WFS_JSON = { geoserver: 'application/json', mapserver: 'geojson', qgis: 'application/geo+json', deegree: 'application/geo+json', geonode: 'application/json' };

/**
 * OGC WFS 1.0 / 1.1 / 2.0 from any server (GeoServer, MapServer, QGIS Server, deegree, ArcGIS Server, GeoNode ...).
 * o: { url, typeName, version ('2.0.0'), server ('geoserver' | 'mapserver' | 'qgis' | 'deegree'), outputFormat ('gml' to skip
 *      JSON), maxFeatures, bbox ([w,s,e,n] or 'view'), cql (GeoServer CQL_FILTER), axis ('latlon' | 'lonlat' for odd GML) }
 * Asks for GeoJSON; when the server cannot send it, asks again for GML and converts it (mxn.data.gmlToGeoJSON).
 */
function loadWFS(o, map) {
	var url = String(o.url), version = o.version || '2.0.0', v2 = /^2/.test(version);
	var sep = url.indexOf('?') >= 0 ? '&' : '?';
	var fmt = o.outputFormat || WFS_JSON[o.server] || 'application/json';
	function build(format) {
		if (/request=getfeature/i.test(url)) { return url; }
		var q = url + sep + 'service=WFS&version=' + version + '&request=GetFeature&' + (v2 ? 'typeNames=' : 'typeName=') +
			encodeURIComponent(o.typeName || o.typeNames || o.layer || '') + '&srsName=EPSG:4326&' + (v2 ? 'count=' : 'maxFeatures=') + (o.maxFeatures || 2000);
		if (format && format !== 'gml') { q += '&outputFormat=' + encodeURIComponent(format); }
		var bbox = o.bbox === 'view' && map ? (function (b) { return [b.sw.lon, b.sw.lat, b.ne.lon, b.ne.lat]; })(map.getBounds()) : o.bbox;
		// WFS 1.1/2.0 read EPSG:4326 boxes as lat/lon; 1.0 as lon/lat
		if (bbox) { q += '&bbox=' + (version === '1.0.0' ? bbox.join(',') : [bbox[1], bbox[0], bbox[3], bbox[2]].join(',') + ',urn:ogc:def:crs:EPSG::4326'); }
		if (o.cql) { q += '&CQL_FILTER=' + encodeURIComponent(o.cql); }
		return q;
	}
	function read(format) {
		return fetchText(build(format)).then(function (text) {
			if (typeof text === 'object') { return text; }   // file:// companion
			var t = String(text).replace(/^﻿/, '').trim();
			if (t.charAt(0) === '{') { return JSON.parse(t); }
			if (/<(\w+:)?(ExceptionReport|ServiceExceptionReport|Exception)\b/.test(t.slice(0, 600))) {
				var m = t.match(/<(?:\w+:)?(?:ExceptionText|ServiceException)[^>]*>([\s\S]*?)<\//);
				var msg = m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : 'service exception';
				if (format !== 'gml' && /format/i.test(msg)) { return read('gml'); }    // no GeoJSON on this server: GML then
				throw new Error('WFS: ' + msg);
			}
			if (t.charAt(0) === '<') { return gmlToGeoJSON(t, { axis: o.axis, version: version }); }
			throw new Error('WFS: unexpected answer (' + t.slice(0, 80) + ')');
		}, function (e) {
			// some servers (MapServer) answer an unknown outputFormat with HTTP 400: try GML before giving up
			if (format !== 'gml' && !o.outputFormat && /HTTP 400/.test(e.message)) { return read('gml'); }
			throw e;
		});
	}
	return read(fmt);
}

/**
 * GML 2 / 3 / 3.2 (WFS GetFeature answers, .gml files) -> GeoJSON. Points, lines, polygons, multi-geometries, curves and
 * surfaces made of linear segments; attributes are the simple child elements of each feature.
 * Axis order: WFS 1.0 and http://www.opengis.net/gml/srs/epsg.xml#4326 are lon/lat; EPSG:4326 in WFS 1.1/2.0 and
 * urn:ogc:def:crs:EPSG::4326 are lat/lon; EPSG:3857/900913 coordinates are converted to degrees. opts.axis overrides.
 */
function gmlToGeoJSON(xml, opts) {
	opts = opts || {};
	if (typeof DOMParser === 'undefined') { throw new Error('GML needs a browser (DOMParser)'); }
	var doc = typeof xml === 'string' ? new DOMParser().parseFromString(xml, 'application/xml') : xml;
	if (doc.getElementsByTagName('parsererror').length) { throw new Error('GML: not valid XML'); }
	var GML = /^http:\/\/www\.opengis\.net\/gml/;
	var GEOM = /^(Point|LineString|LinearRing|Polygon|MultiPoint|MultiLineString|MultiCurve|MultiPolygon|MultiSurface|MultiGeometry|Curve|Surface|Envelope|Box)$/;
	var kids = function (el) { var out = []; for (var c = el.firstElementChild; c; c = c.nextElementSibling) { out.push(c); } return out; };
	var first = function (el, names) { var list = el.getElementsByTagNameNS('*', names); return list.length ? list[0] : null; };
	function srsOf(el) {
		for (var e = el; e && e.getAttribute; e = e.parentNode) { var s = e.getAttribute('srsName'); if (s) { return s; } }
		return '';
	}
	function order(srs) {
		if (opts.axis) { return opts.axis; }
		if (/3857|900913|102100/.test(srs)) { return 'mercator'; }
		if (/epsg\.xml#4326/i.test(srs) || /CRS84/i.test(srs)) { return 'lonlat'; }
		if (/4326/.test(srs)) { return opts.version === '1.0.0' ? 'lonlat' : 'latlon'; }
		return opts.version === '1.0.0' || !opts.version ? 'lonlat' : 'latlon';
	}
	function coords(el, ax) {
		var dim = Number(el.getAttribute('srsDimension') || (el.parentNode && el.parentNode.getAttribute && el.parentNode.getAttribute('srsDimension')) || 2);
		var out = [], txt, n, i;
		var pl = first(el, 'posList');
		if (el.localName === 'posList' || pl) {
			n = String((pl || el).textContent).trim().split(/\s+/).map(Number);
			if (pl && pl.getAttribute('srsDimension')) { dim = Number(pl.getAttribute('srsDimension')); }
			for (i = 0; i + 1 < n.length; i += dim) { out.push([n[i], n[i + 1]]); }
		}
		else if ((txt = first(el, 'coordinates')) || el.localName === 'coordinates') {
			String((txt || el).textContent).trim().split(/\s+/).forEach(function (pair) { var p = pair.split(','); out.push([Number(p[0]), Number(p[1])]); });
			ax = ax === 'latlon' && opts.version !== '1.0.0' && !opts.axis ? 'lonlat' : ax;   // gml:coordinates is GML 2 (x,y)
		}
		else {
			var pos = el.getElementsByTagNameNS('*', 'pos');
			if (pos.length) { for (i = 0; i < pos.length; i++) { n = pos[i].textContent.trim().split(/\s+/).map(Number); out.push([n[0], n[1]]); } }
			else {
				var c = el.getElementsByTagNameNS('*', 'coord');
				for (i = 0; i < c.length; i++) { out.push([Number(first(c[i], 'X').textContent), Number(first(c[i], 'Y').textContent)]); }
			}
		}
		return out.map(function (p) {
			if (ax === 'latlon') { return [p[1], p[0]]; }
			if (ax === 'mercator') { return [p[0] / 20037508.34 * 180, Math.atan(Math.exp(p[1] / 6378137)) * 360 / Math.PI - 90]; }
			return p;
		});
	}
	function rings(poly, ax) {
		var out = [];
		kids(poly).forEach(function (k) {
			if (/^(exterior|outerBoundaryIs|interior|innerBoundaryIs)$/.test(k.localName)) {
				var r = coords(k, ax);
				if (/^(exterior|outerBoundaryIs)$/.test(k.localName)) { out.unshift(r); } else { out.push(r); }
			}
		});
		return out;
	}
	function parts(el, member, ax, fn) {
		var out = [];
		kids(el).forEach(function (m) {
			if (member.test(m.localName)) { kids(m).forEach(function (g) { var v = fn(g, ax); if (v) { out.push(v); } }); }
		});
		return out;
	}
	function lineOf(g, ax) { return /^(LineString|Curve|LinearRing)$/.test(g.localName) ? coords(g, ax) : null; }
	function polyOf(g, ax) {
		if (g.localName === 'Polygon') { return rings(g, ax); }
		if (g.localName === 'Surface') { var p = first(g, 'PolygonPatch'); return p ? rings(p, ax) : null; }
		return null;
	}
	function geometry(g) {
		var ax = order(srsOf(g));
		switch (g.localName) {
			case 'Point': return { type: 'Point', coordinates: coords(g, ax)[0] };
			case 'LineString': case 'Curve': case 'LinearRing': return { type: 'LineString', coordinates: coords(g, ax) };
			case 'Polygon': case 'Surface': return { type: 'Polygon', coordinates: polyOf(g, ax) };
			case 'Envelope': case 'Box':
				var lc = first(g, 'lowerCorner'), uc = first(g, 'upperCorner'), c;
				if (lc && uc) {
					c = [lc, uc].map(function (e) { var n = e.textContent.trim().split(/\s+/).map(Number); return ax === 'latlon' ? [n[1], n[0]] : [n[0], n[1]]; });
				} else { c = coords(g, ax); }
				if (c.length < 2) { return null; }
				return { type: 'Polygon', coordinates: [[[c[0][0], c[0][1]], [c[1][0], c[0][1]], [c[1][0], c[1][1]], [c[0][0], c[1][1]], [c[0][0], c[0][1]]]] };
			case 'MultiPoint': return { type: 'MultiPoint', coordinates: parts(g, /^pointMembers?$/, ax, function (p) { return p.localName === 'Point' ? coords(p, ax)[0] : null; }) };
			case 'MultiLineString': case 'MultiCurve': return { type: 'MultiLineString', coordinates: parts(g, /^(lineStringMember|curveMembers?)$/, ax, lineOf) };
			case 'MultiPolygon': case 'MultiSurface': return { type: 'MultiPolygon', coordinates: parts(g, /^(polygonMember|surfaceMembers?)$/, ax, polyOf) };
			case 'MultiGeometry':
				return { type: 'GeometryCollection', geometries: parts(g, /^geometryMembers?$/, ax, function (x) { return GML.test(x.namespaceURI) && GEOM.test(x.localName) ? geometry(x) : null; }) };
		}
		return null;
	}
	function feature(el) {
		var props = {}, geom = null;
		kids(el).forEach(function (k) {
			if (GML.test(k.namespaceURI) && /^(boundedBy|name|description)$/.test(k.localName)) { return; }
			var g = k.firstElementChild;
			if (g && GML.test(g.namespaceURI) && GEOM.test(g.localName)) { if (!geom) { geom = geometry(g); } return; }
			if (!k.firstElementChild) {
				var v = k.textContent;
				props[k.localName] = v !== '' && !isNaN(Number(v)) && !/^0\d/.test(v) ? Number(v) : v;
			}
		});
		var id = el.getAttribute('gml:id') || el.getAttribute('fid') || el.getAttributeNS('http://www.opengis.net/gml/3.2', 'id') || undefined;
		return geom ? { type: 'Feature', id: id, geometry: geom, properties: props } : null;
	}
	var feats = [];
	var root = doc.documentElement;
	var members = root.getElementsByTagNameNS('*', 'featureMember');
	var collect = function (list, plural) {
		for (var i = 0; i < list.length; i++) {
			(plural ? kids(list[i]) : [list[i].firstElementChild]).forEach(function (f) { if (f) { var x = feature(f); if (x) { feats.push(x); } } });
		}
	};
	collect(members, false);
	collect(root.getElementsByTagNameNS('*', 'featureMembers'), true);
	if (!feats.length) { collect(root.getElementsByTagNameNS('*', 'member'), false); }   // WFS 2.0 wfs:member
	return { type: 'FeatureCollection', features: feats };
}

/**
 * OGC API - Features (the JSON/REST successor of WFS): GeoServer, pygeoapi, QGIS Server (/wfs3), MapServer 8, ldproxy,
 * ArcGIS Enterprise. o: { url: '.../collections/{id}' or '.../collections/{id}/items' or the API root + collection,
 * maxFeatures, bbox ([w,s,e,n] or 'view'), filter (CQL2 text, where the server supports it), format ('json') }
 * Follows the "next" links until maxFeatures.
 */
function loadOgcFeatures(o, map) {
	var base = String(o.url).replace(/\/+$/, '').split('?')[0];
	var extra = String(o.url).indexOf('?') >= 0 ? String(o.url).split('?')[1] : '';
	var items = /\/items(\.json|\.geojson)?$/.test(base) ? base : (o.collection ? base + '/collections/' + encodeURIComponent(o.collection) + '/items' :
		(/\/collections\/[^/]+$/.test(base) ? base + '/items' : null));
	if (!items) { return Promise.reject(new Error('OGC API Features: give the collection url (.../collections/{id}) or url + collection')); }
	var max = o.maxFeatures || 2000, out = [];
	var bbox = o.bbox === 'view' && map ? (function (b) { return [b.sw.lon, b.sw.lat, b.ne.lon, b.ne.lat]; })(map.getBounds()) : o.bbox;
	var qs = [extra, o.format === false ? '' : 'f=' + encodeURIComponent(o.format || 'json'), 'limit=' + Math.min(o.pageSize || 500, max),
		bbox ? 'bbox=' + bbox.join(',') : '', o.filter ? 'filter=' + encodeURIComponent(o.filter) + '&filter-lang=cql2-text' : ''].filter(Boolean).join('&');
	function page(url) {
		return fetchJSON(url, { headers: { Accept: 'application/geo+json, application/json;q=0.9' } }).then(function (fc) {
			out = out.concat(fc.features || []);
			var next = (fc.links || []).filter(function (l) { return l.rel === 'next' && (!l.type || /json/.test(l.type)); })[0];
			if (next && out.length < max && (fc.features || []).length) { return page(new URL(next.href, url).href); }
			return { type: 'FeatureCollection', features: out.slice(0, max) };
		});
	}
	return page(items + (qs ? '?' + qs : ''));
}

var OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

/** OpenStreetMap through Overpass: o.query (full Overpass QL) or o.tags ('building', 'amenity=cafe', ...) in the map extent */
function loadOverpass(o, map) {
	var q = o.query;
	if (!q) {
		var b = map.getBounds();
		var areaDeg = (b.ne.lat - b.sw.lat) * (b.ne.lon - b.sw.lon);
		if (areaDeg > (o.maxArea || 0.05)) {
			return Promise.reject(new Error('Zoom in first: OpenStreetMap queries are limited to small areas (Overpass fair use). Current view is ' + areaDeg.toFixed(3) + ' square degrees.'));
		}
		var bbox = [b.sw.lat, b.sw.lon, b.ne.lat, b.ne.lon].map(function (v) { return v.toFixed(5); }).join(',');
		var tags = (Array.isArray(o.tags) ? o.tags : String(o.tags || 'building').split(/\s*;\s*/)).map(function (t) {
			var kv = t.split('=');
			return kv.length > 1 ? '["' + kv[0] + '"="' + kv.slice(1).join('=') + '"]' : '["' + kv[0] + '"]';
		});
		q = '[out:json][timeout:25];(' + tags.map(function (t) { return 'nwr' + t + '(' + bbox + ');'; }).join('') + ');out geom ' + (o.maxFeatures || 2000) + ';';
	}
	// the public Overpass servers are often "at capacity": try each mirror with POST and GET, three rounds with a growing
	// pause, then o.fallback (a GeoJSON snapshot url) if one is given
	var endpoints = o.endpoint ? [o.endpoint] : (mxn.config.overpassEndpoints || OVERPASS);
	var tries = [];
	endpoints.forEach(function (e) { tries.push([e, 'POST'], [e, 'GET']); });
	var budget = o.timeout || 25000, t0 = Date.now();   // total time for all tries, then the fallback
	function once(t) {
		var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
		var timer = ctl ? setTimeout(function () { ctl.abort(); }, Math.max(1000, Math.min(15000, budget - (Date.now() - t0)))) : null;
		var req = t[1] === 'POST' ? fetch(t[0], { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl && ctl.signal }) :
			fetch(t[0] + '?data=' + encodeURIComponent(q), { signal: ctl && ctl.signal });
		return req.then(function (r) {
			clearTimeout(timer);
			if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) { throw new Error('busy'); }
			return r.json();
		}, function (e) { clearTimeout(timer); throw e; });
	}
	function giveUp() {
		if (o.fallback) {
			if (window.console) { console.warn('mxn: the Overpass servers are busy -- using the snapshot ' + o.fallback); }
			return fetchJSON(o.fallback).then(function (fc) { fc.snapshot = true; return fc; });
		}
		return Promise.reject(new Error('The OpenStreetMap Overpass servers are busy -- try again in a minute (or give a fallback snapshot / mxn.config.overpassEndpoints)'));
	}
	function ask(i, round) {
		if (Date.now() - t0 > budget) { return giveUp(); }
		if (i >= tries.length) {
			if (round < 2) { return new Promise(function (r) { setTimeout(r, 2000 * (round + 1)); }).then(function () { return ask(0, round + 1); }); }
			return giveUp();
		}
		return once(tries[i]).then(overpassToGeoJSON, function () { return ask(i + 1, round); });
	}
	return ask(0, 0);
}

mxn.data = {
	loaders: {
		geojson: function (o) { return o.data ? Promise.resolve(o.data) : fetchJSON(o.url); },
		wfs: loadWFS,
		ogcapi: loadOgcFeatures,
		gml: function (o) { return o.data ? Promise.resolve(gmlToGeoJSON(o.data, o)) : fetchText(o.url).then(function (t) { return typeof t === 'object' ? t : gmlToGeoJSON(t, o); }); },
		featureservice: loadFeatureService,
		overpass: loadOverpass,
		csv: function (o) {
			var p = o.data ? Promise.resolve(o.data) : fetchText(o.url);
			return p.then(function (t) { return typeof t === 'string' ? csvToGeoJSON(t, o) : t; });
		}
	},
	overpassToGeoJSON: overpassToGeoJSON,
	csvToGeoJSON: csvToGeoJSON,
	gmlToGeoJSON: gmlToGeoJSON,
	normalise: normalise,
	fetchJSON: fetchJSON,
	fetchText: fetchText,
	/** server-rendered sources: drawn by the provider, no features on the client */
	serverRendered: ['wms', 'xyz', 'mapservice', 'kml', '3dtiles', 'scene', 'model'],
	/** 3D sources, drawn by the 3D module of each engine (dataNative3D) */
	threeD: ['3dtiles', 'scene', 'model']
};

// ------------------------------------------------------------------------------------------------- DataLayer

var DEFAULT_STYLE = { color: '#3b82f6', fillColor: null, fillOpacity: 0.25, width: 2, opacity: 1, size: 12, symbol: 'circle', dash: null };
var SELECT_STYLE = { color: '#00e5ff', width: 4, fillOpacity: 0.45 };
var layerSeq = 0;

/**
 * @constructor
 * @param {mxn.Mapstraction} map
 * @param {Object} o { type, url | data, name, id, style, label, popup, where, typeName, tags, query, maxFeatures, zoomTo, minZoom, maxZoom }
 */
var DataLayer = mxn.DataLayer = function (map, o) {
	layerSeq += 1;
	this.map = map;
	this.options = o;
	this.type = o.type || 'geojson';
	this.id = o.id || ('layer' + layerSeq);
	this.name = o.name || o.title || this.id;
	this.style = mxn.util.merge(mxn.util.merge({}, DEFAULT_STYLE), o.style || {});
	this.label = o.label ? (typeof o.label === 'string' ? { field: o.label } : o.label) : null;
	this.popup = o.popup === false ? false : (o.popup || true);   // true, an html template with {field} or a function(feature)
	this.visible = o.visible !== false;
	this.opacity = typeof o.opacity === 'number' ? o.opacity : 1;
	this.minZoom = o.minZoom; this.maxZoom = o.maxZoom;
	this.features = { type: 'FeatureCollection', features: [] };
	this.selection = {};
	this.filterFn = null; this.filterWhere = null;
	this.classes = null;
	this.handle = null;
	this.native = false;
	this.edits = { adds: [], updates: {}, deletes: [] };
	mxn.addEvents(this, ['loaded', 'changed', 'selectionChanged', 'featureClick', 'edited', 'saved']);
};

DataLayer.prototype = {
	/** features currently drawn (after filter) */
	visibleFeatures: function () {
		var f = this.filterFn;
		return f ? this.features.features.filter(function (x) { return f(x.properties); }) : this.features.features;
	},

	/** effective style for one feature: base -> classes -> per-feature -> selection */
	styleFor: function (f) {
		var s = mxn.util.merge({}, this.style);
		s.fillColor = s.fillColor || s.color;
		if (this.classes) {
			var c = this.classes.colorFor(f.properties[this.classes.field]);
			if (c) { s.color = c; s.fillColor = c; }
		}
		if (f.properties.__mxnStyle) { mxn.util.merge(s, f.properties.__mxnStyle); }
		if (this.selection[f.__mxnId]) { s = mxn.util.merge(s, SELECT_STYLE); s.selected = true; }
		return s;
	},

	/**
	 * 3D: { height, base } in metres for a feature, or null when the layer is flat. style.height (and style.base) are
	 * a number, a field name ('floors' or '{floors}') or function (properties, feature); style.heightScale multiplies.
	 */
	heightFor: function (f) {
		var s = this.styleFor(f);
		if (s.height === null || s.height === undefined || s.height === false) { return null; }
		var val = function (v) {
			if (typeof v === 'function') { return Number(v(f.properties, f)); }
			if (typeof v === 'string') { var k = v.replace(/^\{|\}$/g, ''); return f.properties.hasOwnProperty(k) ? Number(f.properties[k]) : Number(v); }
			return Number(v);
		};
		var h = val(s.height) * (s.heightScale || 1);
		if (!isFinite(h)) { return null; }
		var b = s.base !== undefined && s.base !== null ? val(s.base) * (s.heightScale || 1) : 0;
		return { height: Math.max(0, h), base: isFinite(b) ? Math.max(0, b) : 0, symbol: s.symbol3D || null, radius: s.radius || null };
	},

	/** extrude polygons (and points, as columns) by a field or a number of metres: layer.extrude('floors', { scale: 3 }) */
	extrude: function (height, opts) {
		opts = opts || {};
		var st = { height: height === undefined ? 'height' : height, heightScale: opts.scale || 1, base: opts.base || 0 };
		if (opts.radius) { st.radius = opts.radius; }
		if (opts.symbol) { st.symbol3D = opts.symbol; }
		return this.setStyle(st);
	},

	/** back to flat drawing */
	flatten: function () {
		this.style.height = null; this.style.symbol3D = null;
		return this.redraw();
	},

	/**
	 * 3D objects for the points of the layer (3D views): every point becomes a glTF model, or on ArcGIS a symbol of Esri's
	 * 3D library. Values are numbers / strings, '{field}' or function (properties, feature):
	 *   { url: 'plane.glb' | '{model}', scale: 2, size: 12 (metres tall; ArcGIS, MapLibre, Google), heading: '{course}',
	 *     altitude: 300, webStyle: 'EsriRecreationStyle', name: 'Swing' | '{kind}' }
	 * webStyle names an Esri web style (ArcGIS only: EsriRealisticTransportationStyle, EsriRecreationStyle,
	 * EsriRealisticStreetSceneStyle, EsriRealisticTreesStyle, EsriLowPolyVegetationStyle ...); other maps use url, or keep
	 * their 2D symbol when there is none. setModel(null) goes back to symbols.
	 */
	setModel: function (spec) {
		this.style.model = spec || null;
		return this.redraw();
	},

	/** resolved 3D object of a point feature, or null */
	modelFor: function (f) {
		var m = this.style.model;
		if (!m || !f.geometry || f.geometry.type !== 'Point') { return null; }
		var val = function (x, num) {
			if (typeof x === 'function') { x = x(f.properties, f); }
			else if (typeof x === 'string' && /^\{.+\}$/.test(x)) { x = f.properties[x.slice(1, -1)]; }
			if (!num) { return x === undefined || x === null || x === '' ? null : x; }
			return x === undefined || x === null || x === '' || isNaN(Number(x)) ? null : Number(x);
		};
		var c = f.geometry.coordinates;
		return { url: val(m.url), webStyle: m.webStyle || null, name: val(m.name), scale: val(m.scale, true) || 1, size: val(m.size, true),
			heading: val(m.heading, true) || 0, altitude: val(m.altitude, true) || (c.length > 2 && this.style.elevation === 'absolute' ? c[2] : 0),
			lat: c[1], lon: c[0], id: f.__mxnId };
	},

	/** moves the model of a model layer (map.addModel): moveModel({ lat, lon, altitude, heading }) -- for animations */
	moveModel: function (pos) {
		var o = this.options;
		['lat', 'lon', 'altitude', 'heading', 'pitch', 'roll'].forEach(function (k) { if (typeof pos[k] === 'number') { o[k] = pos[k]; } });
		this.map.providerHook('dataModelMove3D', [this, o], null);
		return this;
	},

	/** 3D point symbols: 'cylinder' | 'cone' | 'sphere' | 'cube' | 'column', sized by opts.height (field or metres) and opts.radius (m) */
	setSymbol3D: function (shape, opts) {
		opts = opts || {};
		return this.setStyle({ symbol3D: shape || 'cylinder', height: opts.height !== undefined ? opts.height : (this.style.height || 1000),
			heightScale: opts.scale || this.style.heightScale || 1, radius: opts.radius || this.style.radius || 1000 });
	},

	labelFor: function (f) {
		if (!this.label) { return null; }
		var v = f.properties[this.label.field];
		return v === undefined || v === null ? null : String(v);
	},

	popupFor: function (f) {
		if (!this.popup || this.map.popupsMuted) { return null; }
		if (typeof this.popup === 'function') { return this.popup(f); }
		if (typeof this.popup === 'string') {
			return this.popup.replace(/\{([^}]+)\}/g, function (m, k) { return mxn.util.escapeHTML(f.properties[k]); });
		}
		var rows = Object.keys(f.properties).filter(function (k) { return k.indexOf('__mxn') !== 0; }).slice(0, 25).map(function (k) {
			return '<tr><th style="text-align:left;padding-right:8px;color:#555">' + mxn.util.escapeHTML(k) + '</th><td>' + mxn.util.escapeHTML(f.properties[k]) + '</td></tr>';
		});
		return '<div class="mxn-popup"><strong>' + mxn.util.escapeHTML(this.name) + '</strong><table style="font-size:12px">' + rows.join('') + '</table></div>';
	},

	/** (re)draw on the map: provider data module if there is one, else generic markers/polylines */
	redraw: function () {
		var ms = this.map;
		if (this.native) {
			ms.providerHook('dataNativeUpdate', [this]);
		}
		else if (ms.invoker.has('dataDraw')) {
			this.handle = ms.invoker.go('dataDraw', [this]);
		}
		else {
			genericDraw(this);
		}
		this.applyZoomRange();
		this.changed.fire({ layer: this });
		return this;
	},

	setData: function (fc) {
		this.features = normalise(fc);
		return this.redraw();
	},

	/** field names and types (from the first 200 features, or the service metadata) */
	fields: function () {
		if (this.nativeFields) { return this.nativeFields; }
		var seen = {};
		this.features.features.slice(0, 200).forEach(function (f) {
			Object.keys(f.properties).forEach(function (k) {
				if (k.indexOf('__mxn') === 0) { return; }
				var v = f.properties[k];
				var t = v === null || v === undefined ? null : (typeof v === 'number' ? 'number' : (typeof v === 'boolean' ? 'boolean' : 'string'));
				if (!seen[k] || (!seen[k].type && t)) { seen[k] = { name: k, type: t || 'string' }; }
			});
		});
		return Object.keys(seen).map(function (k) { return seen[k]; });
	},

	count: function () { return this.visibleFeatures().length; },

	/** Promise<feature[]> matching where (and inside bbox [w,s,e,n]) */
	query: function (whereClause, opts) {
		opts = opts || {};
		if (this.native && this.map.invoker.has('dataNativeQuery')) {
			return this.map.invoker.go('dataNativeQuery', [this, whereClause, opts]);
		}
		var fn = where.compile(whereClause);
		var bb = opts.bbox;
		var res = this.features.features.filter(function (f) {
			if (!fn(f.properties)) { return false; }
			if (!bb) { return true; }
			var c = geo.center(f.geometry);
			return c && c[0] >= bb[0] && c[0] <= bb[2] && c[1] >= bb[1] && c[1] <= bb[3];
		});
		if (opts.limit) { res = res.slice(0, opts.limit); }
		return Promise.resolve(res);
	},

	/**
	 * Select by where clause (string), feature ids (array) or features. opts.mode: 'new' (default), 'add' (or opts.add)
	 * or 'remove' (or opts.remove). Fires selectionChanged and map.dataSelected with { count, added, removed, mode }.
	 */
	select: function (what, opts) {
		var me = this;
		opts = opts || {};
		var mode = opts.mode || (opts.add ? 'add' : opts.remove ? 'remove' : 'new');
		var apply = function (feats) {
			var before = me.selection, added = 0, removed = 0;
			if (mode === 'new') { me.selection = {}; }
			feats.forEach(function (f) {
				var id = typeof f === 'object' ? f.__mxnId : String(f);
				if (mode === 'remove') { if (me.selection[id]) { delete me.selection[id]; removed++; } }
				else { if (!before[id]) { added++; } me.selection[id] = true; }
			});
			if (mode === 'new') { Object.keys(before).forEach(function (id) { if (!me.selection[id]) { removed++; } }); }
			me.redraw();
			me._selFire({ added: added, removed: removed, mode: mode, source: opts.source });
			return me.selectedFeatures();
		};
		if (Array.isArray(what)) { return Promise.resolve(apply(what)); }
		return this.query(what).then(apply);
	},

	selectedFeatures: function () {
		var sel = this.selection;
		return this.features.features.filter(function (f) { return sel[f.__mxnId]; });
	},

	selectedCount: function () { return Object.keys(this.selection).length; },

	_selFire: function (o) {
		var e = mxn.util.merge({ layer: this, count: this.selectedCount() }, o || {});
		this.selectionChanged.fire(e);
		if (this.map.dataSelected) { this.map.dataSelected.fire(e); }
		return e;
	},

	/** select the features that touch a GeoJSON polygon (opts.mode: new | add | remove); Promise<{ count, added, removed, mode }> */
	selectByGeometry: function (geometry, opts) {
		var me = this, ring = geometry.type === 'Polygon' ? geometry.coordinates[0] : null;
		opts = opts || {};
		if (!ring) { return Promise.reject(new Error('selectByGeometry needs a Polygon')); }
		var bb = geo.bbox([{ geometry: geometry }]);
		var pick = function (feats) { return feats.filter(function (f) { return f.geometry && geo.intersects(f.geometry, ring); }); };
		var src = this.native ? this.query('1=1', { bbox: bb }) : Promise.resolve(this.visibleFeatures());
		var result = null;
		var off = function (e) { result = e; };
		this.selectionChanged.addHandler(off);
		return src.then(function (feats) { return me.select(pick(feats), { mode: opts.mode, source: opts.source }); }).then(function () {
			me.selectionChanged.removeHandler(off);
			return result || { layer: me, count: me.selectedCount(), added: 0, removed: 0, mode: opts.mode || 'new' };
		});
	},

	invertSelection: function () {
		var sel = this.selection, next = {};
		this.visibleFeatures().forEach(function (f) { if (!sel[f.__mxnId]) { next[f.__mxnId] = true; } });
		this.selection = next;
		this.redraw();
		this._selFire({ mode: 'invert' });
		return this.selectedFeatures();
	},

	clearSelection: function () {
		var n = this.selectedCount();
		this.selection = {};
		this.redraw();
		this._selFire({ mode: 'clear', removed: n });
		return this;
	},

	/** show only features matching where (definition query) */
	filter: function (whereClause) {
		where.validate(whereClause);
		this.filterWhere = whereClause;
		this.filterFn = where.compile(whereClause);
		return this.redraw();
	},

	clearFilter: function () {
		this.filterWhere = null;
		this.filterFn = null;
		return this.redraw();
	},

	setStyle: function (style) {
		mxn.util.merge(this.style, style || {});
		return this.redraw();
	},

	/** point symbol: circle, square, triangle, star, diamond, cross, x, pin */
	setSymbol: function (symbol, color, size) {
		var s = {};
		if (symbol) {
			if (mxn.symbols.names.indexOf(symbol) < 0) { throw new Error('Unknown symbol "' + symbol + '" (use ' + mxn.symbols.names.join(', ') + ')'); }
			s.symbol = symbol;
		}
		if (color) { s.color = color; s.fillColor = color; }
		if (size) { s.size = Number(size); s.width = Math.max(1, Number(size) / 4); }
		this.classes = null;
		return this.setStyle(s);
	},

	setLabel: function (field, opts) {
		if (!field) { this.label = null; return this.redraw(); }
		this.label = mxn.util.merge({ field: field, size: 12, color: '#1f2937', halo: '#ffffff' }, opts || {});
		return this.redraw();
	},

	clearLabel: function () { return this.setLabel(null); },

	/**
	 * Thematic colours by a field. opts.method: 'unique' (default for text) | 'quantile' | 'equal' (numbers);
	 * opts.classes (5), opts.colors (array) or opts.from/opts.to (ramp).
	 */
	classify: function (field, opts) {
		var me = this;
		if (this.native) {
			// server-side layer: fetch the values first (ArcGIS feature service), then build the classes
			return this.query(null, { limit: 2000 }).then(function (feats) {
				return me._classify(field, feats.map(function (f) { return f.properties[field]; }), opts);
			});
		}
		return this._classify(field, this.features.features.map(function (f) { return f.properties[field]; }), opts);
	},

	_classify: function (field, vals, opts) {
		opts = opts || {};
		vals = vals.filter(function (v) { return v !== null && v !== undefined && v !== ''; });
		if (!vals.length) { throw new Error('Field "' + field + '" has no values in ' + this.name); }
		var numeric = vals.every(function (v) { return typeof v === 'number' || !isNaN(Number(v)); });
		var method = opts.method || (numeric && new Set(vals).size > 12 ? 'quantile' : 'unique');
		var classes = { field: field, method: method, legend: [] };
		if (method === 'unique') {
			var uniq = Array.from(new Set(vals.map(String))).sort();
			var cols = opts.colors || mxn.ramps.categorical;
			var map = {};
			uniq.forEach(function (u, i) { map[u] = cols[i % cols.length]; classes.legend.push({ label: u, color: map[u] }); });
			classes.colorFor = function (v) { return map[String(v)] || '#9ca3af'; };
		}
		else {
			var nums = vals.map(Number).sort(function (a, b) { return a - b; });
			var k = opts.classes || 5;
			var breaks = [];
			for (var i = 1; i <= k; i++) {
				breaks.push(method === 'equal' ? nums[0] + (nums[nums.length - 1] - nums[0]) * i / k : nums[Math.min(nums.length - 1, Math.ceil(nums.length * i / k) - 1)]);
			}
			var colors = opts.colors || mxn.ramps.sequential(opts.from || '#fde68a', opts.to || '#b91c1c', k);
			var lo = nums[0];
			breaks.forEach(function (b, j) { classes.legend.push({ label: (j === 0 ? lo : breaks[j - 1]).toLocaleString() + ' – ' + b.toLocaleString(), color: colors[j] }); });
			classes.colorFor = function (v) {
				var n = Number(v);
				for (var j = 0; j < breaks.length; j++) { if (n <= breaks[j]) { return colors[j]; } }
				return colors[colors.length - 1];
			};
		}
		this.classes = classes;
		this.redraw();
		return classes.legend;
	},

	clearClassification: function () { this.classes = null; return this.redraw(); },

	/**
	 * Heat map of point features: provider native when available, otherwise a density grid drawn as polygons.
	 * opts: { radius (px, default 20), from, to (colours), stops, min, max, field (weight) }
	 */
	heatmap: function (opts) {
		opts = mxn.util.merge({ radius: 20, from: '#22c55e', to: '#dc2626', stops: 5 }, opts || {});
		var pts = this.visibleFeatures().filter(function (f) { return f.geometry.type === 'Point'; });
		if (!pts.length) { throw new Error(this.name + ' has no point features for a heat map'); }
		var ms = this.map;
		var h = ms.providerHook('dataHeatmap', [this, pts, opts], undefined);
		if (h === undefined) {
			h = genericHeatmap(ms, this, pts, opts);
		}
		this.heat = h;
		this.hide();
		return h;
	},

	clearHeatmap: function () {
		if (this.heat) {
			if (this.heat.remove) { this.heat.remove(); } else { this.map.providerHook('dataHeatmapRemove', [this, this.heat]); }
			this.heat = null;
		}
		return this.show();
	},

	/**
	 * Buffer the selected features (or all when nothing is selected) by distance; returns a new DataLayer.
	 */
	buffer: function (distance, unit, style) {
		var metres = mxn.util.toMetres(distance, unit || 'm');
		var src = this.selectedCount() ? this.selectedFeatures() : this.visibleFeatures();
		var feats = src.map(function (f) {
			return { type: 'Feature', geometry: geo.buffer(f.geometry, metres), properties: { source: f.__mxnId, buffer_m: Math.round(metres) } };
		});
		var out = this.map.addData({ type: 'geojson', name: this.name + ' buffer ' + distance + (unit || 'm'), data: { type: 'FeatureCollection', features: feats },
			style: mxn.util.merge({ color: '#f59e0b', fillOpacity: 0.15, width: 2 }, style || {}), popup: false });
		out.graphic = true;   // a result: map.clearGraphics() removes it
		return out;
	},

	/**
	 * Spatial query: features of this layer within `distance` of the features of `other` that match `otherWhere`.
	 * Selects (default) or filters (opts.filter = true) the result. Returns Promise<features>.
	 */
	nearby: function (other, distance, unit, otherWhere, opts) {
		var me = this;
		opts = opts || {};
		var metres = mxn.util.toMetres(distance, unit || 'm');
		var otherLayer = typeof other === 'string' ? this.map.getDataLayer(other) : other;
		if (!otherLayer) { return Promise.reject(new Error('No layer named ' + other)); }
		return otherLayer.query(otherWhere).then(function (targets) {
			var hits = me.visibleFeatures().filter(function (f) {
				return targets.some(function (t) { return geo.near(f.geometry, t.geometry) <= metres; });
			});
			if (opts.filter) {
				var ids = {};
				hits.forEach(function (f) { ids[f.__mxnId] = true; });
				me.filterWhere = '(spatial)';
				me.filterFn = (function (idset, feats) {
					var byProps = new Map();
					feats.forEach(function (f) { byProps.set(f.properties, idset[f.__mxnId]); });
					return function (p) { return !!byProps.get(p); };
				})(ids, me.features.features);
				me.redraw();
				return hits;
			}
			return me.select(hits);
		});
	},

	/**
	 * Animates the layer: layer.animate('wind', { speedField: 'speed_ms' }) -- the types are in mxn.animations (flow,
	 * traffic, wind, currents, waves, ripple, lightning, rain, snow, fire, pulse, hurricane, arcs, columns, march), or
	 * layer.animate({ type: 'waves', sizeField: 'height' }). Any other first argument (a field name, nothing) reveals
	 * the features in the order of that field (layer.reveal). Returns a handle with stop().
	 */
	animate: function (type, opts) {
		if (type && typeof type === 'object') { opts = type; type = type.type; }
		if (typeof type === 'string' && mxn.animations && mxn.animations[type]) {
			if (!this.native && (!this.features || !this.features.features.length) && this.ready) {
				var me2 = this;   // still loading: start when the data is there
				var pending = { type: type, stop: function () { pending.stopped = true; } };
				this.animation = pending;
				this.ready.then(function () { if (!pending.stopped) { mxn.animate(me2, type, opts); } });
				return pending;
			}
			return mxn.animate(this, type, opts);
		}
		return this.reveal(type, opts);
	},

	/** stops the animation of the layer (layer.animate or layer.reveal) */
	stopAnimation: function () {
		if (this.animation) { this.animation.stop(); }
		this.animation = null;
		return this;
	},

	/** progressive reveal of the features ordered by a field (or file order); returns a stop() handle */
	reveal: function (field, opts) {
		var me = this;
		opts = opts || {};
		var all = this.features.features.slice();
		if (field) {
			all.sort(function (a, b) {
				var x = a.properties[field], y = b.properties[field];
				return (typeof x === 'number' && typeof y === 'number') ? x - y : String(x).localeCompare(String(y));
			});
		}
		var duration = opts.duration || 6000, steps = Math.min(all.length, opts.steps || 60), i = 0;
		var keep = this.filterFn;
		var timer = setInterval(function () {
			i += 1;
			var n = Math.ceil(all.length * i / steps);
			var shown = {};
			all.slice(0, n).forEach(function (f) { shown[f.__mxnId] = true; });
			var byProps = new Map();
			all.forEach(function (f) { byProps.set(f.properties, shown[f.__mxnId]); });
			me.filterFn = function (p) { return !!byProps.get(p); };
			me.redraw();
			if (i >= steps) {
				clearInterval(timer);
				if (opts.loop) { i = 0; } else { me.filterFn = keep; me.redraw(); }
			}
		}, duration / steps);
		this.animation = { type: 'reveal', stop: function () { clearInterval(timer); me.filterFn = keep; me.redraw(); } };
		return this.animation;
	},

	zoomTo: function () {
		if (this.native3D) { this.map.providerHook('dataZoomTo3D', [this], null); return this; }
		if (this.native && this.map.invoker.has('dataNativeZoomTo')) { return this.map.invoker.go('dataNativeZoomTo', [this]); }
		var b = geo.bbox(this.visibleFeatures().length ? this.visibleFeatures() : this.features.features);
		if (!b) { return this; }
		if (b[0] === b[2] && b[1] === b[3]) {
			this.map.setCenterAndZoom(new mxn.LatLonPoint(b[1], b[0]), 16);
		}
		else {
			this.map.setBounds(new mxn.BoundingBox(b[1], b[0], b[3], b[2]));
		}
		return this;
	},

	show: function () { this.visible = true; this.applyVisibility(); return this; },
	hide: function () { this.visible = false; this.applyVisibility(); return this; },

	setOpacity: function (op) {
		op = Number(op);
		this.opacity = op > 1 ? op / 100 : op;
		if (this.native3D) { this.map.providerHook('dataOpacity3D', [this, this.opacity], null); }
		else if (this.map.invoker.has('dataOpacity')) { this.map.invoker.go('dataOpacity', [this, this.opacity]); }
		else { this.redraw(); }
		return this;
	},

	/** visible only between zoom levels (minZoom..maxZoom); use mxn.scaleToZoom for map scales */
	setZoomRange: function (minZoom, maxZoom) {
		this.minZoom = minZoom === null ? undefined : minZoom;
		this.maxZoom = maxZoom === null ? undefined : maxZoom;
		this.applyZoomRange();
		return this;
	},

	applyZoomRange: function () {
		var me = this;
		if (this.minZoom === undefined && this.maxZoom === undefined) { this.applyVisibility(); return; }
		if (!this._zoomHook) {
			this._zoomHook = function () { me.applyVisibility(); };
			this.map.changeZoom.addHandler(this._zoomHook);
		}
		this.applyVisibility();
	},

	inZoomRange: function () {
		var z = this.map.getZoom();
		return !((this.minZoom !== undefined && z < this.minZoom) || (this.maxZoom !== undefined && z > this.maxZoom));
	},

	applyVisibility: function () {
		var on = this.visible && this.inZoomRange();
		if (this.native3D) { this.map.providerHook('dataVisible3D', [this, on], null); }
		else if (this.map.invoker.has('dataVisible')) { this.map.invoker.go('dataVisible', [this, on]); }
		else if (this.generic) {
			this.generic.forEach(function (o) { if (on) { o.show(); } else { o.hide(); } });
		}
	},

	remove: function () {
		var ms = this.map;
		if (this.heat) { this.clearHeatmap(); }
		if (this.animation) { this.animation.stop(); }
		if (this._zoomHook) { ms.changeZoom.removeHandler(this._zoomHook); }
		if (this.native3D) { ms.providerHook('dataRemove3D', [this], null); this.handle = null; }
		else if (ms.invoker.has('dataRemove') && (this.handle || this.native)) { ms.invoker.go('dataRemove', [this]); }
		if (this.generic) { genericClear(this); }
		var i = ms.dataLayers.indexOf(this);
		if (i >= 0) { ms.dataLayers.splice(i, 1); }
		ms.dataLayerRemoved && ms.dataLayerRemoved.fire({ layer: this });
	},

	toGeoJSON: function () {
		return { type: 'FeatureCollection', features: this.features.features.map(function (f) {
			var p = {};
			Object.keys(f.properties).forEach(function (k) { if (k.indexOf('__mxn') !== 0) { p[k] = f.properties[k]; } });
			return { type: 'Feature', id: f.id, geometry: f.geometry, properties: p };
		}) };
	},

	// ------------------------------------------------------------------------------------------- editing
	// Layers held in the browser (GeoJSON, WFS, OGC API, CSV, a feature service loaded as data) are edited locally and
	// written back with save(): applyEdits for ArcGIS feature services, a WFS-T Transaction for WFS. Server-drawn ArcGIS
	// layers (featureservice on ArcGIS) are edited on the server straight away. Every call returns a Promise.

	/** the feature with this id (or the feature itself) */
	getFeature: function (idOrFeature) {
		if (idOrFeature && typeof idOrFeature === 'object') { return idOrFeature; }
		var id = String(idOrFeature);
		return this.features.features.filter(function (f) { return f.__mxnId === id; })[0] || null;
	},

	/** adds a feature: a GeoJSON Feature, a geometry, an mxn.LatLonPoint or {lat, lon, properties} */
	addFeature: function (f, properties) {
		f = toFeature(f, properties);
		if (this.native) { return this._nativeEdit({ adds: [f] }).then(function (r) { return r.adds && r.adds[0] || f; }); }
		editSeq += 1;
		f.__mxnId = 'new' + editSeq;
		f.__mxnNew = true;
		this.features.features.push(f);
		this.edits.adds.push(f);
		this.redraw();
		this.edited.fire({ layer: this, action: 'add', feature: f });
		return Promise.resolve(f);
	},

	/** replaces geometry and / or properties: updateFeature(id, { geometry, properties }) (properties are merged) */
	updateFeature: function (idOrFeature, change, quiet) {
		var f = this.getFeature(idOrFeature);
		if (!f) { return Promise.reject(new Error('No feature ' + idOrFeature + ' in ' + this.name)); }
		if (change.geometry) { f.geometry = change.geometry; }
		if (change.properties) { mxn.util.merge(f.properties, change.properties); }
		if (this.native) { return this._nativeEdit({ updates: [f] }).then(function () { return f; }); }
		if (!f.__mxnNew) { this.edits.updates[f.__mxnId] = f; }
		if (!quiet) { this.redraw(); }
		this.edited.fire({ layer: this, action: 'update', feature: f });
		return Promise.resolve(f);
	},

	/** moves a point feature to a position */
	moveFeature: function (idOrFeature, lat, lon) {
		if (lat && typeof lat === 'object') { lon = lat.lon; lat = lat.lat; }
		return this.updateFeature(idOrFeature, { geometry: { type: 'Point', coordinates: [Number(lon), Number(lat)] } });
	},

	/** shifts any feature by degrees of latitude / longitude */
	shiftFeature: function (idOrFeature, dLat, dLon) {
		var f = this.getFeature(idOrFeature);
		if (!f) { return Promise.reject(new Error('No feature ' + idOrFeature + ' in ' + this.name)); }
		var shift = function (c) { return typeof c[0] === 'number' ? [c[0] + dLon, c[1] + dLat].concat(c.slice(2)) : c.map(shift); };
		return this.updateFeature(f, { geometry: { type: f.geometry.type, coordinates: shift(f.geometry.coordinates) } });
	},

	deleteFeature: function (idOrFeature) {
		var f = this.getFeature(idOrFeature);
		if (!f) { return Promise.reject(new Error('No feature ' + idOrFeature + ' in ' + this.name)); }
		if (this.native) { return this._nativeEdit({ deletes: [f] }).then(function () { return f; }); }
		this.features.features = this.features.features.filter(function (x) { return x !== f; });
		delete this.selection[f.__mxnId];
		if (f.__mxnNew) { this.edits.adds = this.edits.adds.filter(function (x) { return x !== f; }); }
		else { delete this.edits.updates[f.__mxnId]; this.edits.deletes.push(f); }
		this.redraw();
		this.edited.fire({ layer: this, action: 'delete', feature: f });
		return Promise.resolve(f);
	},

	/** number of unsaved changes */
	pendingEdits: function () {
		return this.edits.adds.length + Object.keys(this.edits.updates).length + this.edits.deletes.length;
	},

	/** features of a server-drawn layer (a native ArcGIS feature layer), or the ones in the browser */
	loadFeatures: function (where) {
		if (this.native) { return this.query(where || '1=1'); }
		return Promise.resolve(where ? this.features.features.filter(mxn.where.compile(where)) : this.features.features.slice());
	},

	/**
	 * Writes the pending edits to the server: ArcGIS applyEdits (feature services) or a WFS-T Transaction (WFS).
	 * opts.dryRun: true resolves with the request instead of sending it. Resolves {added, updated, deleted, request, response}.
	 */
	save: function (opts) {
		opts = opts || {};
		var me = this, e = this.edits, o = this.options;
		if (this.native) { return Promise.resolve({ added: 0, updated: 0, deleted: 0, note: 'saved as you edit' }); }
		if (!this.pendingEdits()) { return Promise.resolve({ added: 0, updated: 0, deleted: 0 }); }
		var updates = Object.keys(e.updates).map(function (k) { return e.updates[k]; });
		var job = this.type === 'featureservice' ? saveFeatureService(this, e.adds, updates, e.deletes, opts) :
			this.type === 'wfs' ? saveWFS(this, e.adds, updates, e.deletes, opts) :
			Promise.reject(new Error('A ' + this.type + ' layer has no server to save to: use layer.toGeoJSON() to keep the edits'));
		return job.then(function (r) {
			if (!opts.dryRun) {
				(r.ids || []).forEach(function (id, i) { var f = e.adds[i]; if (f && id !== undefined) { f.id = id; f.__mxnId = String(id); delete f.__mxnNew; } });
				me.edits = { adds: [], updates: {}, deletes: [] };
				me.saved.fire({ layer: me, result: r });
			}
			return r;
		});
	},

	/**
	 * Interactive editing. opts: { add: 'point' (click the map to add points), widget: true (the SDK's own editing tools:
	 * ArcGIS Editor, Leaflet-Geoman, OpenLayers draw/modify), properties: {...} for new features }
	 */
	startEditing: function (opts) {
		opts = opts || {};
		var me = this, ms = this.map;
		this.stopEditing();
		this.editing = opts;
		if (opts.add) {
			this._editClick = function (ev, src, args) {
				if (me._editIgnore) { return; }
				var loc = args && args.location;
				if (loc) { me.addFeature({ lat: loc.lat, lon: loc.lon }, mxn.util.merge({}, opts.properties || {})); }
			};
			ms.click.addHandler(this._editClick);
		}
		var widget = opts.widget ? ms.providerHook('dataEditWidget', [this, true, opts], false) : false;
		return Promise.resolve(widget).then(function (w) { me.editWidget = w || null; return !!w; });
	},

	stopEditing: function () {
		if (this._editClick) { this.map.click.removeHandler(this._editClick); this._editClick = null; }
		if (this.editWidget) { this.map.providerHook('dataEditWidget', [this, false, this.editing || {}], false); this.editWidget = null; }
		this.editing = null;
	},

	/** a server-drawn layer: send the change to the server now */
	_nativeEdit: function (edits) {
		var me = this;
		if (!this.map.invoker.has('dataNativeEdit')) { return Promise.reject(mxn.ProviderError(this.map.api + ' cannot edit this layer', 'unsupported')); }
		return Promise.resolve(this.map.invoker.go('dataNativeEdit', [this, edits])).then(function (r) {
			['adds', 'updates', 'deletes'].forEach(function (k) { (edits[k] || []).forEach(function (f) { me.edited.fire({ layer: me, action: k.slice(0, -1).replace('adde', 'add'), feature: f }); }); });
			return r || {};
		});
	},

	/** providers call this when their own editing tools changed a geometry (already drawn: no redraw) */
	_geometryEdited: function (f, geometry) {
		return this.updateFeature(f, { geometry: geometry }, true);
	},

	/** used by providers when the user clicks a feature */
	_clicked: function (f, latlon) {
		this.featureClick.fire({ layer: this, feature: f, location: latlon });
		var cm = this.map.dataClickMode;
		if (cm && cm.layer === this) {
			// the click tool: Ctrl / Cmd adds, Shift removes (a selected feature clicked with Ctrl is removed too)
			var mode = cm.add ? 'add' : selMode(lastKeys);
			if (mode === 'add' && this.selection[f.__mxnId] && !cm.add) { mode = 'remove'; }
			var me = this;
			this.select([f], { mode: mode, source: cm.tool ? 'tool' : undefined }).then(function () { if (cm.opts && cm.opts.onSelect) { cm.opts.onSelect({ layer: me, count: me.selectedCount(), mode: mode }); } });
		}
	}
};

// ------------------------------------------------------------------------------------------------- saving edits
var editSeq = 0;

function toFeature(f, properties) {
	if (f instanceof mxn.LatLonPoint || (f && typeof f.lat === 'number' && typeof f.lon === 'number' && !f.type)) {
		return { type: 'Feature', geometry: { type: 'Point', coordinates: [f.lon, f.lat] }, properties: mxn.util.merge(mxn.util.merge({}, f.properties || {}), properties || {}) };
	}
	if (f && f.type === 'Feature') { f.properties = mxn.util.merge(f.properties || {}, properties || {}); return f; }
	if (f && f.type && f.coordinates) { return { type: 'Feature', geometry: f, properties: properties || {} }; }
	throw new Error('addFeature needs a GeoJSON feature, a geometry or {lat, lon}');
}

function cleanProps(f, drop) {
	var p = {};
	Object.keys(f.properties || {}).forEach(function (k) { if (k.indexOf('__mxn') !== 0 && (!drop || drop.indexOf(k) < 0)) { p[k] = f.properties[k]; } });
	return p;
}

/** GeoJSON geometry -> ArcGIS JSON geometry (WGS84) */
function esriJSONGeometry(g) {
	var sr = { wkid: 4326 };
	switch (g.type) {
		case 'Point': return { x: g.coordinates[0], y: g.coordinates[1], spatialReference: sr };
		case 'MultiPoint': return { points: g.coordinates, spatialReference: sr };
		case 'LineString': return { paths: [g.coordinates], spatialReference: sr };
		case 'MultiLineString': return { paths: g.coordinates, spatialReference: sr };
		case 'Polygon': return { rings: g.coordinates, spatialReference: sr };
		case 'MultiPolygon': return { rings: [].concat.apply([], g.coordinates), spatialReference: sr };
	}
	throw new Error('Cannot save a ' + g.type + ' to ArcGIS');
}
mxn.data.esriJSONGeometry = esriJSONGeometry;

/** ArcGIS feature service: POST .../FeatureServer/0/applyEdits */
function saveFeatureService(layer, adds, updates, deletes, opts) {
	var base = String(layer.options.url).replace(/\/+$/, '').replace(/\/query$/, '');
	if (!/\/(FeatureServer|MapServer)\/\d+$/i.test(base)) { base += '/0'; }
	var sample = (layer.features.features[0] || {}).properties || {};
	var oid = layer.esriOid || layer.options.objectIdField || Object.keys(sample).filter(function (k) { return /^(objectid|fid|oid)$/i.test(k); })[0] || 'OBJECTID';
	var idOf = function (f) { return f.properties[oid] !== undefined ? f.properties[oid] : f.id; };
	// editor-tracking and system fields are read-only on the server
	var SYSTEM = /^(objectid|fid|oid|globalid|created_user|created_date|last_edited_user|last_edited_date|creator|creationdate|editor|editdate|shape__\w+|shape_\w+)$/i;
	var attrs = function (f) { var p = cleanProps(f); Object.keys(p).forEach(function (k) { if (SYSTEM.test(k)) { delete p[k]; } }); return p; };
	var body = {
		f: 'json', rollbackOnFailure: 'true',
		adds: JSON.stringify(adds.map(function (f) { return { geometry: esriJSONGeometry(f.geometry), attributes: attrs(f) }; })),
		updates: JSON.stringify(updates.map(function (f) {
			var a = layer.options.saveProperties ? attrs(f) : {};
			a[oid] = idOf(f);
			return { geometry: esriJSONGeometry(f.geometry), attributes: a };
		})),
		deletes: deletes.map(idOf).join(',')
	};
	var token = mxn.keys.get('esri');
	if (token) { body.token = token; }
	var form = Object.keys(body).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(body[k]); }).join('&');
	var request = { url: base + '/applyEdits', method: 'POST', body: form };
	if (opts.dryRun) { return Promise.resolve({ request: request, added: adds.length, updated: updates.length, deleted: deletes.length, dryRun: true }); }
	return fetch(request.url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form })
		.then(function (r) { return r.json(); })
		.then(function (res) {
			if (res.error) { throw new Error('ArcGIS applyEdits: ' + (res.error.message || JSON.stringify(res.error))); }
			var bad = [].concat(res.addResults || [], res.updateResults || [], res.deleteResults || []).filter(function (x) { return !x.success; });
			if (bad.length) { throw new Error('ArcGIS applyEdits: ' + (bad[0].error && bad[0].error.description || 'edit refused')); }
			return { added: (res.addResults || []).length, updated: (res.updateResults || []).length, deleted: (res.deleteResults || []).length,
				ids: (res.addResults || []).map(function (x) { return x.objectId; }), request: request, response: res };
		});
}

/** WFS-T 1.1 / 2.0 Transaction (GeoServer, MapServer with TinyOWS, QGIS Server, deegree ...) */
function saveWFS(layer, adds, updates, deletes, opts) {
	var o = layer.options, v2 = /^2/.test(o.version || '2.0.0');
	var typeName = o.typeName || o.typeNames || o.layer || '';
	var prefix = typeName.indexOf(':') > 0 ? typeName.split(':')[0] : 'feature';
	var local = typeName.indexOf(':') > 0 ? typeName.split(':')[1] : typeName;
	var ns = o.featureNS || 'http://' + prefix;   // GeoServer: the workspace namespace URI (see the layer's DescribeFeatureType)
	var geomName = o.geometryName || 'the_geom';
	var GML = v2 ? 'http://www.opengis.net/gml/3.2' : 'http://www.opengis.net/gml';
	var WFS = v2 ? 'http://www.opengis.net/wfs/2.0' : 'http://www.opengis.net/wfs';
	var FES = v2 ? 'http://www.opengis.net/fes/2.0' : 'http://www.opengis.net/ogc';
	var x = function (t) { return String(t).replace(/[<&>"']/g, function (c) { return { '<': '&lt;', '&': '&amp;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]; }); };
	var pos = function (c) { return c[1] + ' ' + c[0]; };   // EPSG:4326 as urn: lat lon
	var list = function (cs) { return cs.map(pos).join(' '); };
	var srs = 'urn:ogc:def:crs:EPSG::4326';
	var ring = function (r) { return '<gml:LinearRing><gml:posList>' + list(r) + '</gml:posList></gml:LinearRing>'; };
	var poly = function (rs) { return '<gml:Polygon srsName="' + srs + '"><gml:exterior>' + ring(rs[0]) + '</gml:exterior>' + rs.slice(1).map(function (r) { return '<gml:interior>' + ring(r) + '</gml:interior>'; }).join('') + '</gml:Polygon>'; };
	var gml = function (g) {
		switch (g.type) {
			case 'Point': return '<gml:Point srsName="' + srs + '"><gml:pos>' + pos(g.coordinates) + '</gml:pos></gml:Point>';
			case 'LineString': return '<gml:LineString srsName="' + srs + '"><gml:posList>' + list(g.coordinates) + '</gml:posList></gml:LineString>';
			case 'Polygon': return poly(g.coordinates);
			case 'MultiPoint': return '<gml:MultiPoint srsName="' + srs + '">' + g.coordinates.map(function (c) { return '<gml:pointMember><gml:Point><gml:pos>' + pos(c) + '</gml:pos></gml:Point></gml:pointMember>'; }).join('') + '</gml:MultiPoint>';
			case 'MultiLineString': return '<gml:MultiCurve srsName="' + srs + '">' + g.coordinates.map(function (l) { return '<gml:curveMember><gml:LineString><gml:posList>' + list(l) + '</gml:posList></gml:LineString></gml:curveMember>'; }).join('') + '</gml:MultiCurve>';
			case 'MultiPolygon': return '<gml:MultiSurface srsName="' + srs + '">' + g.coordinates.map(function (p) { return '<gml:surfaceMember>' + poly(p) + '</gml:surfaceMember>'; }).join('') + '</gml:MultiSurface>';
		}
		throw new Error('Cannot save a ' + g.type + ' to WFS');
	};
	var fid = function (f) { return f.id !== undefined ? f.id : f.__mxnId; };
	var filter = function (f) {
		return '<fes:Filter>' + (v2 ? '<fes:ResourceId rid="' + x(fid(f)) + '"/>' : '<ogc:FeatureId fid="' + x(fid(f)) + '"/>') + '</fes:Filter>';
	};
	var props = function (f) { var p = cleanProps(f); return Object.keys(p).filter(function (k) { return p[k] !== null && typeof p[k] !== 'object'; }); };
	var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<wfs:Transaction service="WFS" version="' + (v2 ? '2.0.0' : '1.1.0') + '" xmlns:wfs="' + WFS + '" xmlns:gml="' + GML +
		'" xmlns:fes="' + FES + '" xmlns:ogc="' + FES + '" xmlns:' + prefix + '="' + x(ns) + '">\n';
	if (adds.length) {
		xml += '<wfs:Insert>\n' + adds.map(function (f) {
			var p = cleanProps(f);
			return '<' + prefix + ':' + local + '><' + prefix + ':' + geomName + '>' + gml(f.geometry) + '</' + prefix + ':' + geomName + '>' +
				props(f).map(function (k) { return '<' + prefix + ':' + k + '>' + x(p[k]) + '</' + prefix + ':' + k + '>'; }).join('') + '</' + prefix + ':' + local + '>';
		}).join('\n') + '\n</wfs:Insert>\n';
	}
	var V = v2 ? 'wfs:ValueReference' : 'wfs:Name';
	updates.forEach(function (f) {
		var p = cleanProps(f);
		xml += '<wfs:Update typeName' + (v2 ? 's' : '') + '="' + x(typeName) + '">' +
			'<wfs:Property><' + V + '>' + geomName + '</' + V + '><wfs:Value>' + gml(f.geometry) + '</wfs:Value></wfs:Property>' +
			(o.saveProperties ? props(f).map(function (k) { return '<wfs:Property><' + V + '>' + x(k) + '</' + V + '><wfs:Value>' + x(p[k]) + '</wfs:Value></wfs:Property>'; }).join('') : '') +
			filter(f) + '</wfs:Update>\n';
	});
	deletes.forEach(function (f) { xml += '<wfs:Delete typeName' + (v2 ? 's' : '') + '="' + x(typeName) + '">' + filter(f) + '</wfs:Delete>\n'; });
	xml += '</wfs:Transaction>';
	var url = (o.transactionUrl || String(o.url)).split('?')[0];
	var request = { url: url, method: 'POST', body: xml };
	if (opts.dryRun) { return Promise.resolve({ request: request, added: adds.length, updated: updates.length, deleted: deletes.length, dryRun: true }); }
	return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/xml' }, body: xml }).then(function (r) { return r.text(); }).then(function (t) {
		if (/Exception/.test(t.slice(0, 800))) {
			var m = t.match(/<(?:\w+:)?ExceptionText[^>]*>([\s\S]*?)<\//);
			throw new Error('WFS-T: ' + (m ? m[1].trim() : 'the server refused the transaction'));
		}
		var n = function (tag) { var m = t.match(new RegExp('<(?:\\w+:)?' + tag + '>(\\d+)<')); return m ? Number(m[1]) : 0; };
		var ids = (t.match(/(?:fid|rid)="([^"]+)"/g) || []).map(function (a) { return a.replace(/^.*="|"$/g, ''); });
		return { added: n('totalInserted'), updated: n('totalUpdated'), deleted: n('totalDeleted'), ids: ids, request: request, response: t };
	});
}

/**
 * Shared renderer for SDKs that draw every feature as its own overlay object (Baidu, AMap, Tencent, NAVER, Kakao,
 * Yandex, 2GIS). The engine passes its SDK calls; walking the features, styles, opacity, labels, popups, clicks,
 * visibility and 3D heights is the same for all of them.
 *   sdk.point(c, s, f)          -> object for a point ([lon, lat]); s = effective style (opacity already applied)
 *   sdk.line(coords, s, f)      -> object for a line
 *   sdk.polygon(rings, s, f, z) -> object for a polygon; z = { height, base } when the layer is extruded (else null)
 *   sdk.label(c, text, layer)   -> label object (optional)
 *   sdk.add(o), sdk.remove(o), sdk.visible(o, on), sdk.click(o, fn(latLonPoint|null)) (optional)
 * Points of an extruded layer become columns (a 24-sided polygon of style.radius metres) when the SDK can extrude.
 */
mxn.data.overlayDraw = function (ms, layer, sdk) {
	var h = layer.handle || { objs: [] };
	h.sdk = sdk;
	h.objs.forEach(function (o) { try { sdk.remove(o); } catch (e) { /* already gone */ } });
	h.objs = [];
	var on = layer.visible && layer.inZoomRange();
	layer.visibleFeatures().forEach(function (f) {
		var s = layer.styleFor(f), g = f.geometry, popup = layer.popupFor(f), z = sdk.extrudes ? layer.heightFor(f) : null;
		s.opacity = (s.opacity === undefined ? 1 : s.opacity) * layer.opacity;
		s.fillOpacity = (s.fillOpacity === undefined ? 0.25 : s.fillOpacity) * layer.opacity;
		var keep = function (o, at, clickable) {
			if (!o) { return; }
			sdk.add(o);
			h.objs.push(o);
			if (clickable !== false && sdk.click) {
				sdk.click(o, function (p) {
					var pt = p || new mxn.LatLonPoint(at[1], at[0]);
					if (popup) { ms.openBubble(pt, popup); }
					layer._clicked(f, pt);
				});
			}
			if (!on) { sdk.visible(o, false); }
		};
		var point = function (c) {
			if (z && z.height > 0) {
				var r = z.radius || 30;
				keep(sdk.polygon([mxn.geo.circle(c[1], c[0], r, 24)], s, f, z), c);
			}
			else { keep(sdk.point(c, s, f), c); }
		};
		var poly = function (rings) { keep(sdk.polygon(rings, s, f, z), mxn.geo.center({ type: 'Polygon', coordinates: rings })); };
		switch (g.type) {
			case 'Point': point(g.coordinates); break;
			case 'MultiPoint': g.coordinates.forEach(point); break;
			case 'LineString': keep(sdk.line(g.coordinates, s, f), g.coordinates[Math.floor(g.coordinates.length / 2)]); break;
			case 'MultiLineString': g.coordinates.forEach(function (c) { keep(sdk.line(c, s, f), c[Math.floor(c.length / 2)]); }); break;
			case 'Polygon': poly(g.coordinates); break;
			case 'MultiPolygon': g.coordinates.forEach(poly); break;
		}
		var label = layer.labelFor(f);
		if (label && sdk.label) { keep(sdk.label(mxn.geo.center(g), label, layer, g.type === 'Point'), null, false); }
	});
	h.visible = on;
	return h;
};
mxn.data.overlayVisible = function (layer, on) {
	var h = layer.handle;
	if (h && h.objs) { h.objs.forEach(function (o) { h.sdk.visible(o, on); }); h.visible = on; }
	else if (layer.tileMap) { if (on) { layer.tileMap.show(); } else { layer.tileMap.hide(); } }
};
mxn.data.overlayRemove = function (layer) {
	var h = layer.handle;
	if (h && h.objs) { h.objs.forEach(function (o) { try { h.sdk.remove(o); } catch (e) { /* gone */ } }); }
	if (layer.tileMap && layer.native && layer.map.removeTileMap) { try { layer.tileMap.hide(); } catch (e) { /* gone */ } }
	layer.handle = null;
};
/** label html used by the overlay engines that place DOM labels */
mxn.data.labelHTML = function (text, layer, abovePoint) {
	return '<div style="' + (abovePoint ? 'transform:translate(-50%,-150%);' : 'transform:translate(-50%,-50%);') + 'white-space:nowrap;font:600 ' + (layer.label.size || 12) +
		'px system-ui,sans-serif;color:' + (layer.label.color || '#1f2937') + ';text-shadow:0 0 3px ' + (layer.label.halo || '#fff') + ',0 0 3px ' + (layer.label.halo || '#fff') +
		';pointer-events:none">' + mxn.util.escapeHTML(text) + '</div>';
};

// generic renderer: mxn Markers and Polylines (works on every provider)
function genericClear(layer) {
	var ms = layer.map;
	(layer.generic || []).forEach(function (o) {
		if (o instanceof mxn.Marker) { ms.removeMarker(o); } else { ms.removePolyline(o); }
	});
	layer.generic = [];
}

function genericDraw(layer) {
	var ms = layer.map;
	genericClear(layer);
	var on = layer.visible && layer.inZoomRange();
	layer.visibleFeatures().forEach(function (f) {
		var s = layer.styleFor(f), g = f.geometry;
		var label = layer.labelFor(f), popup = layer.popupFor(f);
		var addLine = function (coords, closed) {
			var pl = new mxn.Polyline(coords.map(function (c) { return new mxn.LatLonPoint(c[1], c[0]); }));
			pl.setColor(s.color); pl.setWidth(s.width); pl.setOpacity(s.opacity * layer.opacity);
			pl.setClosed(!!closed);
			if (closed) { pl.setFillColor(s.fillColor); pl.setFillOpacity(s.fillOpacity * layer.opacity); }
			if (s.dash) { pl.dashArray = s.dash; }
			ms.addPolyline(pl);
			if (!on) { pl.hide(); }
			layer.generic.push(pl);
		};
		var addPoint = function (c) {
			var m = new mxn.Marker(new mxn.LatLonPoint(c[1], c[0]));
			var size = s.size || 12;
			m.setIcon(mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? SELECT_STYLE.color : s.fillColor, size), [size, size], [size / 2, size / 2]);
			if (label) { m.setLabel(label); }
			if (popup) { m.setInfoBubble(popup); }
			m.click.addHandler(function () { layer._clicked(f, new mxn.LatLonPoint(c[1], c[0])); });
			ms.addMarker(m);
			if (!on) { m.hide(); }
			layer.generic.push(m);
		};
		switch (g.type) {
			case 'Point': addPoint(g.coordinates); break;
			case 'MultiPoint': g.coordinates.forEach(addPoint); break;
			case 'LineString': addLine(g.coordinates, false); break;
			case 'MultiLineString': g.coordinates.forEach(function (c) { addLine(c, false); }); break;
			case 'Polygon': addLine(g.coordinates[0], true); break;
			case 'MultiPolygon': g.coordinates.forEach(function (p) { addLine(p[0], true); }); break;
		}
	});
}

/** density grid (cells of opts.radius px) coloured from opts.from to opts.to */
function genericHeatmap(ms, layer, pts, opts) {
	var b = ms.getBounds(), z = ms.getZoom();
	var degPerPx = 360 / (256 * Math.pow(2, z));
	var cell = opts.radius * degPerPx;
	var grid = {};
	pts.forEach(function (f) {
		var c = f.geometry.coordinates, w = opts.field ? Number(f.properties[opts.field]) || 1 : 1;
		var key = Math.floor(c[0] / cell) + ':' + Math.floor(c[1] / cell);
		grid[key] = (grid[key] || 0) + w;
	});
	var max = opts.max || Math.max.apply(null, Object.keys(grid).map(function (k) { return grid[k]; }));
	var min = opts.min || 0;
	var colors = mxn.ramps.sequential(opts.from, opts.to, opts.stops);
	var feats = Object.keys(grid).map(function (k) {
		var ij = k.split(':').map(Number), v = grid[k];
		var t = Math.max(0, Math.min(0.9999, (v - min) / ((max - min) || 1)));
		var x0 = ij[0] * cell, y0 = ij[1] * cell;
		return { type: 'Feature', properties: { density: v, __mxnStyle: { color: colors[Math.floor(t * colors.length)], fillOpacity: 0.55, width: 0, opacity: 0 } },
			geometry: { type: 'Polygon', coordinates: [[[x0, y0], [x0 + cell, y0], [x0 + cell, y0 + cell], [x0, y0 + cell], [x0, y0]]] } };
	});
	var hl = ms.addData({ type: 'geojson', name: layer.name + ' heat map', data: { type: 'FeatureCollection', features: feats }, popup: false, internal: true });
	return { layer: hl, remove: function () { hl.remove(); } };
}

// ------------------------------------------------------------------------------------------------- Mapstraction API

var MS = mxn.Mapstraction.prototype;
var ALIAS = { oaf: 'ogcapi', ogcfeatures: 'ogcapi', 'ogc-api': 'ogcapi', 'ogcapi-features': 'ogcapi', arcgis: 'featureservice', csv2: 'csv' };

/**
 * Adds a data layer. Returns the mxn.DataLayer immediately; layer.ready is a Promise resolved when the data is drawn.
 */
MS.addData = function (o) {
	var ms = this;
	if (!this.dataLayers) { this.dataLayers = []; mxn.addEvents(this, ['dataLayerAdded', 'dataLayerRemoved']); }
	o = typeof o === 'string' ? { type: /\/(FeatureServer|MapServer)(\/\d+)?\/?$/i.test(o) ? 'featureservice' : 'geojson', url: o } : o;
	var type = o.type = ALIAS[o.type] || o.type || 'geojson';
	var layer = new DataLayer(this, o);
	if (!o.internal) { mxn.policy.check(this.api, type === 'csv' ? 'csv' : type); }
	this.dataLayers.push(layer);

	var is3D = mxn.data.threeD.indexOf(type) >= 0;
	var native = this.providerHook(is3D ? 'dataNative3D' : 'dataNative', [layer], undefined);
	if (is3D && native !== undefined) { layer.native3D = true; }
	if (native !== undefined) {
		// drawn by the provider (ArcGIS FeatureLayer, WMS image, tile layer, KML ...)
		layer.native = true;
		if (!layer.handle || (native && !native.then)) { layer.handle = native && native.then ? layer.handle : native; }
		layer.ready = Promise.resolve(native && native.then ? native : null).then(function () {
			layer.applyZoomRange();
			if (o.zoomTo) { layer.zoomTo(); }
			layer.loaded.fire({ layer: layer });
			ms.dataLayerAdded.fire({ layer: layer });
			return layer;
		});
		return layer;
	}
	if (mxn.data.serverRendered.indexOf(type) >= 0) {
		if (type === 'xyz') {
			layer.tileMap = this.addTileMap(new mxn.TileMap({ url: o.url, name: layer.id, type: mxn.Mapstraction.TileType.OVERLAY,
				options: { label: layer.name, attribution: o.attribution || '', opacity: layer.opacity, subdomains: o.subdomains || null } }));
			layer.tileMap.show();
			layer.native = true;
			layer.ready = Promise.resolve(layer);
			return layer;
		}
		var err = mxn.ProviderError(is3D ? this.api + ' cannot draw "' + type + '" 3D layers (use esri, cesium' + (type === 'model' ? ', google, tencent or twogis' : type === '3dtiles' ? ' or tencent' : '') +
			', or openlayers / leaflet, which open a Cesium globe)' : this.api + ' cannot draw "' + type + '" layers', 'unsupported');
		layer.ready = Promise.reject(err);
		layer.ready['catch'](function () { });
		return layer;
	}
	var loader = mxn.data.loaders[type];
	if (!loader) { throw new Error('Unknown data layer type "' + type + '"'); }
	if (type === 'geojson' && o.data && typeof o.data === 'object') {
		// inline data is attached synchronously so features added right away (graphics, tests) are not lost
		layer.features = normalise(o.data);
		o.data = layer.features;
	}
	layer.ready = loader(o, this).then(function (fc) {
		layer.features = normalise(fc);
		if (o.where) { layer.filter(o.where); } else { layer.redraw(); }
		if (o.zoomTo) { layer.zoomTo(); }
		layer.loaded.fire({ layer: layer, count: layer.features.features.length });
		ms.dataLayerAdded.fire({ layer: layer });
		return layer;
	});
	return layer;
};

/** finds a data layer by id or (case-insensitive) name */
MS.getDataLayer = function (idOrName) {
	if (!this.dataLayers) { return null; }
	if (idOrName instanceof DataLayer) { return idOrName; }
	var key = String(idOrName).toLowerCase();
	for (var i = 0; i < this.dataLayers.length; i++) {
		var l = this.dataLayers[i];
		if (l.id.toLowerCase() === key || String(l.name).toLowerCase() === key) { return l; }
	}
	for (var j = 0; j < this.dataLayers.length; j++) {
		if (String(this.dataLayers[j].name).toLowerCase().indexOf(key) >= 0) { return this.dataLayers[j]; }
	}
	return null;
};

MS.listDataLayers = function () {
	return (this.dataLayers || []).filter(function (l) { return !l.options.internal; }).map(function (l) {
		return { id: l.id, name: l.name, type: l.type, count: l.native ? null : l.features.features.length, visible: l.visible, selected: l.selectedCount(),
			filter: l.filterWhere, opacity: l.opacity };
	});
};

MS.removeDataLayer = function (idOrName) {
	var l = this.getDataLayer(idOrName);
	if (l) { l.remove(); }
	return !!l;
};

MS.clearAllSelections = function () {
	(this.dataLayers || []).forEach(function (l) { if (l.selectedCount()) { l.clearSelection(); } });
};

/** map clicks select features of a layer (opts.add keeps the previous selection); call with null to stop */
MS.enableSelectByClick = function (idOrName, opts) {
	var l = idOrName ? this.getDataLayer(idOrName) : null;
	this.stopSelection();
	if (l) { this.startSelection(l, 'click', opts); if (opts && opts.add) { this.dataClickMode.add = true; } }
	else { this.dataClickMode = null; }
	return !!l;
};

// ------------------------------------------------------------------------------------------------- selection tools

/** the selection mode the keys say: Ctrl / Cmd adds, Shift removes, nothing makes a new selection */
function selMode(e) { return e && (e.ctrlKey || e.metaKey) ? 'add' : e && e.shiftKey ? 'remove' : 'new'; }
var SEL_COLOR = { 'new': '#2563eb', add: '#16a34a', remove: '#dc2626' };
var lastKeys = { ctrlKey: false, metaKey: false, shiftKey: false };
if (typeof document !== 'undefined') {
	['keydown', 'keyup'].forEach(function (t) {
		document.addEventListener(t, function (e) { lastKeys = { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }; }, true);
	});
	document.addEventListener('pointerdown', function (e) { lastKeys = { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }; }, true);
}

/**
 * Interactive selection on a data layer, the same on every map: tool 'click' (click features), 'rectangle' (drag a box),
 * 'polygon' (click vertices, double-click or Enter to finish) or 'lasso' (drag a free shape). Ctrl / Cmd adds to the
 * selection, Shift removes from it (the shape turns green / red), plain makes a new one. The tool stays on until
 * map.stopSelection(); each selection fires layer.selectionChanged and map.dataSelected with
 * { layer, count, added, removed, mode, source: 'tool' } and calls opts.onSelect with the same object.
 */
MS.startSelection = function (idOrName, tool, opts) {
	var ms = this, layer = typeof idOrName === 'object' ? idOrName : this.getDataLayer(idOrName);
	this.stopSelection();
	if (!layer) { throw new Error('No layer named ' + idOrName); }
	opts = opts || {};
	tool = tool || 'rectangle';
	var el = this.currentElement, offs = [];
	var state = { layer: layer, tool: tool, opts: opts, stop: function () { offs.forEach(function (o) { o(); }); offs = []; if (svg) { svg.remove(); } el.style.cursor = ''; ms.selecting = null; } };
	if (tool !== 'click') { ms.mutePopups(true); offs.push(function () { ms.mutePopups(false); }); }
	this.selecting = state;
	if (tool === 'click') { this.dataClickMode = { layer: layer, tool: true, opts: opts }; offs.push(function () { if (ms.dataClickMode && ms.dataClickMode.tool) { ms.dataClickMode = null; } }); return state; }
	if (getComputedStyle(el).position === 'static') { el.style.position = 'relative'; }
	var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), shape = document.createElementNS(NS, 'polygon');
	svg.setAttribute('style', 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:650;overflow:visible');
	shape.setAttribute('stroke-width', '2'); shape.setAttribute('stroke-dasharray', '6 4'); shape.setAttribute('stroke-linejoin', 'round');
	svg.appendChild(shape); el.appendChild(svg);
	el.style.cursor = 'crosshair';
	var pts = [], mode = 'new', dragging = false, hover = null;
	var at = function (e) { var r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
	var paint = function () {
		var c = SEL_COLOR[mode], all = hover && tool === 'polygon' ? pts.concat([hover]) : pts;
		shape.setAttribute('points', all.map(function (p) { return p[0] + ',' + p[1]; }).join(' '));
		shape.setAttribute('stroke', c); shape.setAttribute('fill', c); shape.setAttribute('fill-opacity', '0.14');
	};
	var finish = function () {
		var ring = pts;
		if (tool === 'rectangle' && pts.length === 4) {
			var x0 = pts[0][0], y0 = pts[0][1], x1 = pts[2][0], y1 = pts[2][1];
			if (Math.abs(x1 - x0) < 5 && Math.abs(y1 - y0) < 5) { x0 -= 4; y0 -= 4; x1 = x0 + 8; y1 = y0 + 8; }   // a click: a small box under it
			ring = [];
			for (var k = 0; k < 4; k++) { ring.push([x0 + (x1 - x0) * k / 4, y0]); }
			for (k = 0; k < 4; k++) { ring.push([x1, y0 + (y1 - y0) * k / 4]); }
			for (k = 0; k < 4; k++) { ring.push([x1 - (x1 - x0) * k / 4, y1]); }
			for (k = 0; k < 4; k++) { ring.push([x0, y1 - (y1 - y0) * k / 4]); }
		}
		pts = []; hover = null; paint();
		if (ring.length < 3) { return; }
		var coords = ring.map(function (p) { var ll = ms.pixelToLatLon(p[0], p[1]); return ll ? [ll.lon, ll.lat] : null; }).filter(Boolean);
		if (coords.length < 3) { return; }
		coords.push(coords[0]);
		layer.selectByGeometry({ type: 'Polygon', coordinates: [coords] }, { mode: mode, source: 'tool' }).then(function (r) { if (opts.onSelect) { opts.onSelect(r); } });
	};
	// capture: the map engine does not see the gestures of the tool (no panning, no box zoom, no double-click zoom)
	var on = function (type, fn) { el.addEventListener(type, fn, true); offs.push(function () { el.removeEventListener(type, fn, true); }); };
	var swallow = function (e) { e.stopPropagation(); if (e.cancelable && e.type !== 'touchstart') { e.preventDefault(); } };
	on('pointerdown', function (e) {
		if (e.button !== 0) { return; }
		swallow(e); mode = selMode(e);
		try { el.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
		var p = at(e);
		if (tool === 'polygon') { pts.push(p); paint(); return; }
		dragging = true; pts = tool === 'rectangle' ? [p, p, p, p] : [p]; paint();
	});
	on('pointermove', function (e) {
		var p = at(e), m = selMode(e);
		if (m !== mode && (dragging || pts.length)) { mode = m; }
		if (tool === 'polygon') { if (pts.length) { swallow(e); hover = p; paint(); } return; }
		if (!dragging) { return; }
		swallow(e);
		if (tool === 'rectangle') { var o = pts[0]; pts = [o, [p[0], o[1]], p, [o[0], p[1]]]; }
		else { var l = pts[pts.length - 1]; if (Math.abs(l[0] - p[0]) + Math.abs(l[1] - p[1]) > 3) { pts.push(p); } }
		paint();
	});
	on('pointerup', function (e) { if (!dragging) { return; } swallow(e); dragging = false; mode = selMode(e); finish(); });
	['mousedown', 'touchstart', 'click', 'contextmenu'].forEach(function (t) { on(t, function (e) { if (t !== 'contextmenu' || pts.length) { swallow(e); } }); });
	on('dblclick', function (e) { swallow(e); if (tool === 'polygon') { if (pts.length > 1) { pts.pop(); } finish(); } });
	var onKey = function (e) {
		if (e.key === 'Enter' && tool === 'polygon') { finish(); }
		else if (e.key === 'Escape') { pts = []; hover = null; dragging = false; paint(); }
		else if (dragging || pts.length) { mode = selMode(e); paint(); }
	};
	document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKey);
	offs.push(function () { document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKey); });
	return state;
};

MS.stopSelection = function () {
	if (this.selecting) { this.selecting.stop(); }
	this.selecting = null;
	return true;
};

/** map scale denominator <-> zoom level (Web Mercator at the equator, 96 dpi) */
mxn.scaleToZoom = function (scale) { return Math.log(591657527.591555 / scale) / Math.LN2; };
mxn.zoomToScale = function (zoom) { return 591657527.591555 / Math.pow(2, zoom); };

})();
