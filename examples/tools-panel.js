/*
 * mxn tools panel: every map command (mxn.commands.catalog) as buttons, grouped in an icon accordion on the right of the
 * map -- one group open at a time. Commands that need input ask for it in a modal, results appear as notifications.
 * UI: Variants Bootstrap 1.2 (MIT, https://variantsbootstrap.com) -- load its CSS + JS before this file.
 *
 *   mxnToolsPanel(map, { container: document.getElementById('map-wrap'), defaults: { place: 'Eiffel Tower' } });
 *
 * Plain browser JavaScript, works from file://, a web server or a CDN.
 */
(function () {

var ICONS = { View: 'eye', Basemap: 'layers', Controls: 'settings', Layers: 'grid', Query: 'filter', Analysis: 'zap', Draw: 'edit',
	Routing: 'car', Bookmarks: 'bookmark', Export: 'download', Help: 'info' };
var ORDER = ['View', 'Basemap', 'Layers', 'Query', 'Analysis', 'Draw', 'Routing', 'Bookmarks', 'Controls', 'Export', 'Help'];

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function icon(name) { return window.VB && VB.icon ? VB.icon(name) : ''; }
function words(name) { return name.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/^./, function (c) { return c.toUpperCase(); }); }

function notify(title, message, type, html) {
	if (window.VB && VB.notify) {
		VB.notify({ title: title, message: message, html: !!html, type: type || 'success', variant: 'jelly', position: 'bottom-left', timeout: type === 'danger' ? 7000 : 4500 });
	} else if (window.console) { console.log(title + ': ' + message); }
}

/** a result as short readable html */
function show(result) {
	if (result === undefined || result === null || result === true) { return 'Done.'; }
	if (typeof result === 'string' || typeof result === 'number') { return esc(result); }
	var json = JSON.stringify(result, null, 1);
	if (json.length > 900) { json = json.slice(0, 900) + '\n…'; }
	return '<pre class="mxn-tp-pre">' + esc(json) + '</pre>';
}

var STYLE = [
	'.mxn-tp{position:absolute;top:12px;right:12px;bottom:12px;z-index:800;display:flex;align-items:flex-start;gap:8px;pointer-events:none;font:13px/1.35 system-ui,sans-serif}',
	'.mxn-tp-rail{pointer-events:auto;display:flex;flex-direction:column;gap:6px;padding:6px;border-radius:14px;background:rgba(15,23,42,.82);backdrop-filter:blur(8px);box-shadow:0 6px 24px rgba(0,0,0,.25);max-height:100%;overflow:auto}',
	'.mxn-tp-rail button{width:38px;height:38px;border:0;border-radius:10px;background:transparent;color:#cbd5e1;cursor:pointer;display:grid;place-items:center;transition:background .2s,color .2s,transform .2s}',
	'.mxn-tp-rail button:hover{background:rgba(255,255,255,.1);color:#fff;transform:scale(1.06)}',
	'.mxn-tp-rail button[aria-expanded=true]{background:linear-gradient(135deg,#6366f1,#06b6d4);color:#fff}',
	'.mxn-tp-rail svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
	'.mxn-tp-panel{order:-1;pointer-events:auto;width:230px;max-height:100%;overflow:auto;padding:12px;border-radius:14px;background:rgba(255,255,255,.96);color:#0f172a;box-shadow:0 6px 24px rgba(0,0,0,.22);transform-origin:right top;animation:mxnTpIn .25s ease}',
	'.mxn-tp-panel[hidden]{display:none}',
	'.mxn-tp-panel h3{margin:0 0 8px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#64748b;display:flex;align-items:center;gap:6px}',
	'.mxn-tp-panel h3 svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2}',
	'.mxn-tp-list{display:grid;gap:6px}',
	'.mxn-tp-item{display:block;width:100%;text-align:left;border:1px solid #e2e8f0;background:#f8fafc;color:#1e1b4b;border-radius:10px;padding:8px 11px;cursor:pointer;font:600 13px/1.25 system-ui,sans-serif;transition:background .15s,border-color .15s,transform .15s}',
	'.mxn-tp-item:hover{background:#eef2ff;border-color:#a5b4fc;transform:translateX(-2px)}',
	'.mxn-tp-item:active{background:#e0e7ff}',
	'.mxn-tp-item[disabled]{opacity:.45;cursor:not-allowed;transform:none;background:#f8fafc;border-color:#e2e8f0}',
	'.mxn-tp-item small{display:block;margin-top:2px;font-size:11.5px;font-weight:400;color:#64748b}',
	'@keyframes mxnTpIn{from{opacity:0;transform:translateX(12px) scale(.97)}to{opacity:1;transform:none}}',
	'.mxn-tp-form{display:grid;gap:12px}',
	'.mxn-tp-form .row > label.vb-label{display:block;font-weight:600;margin-bottom:5px}',
	'.mxn-tp-form .row > .vb-check{font-weight:600}',
	'.mxn-tp-form .row > select.vb-select, .mxn-tp-form .row .vb-select-wrap, .mxn-tp-form .row .vb-select{width:100%}',
	'.mxn-tp-form .row .hint{display:block;color:#64748b;margin-top:4px;font-size:12px}',
	'.mxn-tp-form .row .opt{font-weight:400;font-size:11px;color:#94a3b8;margin-left:4px}',
	'.mxn-tp-form .vb-field,.mxn-tp-form .vb-number{width:100%}',
	'.mxn-tp-form input[type=text],.mxn-tp-form input[type=number],.mxn-tp-form select{width:100%;box-sizing:border-box;font:inherit;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#0f172a}',
	'.mxn-tp-pre{margin:4px 0 0;max-height:220px;overflow:auto;white-space:pre-wrap;font:11.5px/1.35 ui-monospace,Consolas,monospace}',
	'.mxn-tp-form .row.sample{padding:10px 12px;border-radius:12px;background:linear-gradient(135deg,rgba(99,102,241,.08),rgba(6,182,212,.08));border:1px solid rgba(99,102,241,.25)}',
	// Variants Bootstrap 1.2.0 opens picker panels under its own modals: lift them above (fixed in later builds)
	'.vb-float{z-index:1075 !important}',
	'@media (max-width:640px){.mxn-tp-panel{width:180px}}'
].join('\n');

window.mxnToolsPanel = function (map, opts) {
	opts = opts || {};
	var container = opts.container || map.currentElement.parentNode;
	var defaults = opts.defaults || {};
	if (!document.getElementById('mxn-tp-style')) {
		var st = document.createElement('style');
		st.id = 'mxn-tp-style';
		st.textContent = STYLE;
		document.head.appendChild(st);
	}
	var caps = mxn.commands.capabilities(map);
	var groups = {};
	mxn.commands.catalog.forEach(function (c) { (groups[c.group] = groups[c.group] || []).push(c); });
	var names = ORDER.filter(function (g) { return groups[g]; }).concat(Object.keys(groups).filter(function (g) { return ORDER.indexOf(g) < 0; }));

	var root = document.createElement('div');
	root.className = 'mxn-tp';
	root.innerHTML = '<div class="mxn-tp-rail" role="toolbar" aria-label="Map tools" aria-orientation="vertical">' + names.map(function (g) {
		return '<button type="button" data-g="' + esc(g) + '" aria-expanded="false" aria-controls="mxn-tp-panel" data-vb-tooltip="' + esc(g) +
			'" data-vb-tooltip-placement="left" aria-label="' + esc(g) + '">' + icon(ICONS[g] || 'grid') + '</button>';
	}).join('') + '</div><div class="mxn-tp-panel" id="mxn-tp-panel" hidden></div>';
	container.appendChild(root);
	var panel = root.querySelector('.mxn-tp-panel');

	function open(g) {
		var btns = root.querySelectorAll('.mxn-tp-rail button');
		var already = panel.getAttribute('data-g') === g && !panel.hidden;
		for (var i = 0; i < btns.length; i++) { btns[i].setAttribute('aria-expanded', String(!already && btns[i].getAttribute('data-g') === g)); }
		if (already) { panel.hidden = true; panel.removeAttribute('data-g'); return; }
		panel.setAttribute('data-g', g);
		panel.innerHTML = '<h3>' + icon(ICONS[g] || 'grid') + esc(g) + '</h3><div class="mxn-tp-list">' + groups[g].map(function (c) {
			var off = caps[c.name] === 'unsupported';
			return '<button type="button" class="mxn-tp-item" data-c="' + esc(c.name) + '"' + (off ? ' disabled' : '') +
				' title="' + esc(off ? 'Not available on this provider' : c.description) + '">' + esc(words(c.name)) +
				'<small>' + esc(c.description) + '</small></button>';
		}).join('') + '</div>';
		panel.hidden = false;
		panel.style.animation = 'none';
		void panel.offsetWidth;
		panel.style.animation = '';
	}

	root.querySelector('.mxn-tp-rail').addEventListener('click', function (e) {
		var b = e.target.closest('button[data-g]');
		if (b) { open(b.getAttribute('data-g')); }
	});
	panel.addEventListener('click', function (e) {
		var b = e.target.closest('button[data-c]');
		if (b && !b.disabled) { start(mxn.commands.get(b.getAttribute('data-c'))); }
	});

	function run(c, args) {
		return mxn.commands.run(map, c.name, args).then(function (r) {
			notify(words(c.name), show(r), 'success', true);
		}, function (err) {
			notify(words(c.name), err.message, 'danger');
		});
	}

	/**
	 * A value for every parameter that makes the command work straight away: the map's own centre, zoom, layers,
	 * fields, basemaps and controls, and sample values for the rest (colours, texts, places in Singapore ...).
	 */
	var PRESET = {
		zoomToCoordinate: { srid: 4326 }, panBy: { distance: 2, direction: 'east', unit: 'km' }, zoomToFeatureSize: { kind: 'city' },
		rotateTo: { degrees: 45 }, rotateBy: { degrees: 30 }, rotate: { direction: 'right' }, setPitch: { degrees: 50 }, toggle3D: { on: true },
		showControl: { visible: true }, exportPdf: { title: 'My mxn map' },
		addLayer: { type: 'geojson', url: 'data/world-countries.geojson', name: 'Countries' },
		showLayer: { visible: true }, setLayerOpacity: { percent: 50 }, setLayerScaleRange: { minScale: 50000000, maxScale: 1000 },
		setLayerSymbol: { symbol: 'star', color: '#7c3aed', size: 18 }, labelLayer: { field: 'name', size: 13, color: '#1f2937' },
		selectFeatures: { where: 'pop_max > 5000000' }, selectByAttribute: { field: 'name', value: 'Singapore' },
		filterFeatures: { where: 'pop_max > 1000000' }, heatmap: { fromColor: '#fde047', toColor: '#dc2626', radius: 30 },
		classifyLayer: {}, bufferSelection: { distance: 50, unit: 'km', color: '#0ea5e9' },
		spatialQuery: { nearLayer: 'Cities', distance: 400, nearWhere: "name = 'Singapore'" }, animateLayer: { type: 'columns', sizeField: 'pop_max', speed: 1, background: true },
		drawPoint: { symbol: 'star', color: '#e11d48', size: 20 }, drawLine: { color: '#2563eb', width: 4, dashed: false, arrow: true },
		drawPolyline: { color: '#16a34a', width: 4, dashed: true, arrow: false },
		drawPolygon: { fillColor: '#f59e0b', fillOpacity: 35, outlineColor: '#b45309', outlineWidth: 2 }, drawCircle: { color: '#7c3aed' },
		drawText: { text: 'Hello from mxn', color: '#111827', size: 18 }, measureDistance: { color: '#dc2626', prefix: 'Distance:' },
		drawFreehand: { color: '#0ea5e9', width: 4 }, drawGeometry: { color: '#db2777', text: '' },
		addBookmark: { name: 'Marina Bay' }, goToBookmark: { name: 'Marina Bay' }, removeBookmark: { name: 'Marina Bay' }
	};
	/** ready-made data for the animations (examples/data/anim-*.geojson): pick one in the Animate Layer pop-up */
	var ANIM_SAMPLES = [
		{ label: 'Wind -- global streamlines', url: 'data/anim-wind-streamlines.geojson', name: 'Wind', view: [20, 0, 2], type: 'wind', speedField: 'speed_ms', palette: 'wind' },
		{ label: 'Ocean currents', url: 'data/anim-ocean-currents.geojson', name: 'Ocean currents', view: [28, -45, 3], type: 'currents', speedField: 'speed_ms', palette: 'currents', mask: true },
		{ label: 'Sea swell -- lines', url: 'data/anim-sea-swell.geojson', name: 'Sea swell', view: [48, -25, 4], type: 'waves', sizeField: 'wave_height_m', speedField: 'period_s', mask: true },
		{ label: 'Sea state -- areas', url: 'data/anim-sea-state.geojson', name: 'Sea state', view: [-35, 40, 3], type: 'waves', sizeField: 'wave_height_m', speedField: 'period_s', directionField: 'dir_deg', mask: true },
		{ label: 'Traffic -- Singapore roads (speed)', url: 'data/anim-sg-traffic.geojson', name: 'Traffic', view: [1.33, 103.84, 12], type: 'traffic', speedField: 'speed_kmh', palette: 'traffic' },
		{ label: 'Flow -- Singapore roads by class', url: 'data/anim-sg-traffic.geojson', name: 'Road flow', view: [1.33, 103.84, 12], type: 'flow', speedField: 'speed_kmh', colorField: 'road_class' },
		{ label: 'Hurricanes now -- points', url: 'data/anim-storms-now.geojson', name: 'Storms', view: [5, 100, 2], type: 'hurricane', sizeField: 'radius_km', speedField: 'wind_kt', palette: 'storm' },
		{ label: 'Hurricane tracks -- lines', url: 'data/anim-storm-tracks.geojson', name: 'Storm tracks', view: [5, 100, 2], type: 'hurricane', sizeField: 'max_category', speedField: 'max_wind_kt', palette: 'storm' },
		{ label: 'Earthquakes M4.5+ (USGS) -- ripples', url: 'data/anim-earthquakes.geojson', name: 'Earthquakes', view: [5, 150, 2], type: 'ripple', sizeField: 'mag', speedField: 'mag', palette: 'heat' },
		{ label: 'Thunderstorm cells -- areas', url: 'data/anim-thunderstorm-cells.geojson', name: 'Thunderstorms', view: [0, 20, 4], type: 'lightning', speedField: 'strikes_min', sizeField: 'rain_mmh', palette: 'storm', style: { color: '#6d28d9', fillOpacity: 0.12, width: 1 } },
		{ label: 'Lightning strikes -- points', url: 'data/anim-lightning-strikes.geojson', name: 'Lightning', view: [0, 20, 4], type: 'lightning', speedField: 'current_ka', sizeField: 'current_ka', palette: 'storm' },
		{ label: 'Rain areas', url: 'data/anim-rain-areas.geojson', name: 'Rain', view: [48, 2, 4], type: 'rain', sizeField: 'rain_mmh', palette: 'rain', style: { color: '#1d4ed8', fillOpacity: 0.1, width: 1 } },
		{ label: 'Snow areas', url: 'data/anim-snow-areas.geojson', name: 'Snow', view: [46.5, 10, 5], type: 'snow', sizeField: 'snow_cm_24h', style: { color: '#0ea5e9', fillOpacity: 0.12, width: 1 } },
		{ label: 'Wildfires -- perimeters', url: 'data/anim-wildfires.geojson', name: 'Wildfires', view: [-35, 148, 6], type: 'fire', sizeField: 'frp_mw', style: { color: '#b91c1c', fillOpacity: 0.2, width: 1.5 } },
		{ label: 'Flight routes -- flow arcs', url: 'data/anim-flight-routes.geojson', name: 'Flights', view: [25, 40, 2], type: 'arcs', sizeField: 'passengers_k_week', speedField: 'flights_week', palette: 'cool' },
		{ label: 'Rivers -- currents', url: 'data/world-rivers.geojson', name: 'Rivers', view: [15, 20, 2], type: 'currents', speedField: 'scalerank', palette: 'ocean' },
		{ label: '3D columns -- city population', name: 'Cities', view: [25, 20, 2], type: 'columns', sizeField: 'pop_max', palette: 'cool' },
		{ label: 'Pulse -- countries by population', url: 'data/world-countries.geojson', name: 'Countries', view: [20, 20, 2], type: 'pulse', sizeField: 'POP_EST', speedField: 'GDP_MD', palette: 'heat' }
	];
	var COLORS = /color$/i;
	var FIELD_PARAMS = /^(field|speedField|sizeField|colorField)$/;
	var override = {};
	var NUMBER_STEP = { lat: 'any', lon: 'any', zoom: 1, level: 1, steps: 1, degrees: 5, percent: 5, size: 1, width: 1, radius: 5, distance: 'any',
		fillOpacity: 5, outlineWidth: 1, minScale: 1000, maxScale: 1000, srid: 1 };
	var c0 = null;

	function suggest(c, p) {
		if (override[p.name] !== undefined) { return override[p.name]; }
		if (defaults[p.name] !== undefined) { return defaults[p.name]; }
		var pre = PRESET[c.name] || {};
		if (FIELD_PARAMS.test(p.name)) { return fieldDefault(c, p, pre[p.name]); }
		if (pre[p.name] !== undefined) { return pre[p.name]; }
		var center = map.getCenter(), z = Math.round(map.getZoom());
		var layers = map.listDataLayers ? map.listDataLayers() : [];
		if (c.name === 'drawGeometry' && p.name === 'geometry') {
			var d = 0.01;
			return JSON.stringify({ type: 'LineString', coordinates: [[+(center.lon - d).toFixed(5), +(center.lat - d / 2).toFixed(5)],
				[+center.lon.toFixed(5), +(center.lat + d / 2).toFixed(5)], [+(center.lon + d).toFixed(5), +(center.lat - d / 2).toFixed(5)]] });
		}
		var guess = {
			lat: +center.lat.toFixed(5), lon: +center.lon.toFixed(5), zoom: Math.min(20, z + 2), level: Math.min(20, z + 1), steps: 1,
			place: 'Marina Bay Sands, Singapore', from: 'Marina Bay Sands, Singapore', to: 'Changi Airport, Singapore', mode: 'driving',
			// removeLayer: the layer added last; the others: the point layer of the demo (Cities) when it is there
			layer: !layers.length ? '' : c.name === 'removeLayer' ? layers[layers.length - 1].name :
				(layers.filter(function (l) { return /cit/i.test(l.name); })[0] || layers[0]).name,
			title: 'My map', visible: true, on: true
		};
		if (p.name === 'name' && c.name === 'setBasemap') { var b = map.listBasemaps ? map.listBasemaps() : []; return b.indexOf('satellite') >= 0 ? 'satellite' : b[0]; }
		if (p.name === 'control') { return 'scale'; }
		return guess[p.name] !== undefined ? guess[p.name] : '';
	}

	/** the layer the form works on: the one picked in it, else the suggested one */
	function formLayer(c) {
		var lp = c.params.filter(function (x) { return x.name === 'layer'; })[0];
		var n = lp ? suggest(c, lp) : '';
		return n && map.getDataLayer ? map.getDataLayer(n) : null;
	}
	function fieldsOf(layer) {
		if (!layer || !layer.fields) { return []; }
		try { return layer.fields().map(function (f) { return typeof f === 'string' ? { name: f, type: 'string' } : f; }); } catch (e) { return []; }
	}
	/** a field of the chosen layer that suits the parameter: the preset when the layer has it, else a good guess */
	function fieldDefault(c, p, preset) {
		var fs = fieldsOf(formLayer(c)), names = fs.map(function (f) { return f.name; });
		if (preset !== undefined && (!fs.length || names.indexOf(preset) >= 0)) { return preset; }
		if (p.optional && p.name === 'colorField') { return ''; }
		var num = fs.filter(function (f) { return f.type === 'number'; }), str = fs.filter(function (f) { return f.type === 'string'; });
		var like = function (list, re) { return (list.filter(function (f) { return re.test(f.name); })[0] || {}).name; };
		if (p.name === 'speedField') { return like(num, /speed|wind|kmh|_ms|rate|strike|period/i) || (p.optional ? '' : (num[0] || {}).name || ''); }
		if (p.name === 'sizeField') { return like(num, /height|mag|size|pop|rate|mm|cm|frp|radius|ka|passeng|area/i) || (num[0] || {}).name || ''; }
		if (c.name === 'classifyLayer') {
			// a text field with a handful of values (continent, class, type ...)
			var l = formLayer(c), best = null;
			str.forEach(function (f) {
				var seen = {};
				(l.features ? l.features.features : []).forEach(function (x) { seen[x.properties[f.name]] = 1; });
				var n = Object.keys(seen).length;
				if (n >= 2 && n <= 15 && (!best || n < best.n)) { best = { name: f.name, n: n }; }
			});
			return best ? best.name : (names[0] || '');
		}
		if (c.name === 'labelLayer' || c.name === 'selectByAttribute') { return like(str, /^name$/i) || like(str, /name/i) || (str[0] || {}).name || names[0] || ''; }
		return like(num, /pop|mag|speed/i) || names[0] || '';
	}

	/** the choices of a parameter: its enum, or what the map has (layers, fields of the chosen layer, basemaps, controls, bookmarks) */
	function choicesOf(c, p) {
		if (p['enum']) { return p['enum']; }
		var layers = map.listDataLayers ? map.listDataLayers().map(function (l) { return l.name; }) : [];
		if (p.name === 'layer' || p.name === 'nearLayer') { return layers; }
		if (FIELD_PARAMS.test(p.name)) {
			var fs = fieldsOf(formLayer(c)).map(function (f) { return f.name; });
			return fs.length ? fs : null;
		}
		if (p.name === 'name' && c.name === 'setBasemap' && map.listBasemaps) { return map.listBasemaps(); }
		if (p.name === 'control' && map.listControls) { try { return map.listControls(); } catch (e) { return null; } }
		if (p.name === 'name' && /^(goTo|remove)Bookmark$/.test(c.name) && map.listBookmarks) {
			var bm = map.listBookmarks().map(function (x) { return x.name || x; });
			return bm.length ? bm : null;
		}
		if (p.name === 'srid') { return [4326, 3857]; }
		if (p.name === 'direction' && c.name === 'rotate') { return ['left', 'right', 'reset', 'north', 'east', 'south', 'west']; }
		return null;
	}

	/** one form field, built with Variants Bootstrap components (they initialise themselves when added to the page) */
	function field(p, i) {
		var c = c0, id = 'mxn-tp-' + i, v = suggest(c, p);
		var name = esc(words(p.name)) + (p.optional ? ' <span class="opt">optional</span>' : '');
		var help = '<small class="hint">' + esc(p.description) + '</small>';
		var choices = choicesOf(c, p);
		if (p.type === 'boolean') {
			return '<div class="row"><label class="vb-check" data-vb-variant="switch-ios"><input class="vb-check-input" type="checkbox" id="' + id + '"' + (v ? ' checked' : '') +
				'> <span class="vb-check-label">' + name + '</span></label>' + help + '</div>';
		}
		if (choices && choices.length) {
			return '<div class="row"><label class="vb-label" for="' + id + '">' + name + '</label><select class="vb-select" data-vb-variant="floating" id="' + id + '">' +
				(p.optional ? '<option value="">(none)</option>' : '') + choices.map(function (o) {
					return '<option' + (String(o) === String(v) ? ' selected' : '') + '>' + esc(o) + '</option>';
				}).join('') + '</select>' + help + '</div>';
		}
		if (COLORS.test(p.name)) {
			return '<div class="row"><span class="vb-field" data-vb-variant="outline" data-vb-colorpicker="classic"><input class="vb-field-input" id="' + id + '" value="' + esc(v || '#2563eb') +
				'"><label class="vb-field-label" for="' + id + '">' + name + '</label></span>' + help + '</div>';
		}
		if (p.type === 'number' && NUMBER_STEP[p.name] !== 'any') {
			return '<div class="row"><label class="vb-label" for="' + id + '">' + name + '</label><div class="vb-number" data-vb-variant="split"><input class="vb-number-input" type="number" id="' + id +
				'" step="' + (NUMBER_STEP[p.name] || 1) + '" value="' + esc(v) + '"></div>' + help + '</div>';
		}
		if (p.type === 'object') {
			return '<div class="row"><span class="vb-field" data-vb-variant="outline"><textarea class="vb-field-input" id="' + id + '" rows="4">' + esc(v) +
				'</textarea><label class="vb-field-label" for="' + id + '">' + name + '</label></span>' + help + '</div>';
		}
		return '<div class="row"><span class="vb-field" data-vb-variant="outline"><input class="vb-field-input" id="' + id + '" type="' + (p.type === 'number' ? 'number" step="any' : 'text') +
			'" value="' + esc(v) + '"><label class="vb-field-label" for="' + id + '">' + name + '</label></span>' + help + '</div>';
	}

	var modal = opts.modal || document.getElementById('mxn-tp-modal');
	if (!modal) {
		modal = document.createElement('div');
		modal.className = 'vb-modal';
		modal.id = 'mxn-tp-modal';
		modal.setAttribute('data-vb-variant', 'slide-up');
		modal.innerHTML = '<div class="vb-modal-dialog"><div class="vb-modal-content">' +
			'<div class="vb-modal-header"><h5 class="vb-modal-title"></h5><button type="button" class="vb-close" data-vb-dismiss="modal" aria-label="Close"></button></div>' +
			'<div class="vb-modal-body"><form class="mxn-tp-form" id="mxn-tp-form"></form></div>' +
			'<div class="vb-modal-footer"><button type="button" class="vb-btn" data-vb-fill="ghost" data-vb-dismiss="modal">Cancel</button>' +
			'<button type="submit" form="mxn-tp-form" class="vb-btn vb-primary" data-vb-variant="slide">Run<span class="vb-btn-part"><i class="vb-i" data-vb-i="play"></i></span></button></div>' +
			'</div></div>';
		document.body.appendChild(modal);
	}
	var form = modal.querySelector('form');
	form.addEventListener('submit', function (e) {
		e.preventDefault();
		var c = c0;
		var args = c.params.map(function (p, i) {
			var el = document.getElementById('mxn-tp-' + i);
			if (p.type === 'boolean') { return el.checked; }
			var v = el.value.trim();
			if (v === '') { return undefined; }
			return p.type === 'number' ? Number(v) : v;
		});
		if (window.VB && VB.modal) { VB.modal(modal).close(); }
		var smp = c.name === 'animateLayer' && form.getAttribute('data-sample') ? ANIM_SAMPLES[+form.getAttribute('data-sample')] : null;
		if (smp && (smp.directionField || smp.mask) && args[1] && args[1] !== 'reveal') {
			// the sample's extra settings (direction of the swell ...): the layer method takes them all
			try {
				map.getDataLayer(args[0]).animate(args[1], { speedField: args[2], sizeField: args[3], colorField: args[4], palette: args[5], speed: args[6], background: args[7] === false ? false : undefined, directionField: smp.directionField, mask: smp.mask ? 'Land' : undefined });
				notify(words(c.name), show({ layer: args[0], animation: args[1] }), 'success', true);
			} catch (err) { notify(words(c.name), err.message, 'danger'); }
			return;
		}
		run(c, args);
	});
	/** the values in the form now, by parameter name */
	function formValues() {
		var v = {};
		(c0 ? c0.params : []).forEach(function (p, i) {
			var el = document.getElementById('mxn-tp-' + i);
			if (el) { v[p.name] = p.type === 'boolean' ? el.checked : el.value; }
		});
		return v;
	}
	// another layer picked: its fields in the field lists
	form.addEventListener('change', function (e) {
		var c = c0;
		if (!c || !e.target.id) { return; }
		if (e.target.id === 'mxn-tp-sample') { useSample(+e.target.value); return; }
		var i = +e.target.id.replace('mxn-tp-', '');
		if (!c.params[i] || c.params[i].name !== 'layer') { return; }
		var keep = formValues();
		c.params.forEach(function (p) { if (FIELD_PARAMS.test(p.name)) { delete keep[p.name]; } });
		render(c, keep);
	});
	/** a ready-made animation: loads its data (once), shows its place, fills the form */
	function useSample(k) {
		var smp = ANIM_SAMPLES[k];
		if (!smp) { form.removeAttribute('data-sample'); return; }
		var l = map.getDataLayer(smp.name);
		if (smp.mask && !map.getDataLayer('Land')) {   // the coasts of the sea: the waves and currents stay off the land
			map.addData({ type: 'geojson', url: 'data/world-countries.geojson', name: 'Land', style: { color: '#475569', width: 0.6, fillOpacity: 0 }, popup: false });
		}
		if (!l && smp.url) { l = map.addData({ type: 'geojson', url: smp.url, name: smp.name, style: smp.style || {}, popup: true }); }
		if (!l) { notify('Sample', 'No layer "' + smp.name + '" on the map', 'danger'); return; }
		var go = function () {
			if (smp.view) { map.setCenterAndZoom(new mxn.LatLonPoint(smp.view[0], smp.view[1]), smp.view[2]); }
			render(c0, { layer: smp.name, type: smp.type, speedField: smp.speedField || '', sizeField: smp.sizeField || '', colorField: smp.colorField || '', palette: smp.palette || '', speed: 1, background: true }, k);
		};
		(l.ready || Promise.resolve()).then(go, function (err) { notify('Sample', err.message, 'danger'); });
	}

	function render(c, values, sample) {
		override = values || {};
		var head = '<p style="margin:0;color:#475569">' + esc(c.description) + '</p>';
		if (c.name === 'animateLayer') {
			head += '<div class="row sample"><label class="vb-label" for="mxn-tp-sample">Sample data <span class="opt">loads a ready-made layer</span></label><select class="vb-select" data-vb-variant="floating" id="mxn-tp-sample">' +
				'<option value="">(a layer on the map)</option>' + ANIM_SAMPLES.map(function (x, k) { return '<option value="' + k + '"' + (k === sample ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('') +
				'</select><small class="hint">Wind, currents, waves, traffic, storms, earthquakes, rain, snow, fire, flights ... with their fields set.</small></div>';
		}
		form.innerHTML = head + c.params.map(field).join('') +
			'<p class="hint" style="margin:0;color:#64748b;font-size:12px">Same call in code: <code>mxn.commands.run(map, \'' + esc(c.name) + '\', [...])</code></p>';
		if (sample !== undefined) { form.setAttribute('data-sample', sample); } else { form.removeAttribute('data-sample'); }
		override = {};
	}

	function start(c) {
		c0 = c;
		if (!c.params.length) { run(c, []); return; }
		modal.querySelector('.vb-modal-title').textContent = words(c.name);
		render(c, {});
		if (window.VB && VB.modal) { VB.modal(modal).open(); }
	}

	// the selection tools: how many are selected now
	if (map.dataSelected) {
		map.dataSelected.addHandler(function (n, src, e) {
			if (!e || e.source !== 'tool') { return; }
			var what = e.mode === 'remove' ? '-' + (e.removed || 0) : e.mode === 'add' ? '+' + (e.added || 0) : (e.added || 0) + ' new';
			notify(e.layer.name + ': ' + e.count + ' selected', what + ' (Ctrl / Cmd adds, Shift removes)', 'info');
		});
	}

	return { open: open, element: root };
};

})();
