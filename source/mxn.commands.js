/*
 * mxn.commands.js -- navigation, basemaps, controls, export, bookmarks, drawing and the command dispatcher.
 *
 * 1) Map methods that work on every provider (generic implementation from the core API, provider-native when a
 *    commands/mxn.<impl>.commands.js module offers more): map.panBy(500, 'north'), map.rotateTo(90), map.setBasemap('dark'),
 *    map.showControl('scale', true), map.exportImage(), map.startDrawing('polygon', {...}) ...
 *
 * 2) mxn.commands -- a catalogue of named commands with JSON-schema parameters, a safe parser for call strings
 *    ('panBy(500, "north")' -- no eval) and JSON tool calls, and generators for LLM tool definitions
 *    (Anthropic / OpenAI formats). An AI agent picks a command; mxn runs it on whatever provider is showing.
 *
 * Provider hooks (all optional): getBearing, setBearing, getPitch, setPitch, flyTo, setBasemapNamed, basemapNames,
 * setControlVisible, controlNames, exportImage, onPointer, set3D, geocodeNative, pixelToLatLon, latLonToPixel.
 */
(function () {

'use strict';

var MS = mxn.Mapstraction.prototype;

function hook(ms, name, args, fallback) {
	return ms.providerHook(name, args || [], fallback);
}

// ------------------------------------------------------------------------------------------------- screen <-> map

/** Web Mercator x/y in 0..1 (the world square) */
function mercX(lon) { return (lon + 180) / 360; }
function mercY(lat) { var s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); }
function mercFrame(ms) {
	var b = ms.getBounds(), el = ms.currentElement;
	if (!b || !el) { return null; }
	var x0 = mercX(b.sw.lon), x1 = mercX(b.ne.lon);
	if (x1 <= x0) { x1 += 1; }   // the view crosses the antimeridian
	return { x0: x0, x1: x1, y0: mercY(b.ne.lat), y1: mercY(b.sw.lat), w: el.clientWidth, h: el.clientHeight };
}

/**
 * Container pixel {x, y} of a coordinate, or null when it is not on screen (the far side of a globe). Uses the engine's
 * own projection when it has one (rotated, tilted and 3D views, Chinese map coordinates); otherwise a north-up Web
 * Mercator view from the map bounds.
 */
MS.latLonToPixel = function (lat, lon, height) {
	if (this.invoker.has('latLonToPixel')) {
		try { return this.invoker.go('latLonToPixel', [lat, lon, height || 0]); } catch (e) { /* not ready: the bounds below */ }
	}
	var f = mercFrame(this);
	if (!f) { return null; }
	var x = mercX(lon);
	if (x < f.x0 - 0.5) { x += 1; }
	return { x: (x - f.x0) / (f.x1 - f.x0) * f.w, y: (mercY(lat) - f.y0) / (f.y1 - f.y0) * f.h };
};

/** coordinate {lat, lon} under a container pixel (the engine's projection, or the bounds of a north-up Mercator view) */
MS.pixelToLatLon = function (x, y) {
	if (this.invoker.has('pixelToLatLon')) {
		try { return this.invoker.go('pixelToLatLon', [x, y]); } catch (e) { /* the bounds below */ }
	}
	var f = mercFrame(this);
	if (!f) { return null; }
	var mx = f.x0 + x / f.w * (f.x1 - f.x0), my = f.y0 + y / f.h * (f.y1 - f.y0);
	var lon = mx * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180 / Math.PI;
	return { lat: lat, lon: ((lon + 540) % 360) - 180 };
};
mxn.util.mercX = mercX; mxn.util.mercY = mercY;

/** no feature pop-ups while a tool uses the clicks (drawing, selecting): mutePopups(true) / (false), counted */
MS.mutePopups = function (on) {
	this._popupMute = Math.max(0, (this._popupMute || 0) + (on ? 1 : -1));
	var muted = this._popupMute > 0;
	if (muted !== !!this.popupsMuted) {
		this.popupsMuted = muted;
		hook(this, 'setPopupsEnabled', [!muted], null);
	}
	return muted;
};

function unsupported(ms, what) {
	return mxn.ProviderError(what + ' is not supported by ' + ms.api, 'unsupported');
}

function point(lat, lon) { return new mxn.LatLonPoint(Number(lat), Number(lon)); }

// ------------------------------------------------------------------------------------------------- navigation

var DIRECTIONS = { north: 0, n: 0, up: 0, northeast: 45, ne: 45, east: 90, e: 90, right: 90, southeast: 135, se: 135,
	south: 180, s: 180, down: 180, southwest: 225, sw: 225, west: 270, w: 270, left: 270, northwest: 315, nw: 315 };

/** typical zoom level that frames an object of this kind */
var FEATURE_ZOOM = { house: 19, building: 18, block: 17, road: 16, street: 16, neighbourhood: 14, neighborhood: 14, district: 13,
	town: 12, city: 11, metro: 10, county: 9, region: 7, state: 6, province: 6, country: 5, continent: 3, world: 2 };

/** zoom to a coordinate (srid 4326 lat/lon or 3857 x/y metres) */
MS.zoomToCoordinate = function (lat, lon, zoom, srid) {
	var p;
	if (Number(srid) === 3857 || Number(srid) === 102100) {
		var ll = mxn.util.mercatorToLatLon(Number(lon), Number(lat));
		p = point(ll.lat, ll.lon);
	}
	else {
		p = point(lat, lon);
	}
	var z = typeof zoom === 'number' ? zoom : 15;
	if (!hook(this, 'flyTo', [p.lat, p.lon, z], false)) { this.setCenterAndZoom(p, z); }
	return { lat: p.lat, lon: p.lon, zoom: z };
};

/** pan by a distance in a compass direction (north/south/east/west/ne/... or degrees from north) */
MS.panBy = function (distance, direction, unit) {
	var metres = mxn.util.toMetres(distance, unit || 'm');
	var bearing = typeof direction === 'number' ? direction : DIRECTIONS[String(direction || 'north').toLowerCase().replace(/[\s-]/g, '')];
	if (bearing === undefined) { throw new Error('Unknown direction "' + direction + '" (use north, south, east, west, northeast ... or degrees)'); }
	var c = this.getCenter();
	var d = mxn.util.destination(c.lat, c.lon, bearing, metres);
	this.setCenter(point(d.lat, d.lon), { pan: true });
	return { lat: d.lat, lon: d.lon };
};

MS.zoomTo = function (level) {
	var z = Math.max(0, Number(level));
	this.setZoom(z);
	this._zoomTarget = { z: z, t: Date.now() };   // animated providers report the old zoom for a moment
	return z;
};

function currentZoom(ms) {
	var t = ms._zoomTarget;
	return t && Date.now() - t.t < 1500 ? t.z : Math.round(ms.getZoom());
}

MS.zoomIn = function (steps) {
	return this.zoomTo(currentZoom(this) + (Number(steps) || 1));
};

MS.zoomOut = function (steps) {
	return this.zoomTo(currentZoom(this) - (Number(steps) || 1));
};

/** zoom to frame an object kind: house, building, road, street, neighbourhood, city, region, country, continent, world */
MS.zoomToFeatureSize = function (kind) {
	var z = FEATURE_ZOOM[String(kind).toLowerCase()];
	if (z === undefined) { throw new Error('Unknown size "' + kind + '" (use ' + Object.keys(FEATURE_ZOOM).join(', ') + ')'); }
	this.setZoom(z);
	return z;
};

MS.getBearing = function () { return hook(this, 'getBearing', [], 0); };

/** rotate so that `degrees` (clockwise from north) points up; 0 = north up */
MS.rotateTo = function (degrees) {
	var d = ((Number(degrees) % 360) + 360) % 360;
	if (hook(this, 'setBearing', [d], false) === false) { throw unsupported(this, 'Map rotation'); }
	return d;
};

MS.rotateBy = function (degrees) {
	return this.rotateTo(this.getBearing() + Number(degrees));
};

/** rotate left/right (90°) or to face a compass direction */
MS.rotate = function (direction) {
	var d = String(direction).toLowerCase();
	if (d === 'left') { return this.rotateBy(-90); }
	if (d === 'right') { return this.rotateBy(90); }
	if (d === 'reset') { return this.rotateTo(0); }
	if (DIRECTIONS[d] !== undefined) { return this.rotateTo(DIRECTIONS[d]); }
	return this.rotateBy(Number(direction));
};

MS.getPitch = function () { return hook(this, 'getPitch', [], 0); };

MS.setPitch = function (degrees) {
	if (hook(this, 'setPitch', [Number(degrees)], false) === false) { throw unsupported(this, 'Tilting the map'); }
	return Number(degrees);
};

/** switch between the 2D map and a 3D view (ArcGIS SceneView, tilted GL map, Cesium scene mode ...) */
MS.toggle3D = function (on) {
	var want = typeof on === 'boolean' ? on : !this.is3D;
	var r = hook(this, 'set3D', [want], undefined);
	if (r === undefined) {
		if (this.invoker.has('setPitch')) { this.setPitch(want ? 60 : 0); r = true; }
		else { throw unsupported(this, '3D view'); }
	}
	this.is3D = want;
	return want;
};

/** center, zoom, bearing, pitch, bounds and corner coordinates, scale */
MS.getViewInfo = function () {
	var c = this.getCenter(), b = this.getBounds(), z = this.getZoom();
	var r = mxn.libs && mxn.libs.loaded[this.api];
	var round = function (v) { return Math.round(v * 1e6) / 1e6; };
	return {
		provider: this.api,
		providerName: r ? r.provider.name : this.api,
		version: r ? r.version : null,
		center: { lat: round(c.lat), lon: round(c.lon) },
		zoom: z,
		scale: Math.round(mxn.zoomToScale ? mxn.zoomToScale(z) : 591657527.591555 / Math.pow(2, z)),
		bearing: this.getBearing(),
		pitch: this.getPitch(),
		bounds: { south: round(b.sw.lat), west: round(b.sw.lon), north: round(b.ne.lat), east: round(b.ne.lon) },
		corners: {
			northWest: { lat: round(b.ne.lat), lon: round(b.sw.lon) }, northEast: { lat: round(b.ne.lat), lon: round(b.ne.lon) },
			southEast: { lat: round(b.sw.lat), lon: round(b.ne.lon) }, southWest: { lat: round(b.sw.lat), lon: round(b.sw.lon) }
		}
	};
};

if (!mxn.zoomToScale) {
	mxn.zoomToScale = function (zoom) { return 591657527.591555 / Math.pow(2, zoom); };
	mxn.scaleToZoom = function (scale) { return Math.log(591657527.591555 / scale) / Math.LN2; };
}

/**
 * Shows the bearing (and distance) from a pivot point to the mouse in an HTML element -- KolorMap's mouseBearing,
 * now generic (pointer events from the provider's commands module). Returns a function that stops it.
 */
MS.mouseBearing = function (element, pivot) {
	var el = typeof element === 'string' ? document.getElementById(element) : element;
	var p = pivot || this.getCenter();
	var off = hook(this, 'onPointer', ['move', function (e) {
		var r = Math.PI / 180;
		var y = Math.sin((e.lon - p.lon) * r) * Math.cos(e.lat * r);
		var x = Math.cos(p.lat * r) * Math.sin(e.lat * r) - Math.sin(p.lat * r) * Math.cos(e.lat * r) * Math.cos((e.lon - p.lon) * r);
		var brg = (Math.atan2(y, x) / r + 360) % 360;
		var d = mxn.geo ? mxn.geo.distance(p.lat, p.lon, e.lat, e.lon) : 0;
		if (el) { el.innerHTML = brg.toFixed(1) + '&deg; &middot; ' + (d >= 1000 ? (d / 1000).toFixed(2) + ' km' : Math.round(d) + ' m'); }
	}], null);
	if (!off) { throw unsupported(this, 'mouseBearing'); }
	return off;
};

// ------------------------------------------------------------------------------------------------- basemaps

var MAPTYPE = { road: mxn.Mapstraction.ROAD, satellite: mxn.Mapstraction.SATELLITE, hybrid: mxn.Mapstraction.HYBRID, physical: mxn.Mapstraction.PHYSICAL };

MS.listBasemaps = function () {
	var r = mxn.libs && mxn.libs.loaded[this.api];
	var names = hook(this, 'basemapNames', [], null) || (r && r.provider.basemaps) || Object.keys(mxn.Basemaps.raster);
	return names.slice();
};

/** switch the basemap by canonical name (streets, satellite, hybrid, topo, terrain, light, dark, osm, offline, onemap ...) */
MS.setBasemap = function (name) {
	var n = String(name).toLowerCase().replace(/\s+/g, '-');
	var pid = (mxn.libs && mxn.libs.loaded[this.api] && mxn.libs.loaded[this.api].providerId) || this.api;
	if (mxn.config.strictLicensing !== false && mxn.Basemaps.esriOnly.indexOf(n) >= 0 && ['esri', 'esrileaflet'].indexOf(pid) < 0) {
		throw mxn.ProviderError('Esri basemaps are for ArcGIS clients (esri, esrileaflet) -- see docs/LICENSING.md', 'policy');
	}
	if (hook(this, 'setBasemapNamed', [n], false)) { this.currentBasemap = n; return n; }
	if (MAPTYPE[n] !== undefined) { this.setMapType(MAPTYPE[n]); this.currentBasemap = n; return n; }
	var path = mxn.Basemaps.raster[n];
	if (path && this.invoker.has('addTileMap')) {
		this.addTileMap(path, { addControl: true, makeCurrent: false });
		this.setMapType(path);
		this.currentBasemap = n;
		return n;
	}
	throw new Error(this.api + ' has no basemap "' + name + '" (available: ' + this.listBasemaps().join(', ') + ')');
};

// ------------------------------------------------------------------------------------------------- controls

var CONTROLS = ['zoom', 'scale', 'layers', 'overview', 'pan', 'compass', 'fullscreen', 'locate', 'attribution', 'pitch'];

MS.listControls = function () {
	return hook(this, 'controlNames', [], null) || ['zoom', 'scale', 'layers', 'overview', 'pan'];
};

/** show/hide a map control: zoom, scale, layers (basemap switcher), overview, pan, compass, fullscreen, locate ... */
MS.showControl = function (name, visible) {
	var n = String(name).toLowerCase().replace(/[\s_-]/g, '');
	n = { maptype: 'layers', basemapgallery: 'layers', basemaptoggle: 'layers', layerlist: 'layers', scalebar: 'scale', minimap: 'overview',
		overviewmap: 'overview', zoomcontrol: 'zoom', home: 'zoom', navigation: 'zoom', navigationtoggle: 'compass' }[n] || n;
	var on = visible !== false && visible !== 'false';
	if (hook(this, 'setControlVisible', [n, on], false)) { return true; }
	var args = mxn.util.merge({}, this.addControlsArgs || {});
	var key = { zoom: 'zoom', scale: 'scale', layers: 'map_type', overview: 'overview', pan: 'pan' }[n];
	if (!key) { throw unsupported(this, 'The "' + name + '" control'); }
	args[key] = on ? (key === 'zoom' ? 'small' : true) : false;
	this.addControls(args);
	return true;
};

// ------------------------------------------------------------------------------------------------- export

/** rasterises the map container: <canvas> layers + <img> tiles (CORS permitting) + SVG overlays */
function rasterise(el) {
	return new Promise(function (resolve, reject) {
		var rect = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
		var cv = document.createElement('canvas');
		cv.width = Math.round(rect.width * dpr); cv.height = Math.round(rect.height * dpr);
		var ctx = cv.getContext('2d');
		ctx.scale(dpr, dpr);
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, rect.width, rect.height);
		var items = Array.prototype.slice.call(el.querySelectorAll('canvas, img, svg'));
		var tasks = items.map(function (n) {
			var r = n.getBoundingClientRect();
			var style = window.getComputedStyle(n);
			if (style.visibility === 'hidden' || style.display === 'none' || r.width === 0 || r.height === 0) { return null; }
			var x = r.left - rect.left, y = r.top - rect.top, op = Number(style.opacity || 1);
			if (n.tagName === 'CANVAS') {
				return function () { try { ctx.globalAlpha = op; ctx.drawImage(n, x, y, r.width, r.height); } catch (e) { /* tainted */ } };
			}
			if (n.tagName === 'IMG') {
				var src = n.currentSrc || n.src;
				var safe = /^data:|^blob:/.test(src) || n.crossOrigin || new URL(src, location.href).origin === location.origin;
				if (safe) {
					return function () { try { if (n.complete) { ctx.globalAlpha = op; ctx.drawImage(n, x, y, r.width, r.height); } } catch (e) { /* tainted */ } };
				}
				// re-load cross-origin images with CORS so they do not taint the canvas; skip them if the server refuses
				return new Promise(function (res) {
					var im = new Image();
					im.crossOrigin = 'anonymous';
					im.onload = function () { res(function () { ctx.globalAlpha = op; ctx.drawImage(im, x, y, r.width, r.height); }); };
					im.onerror = function () { res(null); };
					im.src = src;
				});
			}
			return new Promise(function (res) {
				var img = new Image();
				var xml = new XMLSerializer().serializeToString(n);
				if (xml.indexOf('xmlns=') < 0) { xml = xml.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'); }
				img.onload = function () { res(function () { ctx.globalAlpha = op; ctx.drawImage(img, x, y, r.width, r.height); }); };
				img.onerror = function () { res(null); };
				img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
			});
		}).filter(Boolean);
		Promise.all(tasks).then(function (draws) {
			draws.forEach(function (d) { if (typeof d === 'function') { d(); } });
			ctx.globalAlpha = 1;
			try { resolve(cv.toDataURL('image/png')); }
			catch (e) { reject(new Error('The map image is protected by its tile server (CORS); this provider cannot export images.')); }
		});
	});
}

/** Promise<data URL (PNG)> of the current map view */
MS.exportImage = function () {
	var p = hook(this, 'exportImage', [], null);
	return p ? Promise.resolve(p) : rasterise(this.currentElement);
};

MS.downloadImage = function (filename) {
	var me = this;
	return this.exportImage().then(function (url) {
		var a = document.createElement('a');
		a.href = url;
		a.download = filename || ('map-' + me.api + '.png');
		document.body.appendChild(a);
		a.click();
		a.remove();
		return url;
	});
};

/** opens a printable page with the map image (use the browser's "Save as PDF") */
MS.exportPdf = function (title) {
	var me = this;
	var w = window.open('', '_blank');
	return this.exportImage().then(function (url) {
		var info = me.getViewInfo();
		var html = '<!doctype html><html><head><meta charset="utf-8"><title>' + mxn.util.escapeHTML(title || 'Map') + '</title>' +
			'<style>body{font:14px system-ui;margin:24px}img{max-width:100%;border:1px solid #ccc}@page{size:landscape}</style></head><body>' +
			'<h1>' + mxn.util.escapeHTML(title || 'Map') + '</h1><img src="' + url + '"><p>' + mxn.util.escapeHTML(info.providerName) +
			' &middot; center ' + info.center.lat + ', ' + info.center.lon + ' &middot; zoom ' + info.zoom + ' &middot; ' + new Date().toLocaleString() + '</p>' +
			'<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>';
		if (w) { w.document.open(); w.document.write(html); w.document.close(); }
		return url;
	});
};

// ------------------------------------------------------------------------------------------------- bookmarks

function loadBookmarks() {
	try { return JSON.parse(localStorage.getItem('mxn.bookmarks') || '{}'); } catch (e) { return {}; }
}
function saveBookmarks(b) {
	try { localStorage.setItem('mxn.bookmarks', JSON.stringify(b)); } catch (e) { /* storage disabled */ }
}

MS.addBookmark = function (name) {
	var b = loadBookmarks(), c = this.getCenter();
	b[name] = { lat: c.lat, lon: c.lon, zoom: this.getZoom(), bearing: this.getBearing(), created: new Date().toISOString() };
	saveBookmarks(b);
	return b[name];
};

MS.goToBookmark = function (name) {
	var b = loadBookmarks();
	var key = Object.keys(b).filter(function (k) { return k.toLowerCase() === String(name).toLowerCase(); })[0];
	if (!key) { throw new Error('No bookmark "' + name + '" (have: ' + (Object.keys(b).join(', ') || 'none') + ')'); }
	var bm = b[key];
	this.setCenterAndZoom(point(bm.lat, bm.lon), bm.zoom);
	if (bm.bearing && this.invoker.has('setBearing')) { this.rotateTo(bm.bearing); }
	return bm;
};

MS.removeBookmark = function (name) {
	var b = loadBookmarks();
	var key = Object.keys(b).filter(function (k) { return k.toLowerCase() === String(name).toLowerCase(); })[0];
	if (key) { delete b[key]; saveBookmarks(b); }
	return !!key;
};

MS.listBookmarks = function () {
	var b = loadBookmarks();
	return Object.keys(b).map(function (k) { return mxn.util.merge({ name: k }, b[k]); });
};

// ------------------------------------------------------------------------------------------------- geocoding

/**
 * Promise<[{label, lat, lon, bbox}]>. Uses the provider's own geocoder (Google, ArcGIS ...); open-data providers use
 * Nominatim (OpenStreetMap; max 1 request/s) and OneMap uses OneMap search. Each vendor's terms require showing its
 * geocoding results on its own map, so mxn does not mix them.
 */
MS.geocode = function (text) {
	// 1) the geocoder module's service for this provider (geocoder/mxn.<impl>.geocoder.js)
	var svc = hook(this, 'geocodeService', [], null);
	if (svc && mxn.services && mxn.services.geocode && mxn.services.geocode[svc]) {
		return mxn.services.geocode[svc](text, 5).then(function (list) {
			return list.map(function (x) { return { label: x.label, lat: x.point.lat, lon: x.point.lon, bbox: x.bbox || null }; });
		});
	}
	// 2) a native geocoder in the commands module, 3) OneMap / Nominatim below
	var p = hook(this, 'geocodeNative', [text], null);
	if (p) { return Promise.resolve(p); }
	if (this.api === 'onemap' && mxn.keys.get('onemap')) {
		return fetch('https://www.onemap.gov.sg/api/common/elastic/search?returnGeom=Y&getAddrDetails=Y&pageNum=1&searchVal=' + encodeURIComponent(text), { headers: { Authorization: mxn.keys.get('onemap') } })
			.then(function (r) { return r.json(); })
			.then(function (j) { return (j.results || []).map(function (x) { return { label: x.ADDRESS || x.SEARCHVAL, lat: Number(x.LATITUDE), lon: Number(x.LONGITUDE) }; }); });
	}
	if (mxn.policy && !mxn.policy.allows(this.api, 'overpass')) {
		return Promise.reject(mxn.ProviderError(this.api + ' has no geocoder in mxn yet. ' + mxn.policy.text.geocoder, 'policy'));
	}
	return fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(text), { headers: { 'Accept-Language': navigator.language || 'en' } })
		.then(function (r) { return r.json(); })
		.then(function (list) {
			return list.map(function (x) {
				return { label: x.display_name, lat: Number(x.lat), lon: Number(x.lon), bbox: x.boundingbox ? x.boundingbox.map(Number) : null };
			});
		});
};

/** geocode and zoom to the first result */
MS.zoomToPlace = function (text, zoom) {
	var me = this;
	return this.geocode(text).then(function (res) {
		if (!res.length) { throw new Error('Place not found: ' + text); }
		var r = res[0];
		if (r.bbox && !zoom) {
			me.setBounds(new mxn.BoundingBox(r.bbox[0], r.bbox[2], r.bbox[1], r.bbox[3]));
		}
		else {
			me.setCenterAndZoom(point(r.lat, r.lon), zoom || 15);
		}
		return r;
	});
};

/** address of a coordinate (reverse geocoding) with the provider's geocoding service */
MS.reverseGeocode = function (lat, lon) {
	var svc = hook(this, 'geocodeService', [], null);
	if (!svc || !mxn.services || !mxn.services.geocode[svc]) { return Promise.reject(unsupported(this, 'Reverse geocoding')); }
	return mxn.services.geocode[svc](point(lat, lon), 1).then(function (list) {
		if (!list.length) { throw new Error('No address found'); }
		var x = list[0];
		return { label: x.label, street: x.street, locality: x.locality, region: x.region, country: x.country, postcode: x.postcode, lat: x.point.lat, lon: x.point.lon };
	});
};

// ------------------------------------------------------------------------------------------------- routing

/**
 * Route between places (text, [lat, lon] or mxn.LatLonPoint), drawn on the map with start/end markers.
 * Uses the provider's routing service (route/mxn.<impl>.directions.js): Google, ArcGIS (key), Azure, HERE, Mapbox,
 * TomTom, Apple -- or OSRM (OpenStreetMap) on open maps. opts.mode: driving | walking | cycling.
 * Returns Promise<{distanceKm, durationMin, steps[], service}>.
 */
MS.route = function (from, to, opts) {
	var ms = this;
	opts = opts || {};
	var svc = hook(this, 'routeService', [], null);
	if (!svc || !mxn.services || !mxn.services.route || !mxn.services.route[svc]) { return Promise.reject(unsupported(this, 'Routing')); }
	var toPoint = function (x) {
		if (x instanceof mxn.LatLonPoint) { return Promise.resolve(x); }
		if (Array.isArray(x)) { return Promise.resolve(point(x[0], x[1])); }
		var m = String(x).match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
		if (m) { return Promise.resolve(point(m[1], m[2])); }
		return ms.geocode(String(x)).then(function (r) { if (!r.length) { throw new Error('Place not found: ' + x); } return point(r[0].lat, r[0].lon); });
	};
	return Promise.all([toPoint(from), toPoint(to)]).then(function (pts) {
		return mxn.services.route[svc](pts, opts).then(function (r) {
			ms.clearRoute();
			r.polyline.setColor(opts.color || '#2563eb');
			ms.addPolyline(r.polyline);
			var a = new mxn.Marker(pts[0]), b = new mxn.Marker(pts[1]);
			a.setLabel('Start'); b.setLabel('End');
			ms.addMarker(a); ms.addMarker(b);
			ms._route = { polyline: r.polyline, markers: [a, b] };
			var lats = r.points.map(function (c) { return c[1]; }), lons = r.points.map(function (c) { return c[0]; });
			ms.setBounds(new mxn.BoundingBox(Math.min.apply(null, lats), Math.min.apply(null, lons), Math.max.apply(null, lats), Math.max.apply(null, lons)));
			return { service: svc, distanceKm: Math.round(r.distance / 100) / 10, durationMin: Math.round(r.duration / 60),
				steps: r.directions.slice(0, 40).map(function (d) { return d.instruction + (d.distance ? ' (' + Math.round(d.distance) + ' m)' : ''); }) };
		});
	});
};

MS.clearRoute = function () {
	var r = this._route;
	if (r) {
		this.removePolyline(r.polyline);
		r.markers.forEach(function (m) { this.removeMarker(m); }, this);
		this._route = null;
	}
	return true;
};

// ------------------------------------------------------------------------------------------------- drawing

/**
 * Pointer events for drawing. Provider hook onPointer(type, fn) gives click/dblclick/move/down/up with {lat, lon};
 * without it only clicks are available (through the core click event) and shapes finish with finishDrawing() or Enter.
 */
function listen(ms, type, fn) {
	var off = hook(ms, 'onPointer', [type, fn], null);
	if (off) { return off; }
	if (type === 'click') {
		var h = function (n, src, args) { fn({ lat: args.location.lat, lon: args.location.lon }); };
		ms.click.addHandler(h);
		return function () { ms.click.removeHandler(h); };
	}
	return function () { };
}

function graphicsLayer(ms) {
	var g = ms.getDataLayer && ms.getDataLayer('mxn-graphics');
	if (!g) {
		g = ms.addData({ id: 'mxn-graphics', name: 'Graphics', type: 'geojson', data: { type: 'FeatureCollection', features: [] }, popup: false, internal: true });
		g.label = { field: '__mxnText', size: 14, color: '#111827', halo: '#ffffff' };
	}
	return g;
}

function addGraphic(ms, geometry, style, text) {
	var g = graphicsLayer(ms);
	var props = { __mxnStyle: style || {} };
	if (text) { props.__mxnText = text; }
	g.features.features.push({ type: 'Feature', geometry: geometry, properties: props });
	g.setData(g.features);
	return g;
}

function arrowHead(coords, sizeMetres) {
	var a = coords[coords.length - 2], b = coords[coords.length - 1];
	var r = Math.PI / 180;
	var y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r);
	var x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r);
	var brg = (Math.atan2(y, x) / r + 360) % 360;
	var l = mxn.util.destination(b[1], b[0], brg + 150, sizeMetres), rr = mxn.util.destination(b[1], b[0], brg - 150, sizeMetres);
	return { type: 'Polygon', coordinates: [[b, [l.lon, l.lat], [rr.lon, rr.lat], b]] };
}

function fmtDistance(m) {
	return m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 1 : 2) + ' km' : Math.round(m) + ' m';
}

/**
 * Starts an interactive drawing tool. kind: point | line (2 clicks) | polyline | polygon | text | measure | freehand | circle.
 * style: { color, fillColor, fillOpacity, width, size, symbol, dash, arrow, text }.
 * Returns a Promise resolved with the GeoJSON geometry when the shape is finished (double-click / Enter / 2nd click).
 */
MS.startDrawing = function (kind, style) {
	var ms = this;
	this.cancelDrawing();
	style = mxn.util.merge({ color: '#2563eb', width: 3, size: 14, symbol: 'circle', fillOpacity: 0.25 }, style || {});
	if (style.dashed === true || style.dashed === 'true') { style.dash = '8 6'; }
	var pts = [], offs = [], preview = null, dragOff = false;
	var el = this.currentElement;
	el.style.cursor = 'crosshair';
	this.mutePopups(true);
	offs.push(function () { ms.mutePopups(false); });
	var promise = new Promise(function (resolve, reject) {
		var done = function (geom, text) {
			cleanup();
			resolve(geom);
		};
		var cleanup = function () {
			offs.forEach(function (o) { o(); });
			if (dragOff) { dragOff = false; ms.enableDragging(); }   // freehand cancelled while the button was down
			offs = [];
			el.style.cursor = '';
			if (preview) { ms.removePolyline(preview); preview = null; }
			document.removeEventListener('keydown', onKey);
			ms.drawing = null;
		};
		var showPreview = function (extra) {
			if (preview) { ms.removePolyline(preview); preview = null; }
			var c = pts.concat(extra ? [extra] : []);
			if (c.length < 2) { return; }
			preview = new mxn.Polyline(c.map(function (p) { return point(p[1], p[0]); }));
			preview.setColor(style.color); preview.setWidth(style.width); preview.setOpacity(0.6);
			if (kind === 'polygon') { preview.setClosed(true); preview.setFillColor(style.fillColor || style.color); preview.setFillOpacity(style.fillOpacity); }
			ms.addPolyline(preview, true);
		};
		var finish = function () {
			if (kind === 'polygon' && pts.length >= 3) {
				var ring = pts.concat([pts[0]]);
				addGraphic(ms, { type: 'Polygon', coordinates: [ring] }, mxn.util.merge({ fillColor: style.fillColor || style.color }, style));
				var geom = { type: 'Polygon', coordinates: [ring] };
				geom.areaM2 = mxn.geo.area(ring);
				done(geom);
			}
			else if ((kind === 'polyline' || kind === 'measure' || kind === 'line') && pts.length >= 2) {
				addGraphic(ms, { type: 'LineString', coordinates: pts.slice() }, style);
				var len = mxn.geo.length(pts);
				if (style.arrow) { addGraphic(ms, arrowHead(pts, Math.max(20, len * 0.04)), mxn.util.merge({ fillColor: style.color, fillOpacity: 1 }, style)); }
				if (kind === 'measure' || style.showLength) {
					addGraphic(ms, { type: 'Point', coordinates: pts[pts.length - 1] }, { size: 1, symbol: 'circle', color: style.color },
						(style.prefix ? style.prefix + ' ' : '') + fmtDistance(len));
				}
				done({ type: 'LineString', coordinates: pts.slice(), lengthM: len });
			}
		};
		var onKey = function (e) {
			if (e.key === 'Enter') { finish(); }
			if (e.key === 'Escape') { cleanup(); reject(new Error('Drawing cancelled')); }
		};
		document.addEventListener('keydown', onKey);
		// a handler that throws ends the drawing (and gives the map its gestures back) instead of leaving it half active
		var on = function (type, fn) {
			return listen(ms, type, function (e) {
				try { fn(e); }
				catch (err) { cleanup(); reject(err); if (window.console) { console.error('mxn drawing: ' + err.message); } }
			});
		};
		ms.drawing = { kind: kind, finish: finish, cancel: function () { cleanup(); reject(new Error('Drawing cancelled')); },
			/** programmatic vertex (tests, AI agents placing exact coordinates): same as a click at lat/lon */
			add: function (lat, lon) { clickHandlers.forEach(function (h) { h({ lat: Number(lat), lon: Number(lon) }); }); } };
		var clickHandlers = [];
		var listenClick = function (fn) { clickHandlers.push(fn); return on('click', fn); };

		if (kind === 'point' || kind === 'text') {
			offs.push(listenClick(function (e) {
				var c = [e.lon, e.lat];
				if (kind === 'text') {
					addGraphic(ms, { type: 'Point', coordinates: c }, { size: 1, symbol: 'circle', color: style.color }, style.text || 'Text');
					var g = graphicsLayer(ms);
					g.label = { field: '__mxnText', size: style.size || 14, color: style.color, halo: '#ffffff' };
					g.redraw();
				}
				else {
					addGraphic(ms, { type: 'Point', coordinates: c }, { symbol: style.symbol, color: style.color, fillColor: style.color, size: style.size });
				}
				done({ type: 'Point', coordinates: c });
			}));
			return;
		}
		if (kind === 'circle') {
			offs.push(listenClick(function (e) {
				pts.push([e.lon, e.lat]);
				if (pts.length === 2) {
					var r = mxn.geo.distance(pts[0][1], pts[0][0], pts[1][1], pts[1][0]);
					var ring = mxn.geo.circle(pts[0][1], pts[0][0], r);
					addGraphic(ms, { type: 'Polygon', coordinates: [ring] }, mxn.util.merge({ fillColor: style.fillColor || style.color }, style));
					done({ type: 'Polygon', coordinates: [ring], radiusM: r });
				}
			}));
			return;
		}
		if (kind === 'freehand') {
			var drawingNow = false;
			offs.push(on('down', function (e) { drawingNow = true; dragOff = true; ms.disableDragging(); pts = [[e.lon, e.lat]]; }));
			offs.push(on('move', function (e) { if (drawingNow) { pts.push([e.lon, e.lat]); if (pts.length % 3 === 0) { showPreview(); } } }));
			offs.push(on('up', function () {
				if (!drawingNow) { return; }
				drawingNow = false;
				dragOff = false;
				ms.enableDragging();
				if (pts.length > 1) { kind = 'polyline'; finish(); }
			}));
			if (!ms.invoker.has('onPointer')) { cleanup(); reject(unsupported(ms, 'Freehand drawing')); }
			return;
		}
		// line (2 clicks), polyline, measure, polygon
		offs.push(listenClick(function (e) {
			pts.push([e.lon, e.lat]);
			showPreview();
			if (kind === 'line' && pts.length === 2) { finish(); }
		}));
		offs.push(on('dblclick', function (e) {
			// some maps (ArcGIS) give no click for the double click itself: its place is the last vertex
			if (e && typeof e.lat === 'number' && pts.length) {
				var last = pts[pts.length - 1];
				if (last[0] !== e.lon || last[1] !== e.lat) { pts.push([e.lon, e.lat]); }
			}
			// the double click also produced two clicks: drop the duplicate vertex
			if (pts.length > 2 && pts[pts.length - 1][0] === pts[pts.length - 2][0] && pts[pts.length - 1][1] === pts[pts.length - 2][1]) { pts.pop(); }
			finish();
		}));
		offs.push(on('move', function (e) { if (pts.length) { showPreview([e.lon, e.lat]); } }));
	});
	promise['catch'](function () { });
	return promise;
};

/** draws a GeoJSON geometry as a graphic (no clicks): map.drawGeometry({type:'LineString', coordinates:[[lon,lat],...]}, {color:'red'}) */
MS.drawGeometry = function (geometry, style, text) {
	if (typeof geometry === 'string') { geometry = JSON.parse(geometry); }
	addGraphic(this, geometry, mxn.util.merge({ color: '#2563eb', width: 3, fillOpacity: 0.25 }, style || {}), text);
	return true;
};

MS.finishDrawing = function () { if (this.drawing) { this.drawing.finish(); } };
MS.cancelDrawing = function () { if (this.drawing) { this.drawing.cancel(); } };

/** removes the drawn graphics and the result layers of the analysis tools (buffers ...); returns what went */
MS.clearGraphics = function () {
	var g = this.getDataLayer && this.getDataLayer('mxn-graphics'), n = g ? g.features.features.length : 0;
	if (g) { g.setData({ type: 'FeatureCollection', features: [] }); }
	var results = (this.dataLayers || []).filter(function (l) { return l.graphic; });
	results.forEach(function (l) { l.remove(); });
	return { graphics: n, layers: results.map(function (l) { return l.name; }) };
};

// ------------------------------------------------------------------------------------------------- command catalogue

function layerOf(ms, name) {
	var l = ms.getDataLayer(name);
	if (!l) {
		throw new Error('No layer "' + name + '" (layers: ' + ms.listDataLayers().map(function (x) { return x.name; }).join(', ') + ')');
	}
	return l;
}

function P(name, type, description, extra) {
	return mxn.util.merge({ name: name, type: type, description: description }, extra || {});
}

var COLOR = 'CSS colour: name (red), #rrggbb or rgb()';
var LAYER = P('layer', 'string', 'Layer name or id (see listLayers)');

/**
 * The command catalogue. Each entry: name, group, description, params (JSON-schema-ish), run(map, args...).
 * Names are mxn's own, designed for this library.
 */
var catalog = [
	// view
	{ name: 'zoomToCoordinate', group: 'View', description: 'Zoom to a coordinate.', params: [P('lat', 'number', 'Latitude (or y in metres for srid 3857)'), P('lon', 'number', 'Longitude (or x)'), P('zoom', 'number', 'Zoom level, default 15', { optional: true }), P('srid', 'number', 'Coordinate system: 4326 (default) or 3857', { optional: true })],
		run: function (m, lat, lon, zoom, srid) { return m.zoomToCoordinate(lat, lon, zoom, srid); } },
	{ name: 'zoomToPlace', group: 'View', description: 'Find a place by name or address and zoom to it (provider geocoder).', params: [P('place', 'string', 'Place name or address')],
		run: function (m, place) { return m.zoomToPlace(place); } },
	{ name: 'reverseGeocode', group: 'View', description: 'Find the address at a coordinate (provider geocoding service).', params: [P('lat', 'number', 'Latitude'), P('lon', 'number', 'Longitude')], needs: 'geocodeService',
		run: function (m, lat, lon) { return m.reverseGeocode(lat, lon); } },
	{ name: 'route', group: 'Routing', description: 'Find and draw a route between two places (names, addresses or "lat,lon") with the routing service of the provider.', params: [P('from', 'string', 'Start: place name, address or "lat,lon"'), P('to', 'string', 'Destination'), P('mode', 'string', 'Travel mode', { optional: true, 'enum': ['driving', 'walking', 'cycling'] })], needs: 'routeService',
		run: function (m, f, t, mode) { return m.route(f, t, { mode: mode || 'driving' }); } },
	{ name: 'clearRoute', group: 'Routing', description: 'Remove the drawn route.', params: [], run: function (m) { return m.clearRoute(); } },
	{ name: 'panBy', group: 'View', description: 'Pan the map a distance in a direction.', params: [P('distance', 'number', 'Distance'), P('direction', 'string', 'Compass direction', { 'enum': ['north', 'south', 'east', 'west', 'northeast', 'northwest', 'southeast', 'southwest'] }), P('unit', 'string', 'Unit, default meters', { optional: true, 'enum': ['m', 'km', 'mi', 'ft', 'nm'] })],
		run: function (m, d, dir, unit) { return m.panBy(d, dir, unit); } },
	{ name: 'zoomTo', group: 'View', description: 'Set the zoom level (0 = world, ~19 = building).', params: [P('level', 'number', 'Zoom level')], run: function (m, z) { return m.zoomTo(z); } },
	{ name: 'zoomIn', group: 'View', description: 'Zoom in by one or more levels (closer view).', params: [P('steps', 'number', 'Levels, default 1', { optional: true })], run: function (m, s) { return m.zoomIn(s); } },
	{ name: 'zoomOut', group: 'View', description: 'Zoom out by one or more levels (wider view).', params: [P('steps', 'number', 'Levels, default 1', { optional: true })], run: function (m, s) { return m.zoomOut(s); } },
	{ name: 'zoomToFeatureSize', group: 'View', description: 'Zoom to frame an object of a kind.', params: [P('kind', 'string', 'Object kind', { 'enum': Object.keys(FEATURE_ZOOM) })], run: function (m, k) { return m.zoomToFeatureSize(k); } },
	{ name: 'rotateTo', group: 'View', description: 'Rotate so a compass bearing points up (0 = north up).', params: [P('degrees', 'number', 'Bearing in degrees')], needs: 'setBearing', run: function (m, d) { return m.rotateTo(d); } },
	{ name: 'rotateBy', group: 'View', description: 'Rotate the map by degrees (clockwise positive).', params: [P('degrees', 'number', 'Degrees')], needs: 'setBearing', run: function (m, d) { return m.rotateBy(d); } },
	{ name: 'rotate', group: 'View', description: 'Rotate left/right 90° or face a compass direction.', params: [P('direction', 'string', 'left, right, reset, north, east, south, west')], needs: 'setBearing', run: function (m, d) { return m.rotate(d); } },
	{ name: 'setPitch', group: 'View', description: 'Tilt the map (0 = top-down).', params: [P('degrees', 'number', '0-85')], needs: 'setPitch', run: function (m, d) { return m.setPitch(d); } },
	{ name: 'toggle3D', group: 'View', description: 'Switch between 2D and 3D view.', params: [P('on', 'boolean', 'true for 3D; omit to toggle', { optional: true })], needs: ['set3D', 'setPitch'], run: function (m, on) { return m.toggle3D(on); } },
	{ name: 'getViewInfo', group: 'View', description: 'Center, zoom, scale, bearing, extent and corner coordinates of the map.', params: [], run: function (m) { return m.getViewInfo(); } },
	// basemaps & controls
	{ name: 'setBasemap', group: 'Basemap', description: 'Change the basemap.', params: [P('name', 'string', 'Basemap name (see listBasemaps): streets, satellite, hybrid, topo, terrain, light, dark, osm, offline ...')], run: function (m, n) { return m.setBasemap(n); } },
	{ name: 'listBasemaps', group: 'Basemap', description: 'List the basemaps of this provider.', params: [], run: function (m) { return m.listBasemaps(); } },
	{ name: 'showControl', group: 'Controls', description: 'Show or hide a map control.', params: [P('control', 'string', 'Control', { 'enum': CONTROLS }), P('visible', 'boolean', 'true to show, false to hide')], run: function (m, c, v) { return m.showControl(c, v); } },
	{ name: 'listControls', group: 'Controls', description: 'List the controls this provider offers.', params: [], run: function (m) { return m.listControls(); } },
	// export
	{ name: 'exportImage', group: 'Export', description: 'Download the map as a PNG image.', params: [], run: function (m) { return m.downloadImage().then(function () { return 'image downloaded'; }); } },
	{ name: 'exportPdf', group: 'Export', description: 'Open a printable page of the map (save as PDF).', params: [P('title', 'string', 'Title', { optional: true })], run: function (m, t) { return m.exportPdf(t).then(function () { return 'print dialog opened'; }); } },
	// data layers
	{ name: 'addLayer', group: 'Layers', description: 'Add a data layer from a URL.', params: [P('type', 'string', 'Source type', { 'enum': ['geojson', 'featureservice', 'wfs', 'overpass', 'csv', 'wms', 'xyz', 'kml', 'mapservice'] }), P('url', 'string', 'URL (for overpass: OSM tags such as building or amenity=cafe)'), P('name', 'string', 'Layer name', { optional: true })],
		run: function (m, type, url, name) {
			var o = { type: type, name: name || undefined, zoomTo: type !== 'overpass' };
			if (type === 'overpass') { o.tags = url; } else { o.url = url; }
			var l = m.addData(o);
			return l.ready.then(function () { return { layer: l.name, features: l.native ? 'server-side' : l.features.features.length }; });
		} },
	{ name: 'listLayers', group: 'Layers', description: 'List the data layers on the map.', params: [], run: function (m) { return m.listDataLayers(); } },
	{ name: 'listLayerFields', group: 'Layers', description: 'List the attribute fields of a layer.', params: [LAYER], run: function (m, n) { return layerOf(m, n).fields(); } },
	{ name: 'showLayer', group: 'Layers', description: 'Show or hide a layer.', params: [LAYER, P('visible', 'boolean', 'true to show, false to hide')], run: function (m, n, v) { var l = layerOf(m, n); if (v === false || v === 'false') { l.hide(); } else { l.show(); } return l.visible; } },
	{ name: 'setLayerOpacity', group: 'Layers', description: 'Set layer opacity in percent.', params: [LAYER, P('percent', 'number', '0-100')], run: function (m, n, p) { layerOf(m, n).setOpacity(Number(p) / 100); return Number(p); } },
	{ name: 'setLayerScaleRange', group: 'Layers', description: 'Show a layer only between two map scales (e.g. 1:5000 = 5000). Use 0 for no limit.', params: [LAYER, P('minScale', 'number', 'Hide when zoomed out beyond this scale (0 = none)'), P('maxScale', 'number', 'Hide when zoomed in beyond this scale (0 = none)')],
		run: function (m, n, minScale, maxScale) {
			var l = layerOf(m, n);
			l.setZoomRange(Number(minScale) ? mxn.scaleToZoom(Number(minScale)) : undefined, Number(maxScale) ? mxn.scaleToZoom(Number(maxScale)) : undefined);
			return { minZoom: l.minZoom, maxZoom: l.maxZoom };
		} },
	{ name: 'setLayerSymbol', group: 'Layers', description: 'Change the symbol of a layer.', params: [LAYER, P('symbol', 'string', 'Point symbol', { 'enum': ['circle', 'square', 'triangle', 'star', 'diamond', 'cross', 'x', 'pin'] }), P('color', 'string', COLOR), P('size', 'number', 'Size in pixels', { optional: true })],
		run: function (m, n, s, c, z) { layerOf(m, n).setSymbol(s, c, z); return true; } },
	{ name: 'labelLayer', group: 'Layers', description: 'Label features with a field.', params: [LAYER, P('field', 'string', 'Field name'), P('size', 'number', 'Text size px', { optional: true }), P('color', 'string', COLOR, { optional: true })],
		run: function (m, n, f, s, c) { layerOf(m, n).setLabel(f, { size: s || 12, color: c || '#1f2937' }); return true; } },
	{ name: 'zoomToLayer', group: 'Layers', description: 'Zoom to the extent of a layer.', params: [LAYER], run: function (m, n) { layerOf(m, n).zoomTo(); return true; } },
	{ name: 'removeLayer', group: 'Layers', description: 'Remove a layer.', params: [LAYER], run: function (m, n) { return m.removeDataLayer(n); } },
	// query & analysis
	{ name: 'selectFeatures', group: 'Query', description: 'Select features with an SQL where clause.', params: [LAYER, P('where', 'string', "SQL where clause, e.g. POP > 1000 AND UPPER(NAME) LIKE '%PARK%'")],
		run: function (m, n, w) { return layerOf(m, n).select(w).then(function (f) { return { selected: f.length }; }); } },
	{ name: 'selectByAttribute', group: 'Query', description: 'Select features whose field equals a value.', params: [LAYER, P('field', 'string', 'Field'), P('value', 'string', 'Value')],
		run: function (m, n, f, v) { var q = typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(String(v)) ? f + ' = ' + v : f + " = '" + String(v).replace(/'/g, "''") + "'"; return layerOf(m, n).select(q).then(function (x) { return { selected: x.length }; }); } },
	{ name: 'filterFeatures', group: 'Query', description: 'Show only features matching an SQL where clause.', params: [LAYER, P('where', 'string', 'SQL where clause')], run: function (m, n, w) { var l = layerOf(m, n); l.filter(w); return { visible: l.native ? 'server-side' : l.count() }; } },
	{ name: 'clearFilter', group: 'Query', description: 'Remove the filter of a layer.', params: [LAYER], run: function (m, n) { layerOf(m, n).clearFilter(); return true; } },
	{ name: 'invertSelection', group: 'Query', description: 'Invert the selection of a layer.', params: [LAYER], run: function (m, n) { return { selected: layerOf(m, n).invertSelection().length }; } },
	{ name: 'clearSelection', group: 'Query', description: 'Clear the selection of a layer, or of all layers when no layer is given.', params: [P('layer', 'string', 'Layer name', { optional: true })],
		run: function (m, n) { if (n) { layerOf(m, n).clearSelection(); } else { m.clearAllSelections(); } return true; } },
	{ name: 'selectByClick', group: 'Query', description: 'Select features by clicking them; Ctrl adds, Shift removes (omit layer to stop).', params: [P('layer', 'string', 'Layer name', { optional: true })],
		run: function (m, n) { if (!n) { return m.stopSelection(); } m.startSelection(n, 'click'); return 'click features -- Ctrl / Cmd adds, Shift removes'; } },
	{ name: 'selectByRectangle', group: 'Query', description: 'Select features by dragging a box; Ctrl adds (green), Shift removes (red).', params: [LAYER],
		run: function (m, n) { m.startSelection(n, 'rectangle'); return 'drag a box -- Ctrl / Cmd adds, Shift removes; Stop Selecting ends the tool'; } },
	{ name: 'selectByPolygon', group: 'Query', description: 'Select features inside a polygon you click; double-click or Enter to finish.', params: [LAYER],
		run: function (m, n) { m.startSelection(n, 'polygon'); return 'click the corners, double-click to finish -- Ctrl adds, Shift removes'; } },
	{ name: 'selectByLasso', group: 'Query', description: 'Select features inside a free shape you drag.', params: [LAYER],
		run: function (m, n) { m.startSelection(n, 'lasso'); return 'drag around the features -- Ctrl adds, Shift removes'; } },
	{ name: 'stopSelecting', group: 'Query', description: 'Stop the selection tool (the map pans again).', params: [], run: function (m) { return m.stopSelection(); } },
	{ name: 'heatmap', group: 'Analysis', description: 'Show a point layer as a heat map.', params: [LAYER, P('fromColor', 'string', COLOR, { optional: true }), P('toColor', 'string', COLOR, { optional: true }), P('radius', 'number', 'Radius px', { optional: true })],
		run: function (m, n, from, to, r) { layerOf(m, n).heatmap({ from: from || '#22c55e', to: to || '#dc2626', radius: r || 20 }); return true; } },
	{ name: 'classifyLayer', group: 'Analysis', description: 'Colour a layer by the values of a field.', params: [LAYER, P('field', 'string', 'Field')], run: function (m, n, f) { return layerOf(m, n).classify(f); } },
	{ name: 'bufferSelection', group: 'Analysis', description: 'Buffer the selected features (all when none selected).', params: [LAYER, P('distance', 'number', 'Distance'), P('unit', 'string', 'Unit', { optional: true, 'enum': ['m', 'km', 'mi', 'ft'] }), P('color', 'string', COLOR, { optional: true })],
		run: function (m, n, d, u, c) { var b = layerOf(m, n).buffer(d, u || 'm', c ? { color: c } : null); return b.ready.then(function () { return { layer: b.name, buffers: b.count() }; }); } },
	{ name: 'spatialQuery', group: 'Analysis', description: 'Select features of one layer within a distance of features of another layer.', params: [P('layer', 'string', 'Layer to select from'), P('nearLayer', 'string', 'Reference layer'), P('distance', 'number', 'Distance in meters'), P('nearWhere', 'string', 'SQL where for the reference layer', { optional: true })],
		run: function (m, n, other, d, w) { return layerOf(m, n).nearby(other, d, 'm', w).then(function (f) { return { selected: f.length }; }); } },
	{ name: 'animateLayer', group: 'Analysis', description: 'Animate a layer: flowing lines, wind and ocean currents, waves, traffic, ripples, thunderstorms, rain, snow, fire, hurricanes, flow arcs, 3D columns.',
		params: [LAYER, P('type', 'string', 'Animation', { 'enum': ['flow', 'traffic', 'wind', 'currents', 'waves', 'ripple', 'lightning', 'rain', 'snow', 'fire', 'pulse', 'hurricane', 'arcs', 'columns', 'march', 'reveal'] }),
			P('speedField', 'string', 'Field for the speed (wind speed, traffic speed, strike rate ...)', { optional: true }),
			P('sizeField', 'string', 'Field for the size / intensity (wave height, magnitude, rain rate ...)', { optional: true }),
			P('colorField', 'string', 'Field for the colour (categories or numbers)', { optional: true }),
			P('palette', 'string', 'Colours', { optional: true, 'enum': ['wind', 'ocean', 'currents', 'waves', 'traffic', 'heat', 'fire', 'storm', 'rain', 'ice', 'cool', 'rainbow', 'mono'] }),
			P('speed', 'number', 'Speed multiplier (1 = normal)', { optional: true }),
			P('background', 'boolean', 'Coloured background under wind, currents and waves (off: only the motion on the map)', { optional: true })],
		run: function (m, n, type, sf, zf, cf, pal, sp, bg) {
			var l = layerOf(m, n);
			if (!type || type === 'reveal') { l.animate(sf || zf || cf); return { layer: l.name, animation: 'reveal' }; }
			l.animate(type, { speedField: sf, sizeField: zf, colorField: cf, palette: pal, speed: sp, background: bg === false ? false : undefined });
			return { layer: l.name, animation: type, background: bg !== false };
		} },
	{ name: 'stopAnimation', group: 'Analysis', description: 'Stop the animation of a layer, or of every layer when no layer is given.', params: [P('layer', 'string', 'Layer name', { optional: true })],
		run: function (m, n) { if (n) { layerOf(m, n).stopAnimation(); } else { m.stopAnimations(); (m.dataLayers || []).forEach(function (l) { if (l.animation) { l.stopAnimation(); } }); } return true; } },
	// drawing
	{ name: 'drawPoint', group: 'Draw', description: 'Click the map to place a point symbol.', params: [P('symbol', 'string', 'Symbol', { 'enum': ['circle', 'square', 'triangle', 'star', 'diamond', 'cross', 'pin'] }), P('color', 'string', COLOR, { optional: true }), P('size', 'number', 'Size px', { optional: true })],
		run: function (m, s, c, z) { m.startDrawing('point', { symbol: s, color: c || '#2563eb', size: z || 16 }); return 'click the map'; } },
	{ name: 'drawLine', group: 'Draw', description: 'Draw a straight line with two clicks.', params: [P('color', 'string', COLOR, { optional: true }), P('width', 'number', 'Width px', { optional: true }), P('dashed', 'boolean', 'Dashed', { optional: true }), P('arrow', 'boolean', 'Arrow head', { optional: true })],
		run: function (m, c, w, d, a) { m.startDrawing('line', { color: c, width: w || 3, dashed: d, arrow: a }); return 'click two points'; } },
	{ name: 'drawPolyline', group: 'Draw', description: 'Draw a polyline; double-click (or Enter) to finish.', params: [P('color', 'string', COLOR, { optional: true }), P('width', 'number', 'Width px', { optional: true }), P('dashed', 'boolean', 'Dashed', { optional: true }), P('arrow', 'boolean', 'Arrow head', { optional: true })],
		run: function (m, c, w, d, a) { m.startDrawing('polyline', { color: c, width: w || 3, dashed: d, arrow: a }); return 'click points, double-click to finish'; } },
	{ name: 'drawPolygon', group: 'Draw', description: 'Draw a polygon; double-click (or Enter) to finish.', params: [P('fillColor', 'string', COLOR, { optional: true }), P('fillOpacity', 'number', '0-100 percent', { optional: true }), P('outlineColor', 'string', COLOR, { optional: true }), P('outlineWidth', 'number', 'px', { optional: true })],
		run: function (m, f, fo, c, w) { m.startDrawing('polygon', { fillColor: f, fillOpacity: fo !== undefined ? Number(fo) / 100 : 0.3, color: c || f, width: w || 2 }); return 'click points, double-click to finish'; } },
	{ name: 'drawCircle', group: 'Draw', description: 'Draw a circle: click the center, then a point on the edge.', params: [P('color', 'string', COLOR, { optional: true })], run: function (m, c) { m.startDrawing('circle', { color: c }); return 'click center then edge'; } },
	{ name: 'drawText', group: 'Draw', description: 'Click the map to place a text.', params: [P('text', 'string', 'Text'), P('color', 'string', COLOR, { optional: true }), P('size', 'number', 'Text size px', { optional: true })],
		run: function (m, t, c, z) { m.startDrawing('text', { text: t, color: c || '#111827', size: z || 14 }); return 'click the map'; } },
	{ name: 'measureDistance', group: 'Draw', description: 'Measure a distance: click points, double-click to finish; the length is written on the map.', params: [P('color', 'string', COLOR, { optional: true }), P('prefix', 'string', 'Text before the distance', { optional: true })],
		run: function (m, c, p) { m.startDrawing('measure', { color: c || '#dc2626', prefix: p }); return 'click points, double-click to finish'; } },
	{ name: 'drawFreehand', group: 'Draw', description: 'Draw freehand by dragging.', params: [P('color', 'string', COLOR, { optional: true }), P('width', 'number', 'px', { optional: true })], needs: 'onPointer',
		run: function (m, c, w) { m.startDrawing('freehand', { color: c, width: w || 3 }); return 'drag on the map'; } },
	{ name: 'drawGeometry', group: 'Draw', description: 'Draw a GeoJSON geometry (Point, LineString, Polygon) at exact coordinates.', params: [P('geometry', 'object', 'GeoJSON geometry, coordinates as [lon, lat]'), P('color', 'string', COLOR, { optional: true }), P('text', 'string', 'Label for points', { optional: true })],
		run: function (m, g, c, t) { return m.drawGeometry(g, { color: c || '#2563eb', fillColor: c || '#2563eb' }, t); } },
	{ name: 'cancelDrawing', group: 'Draw', description: 'Cancel the current drawing.', params: [], run: function (m) { m.cancelDrawing(); return true; } },
	{ name: 'clearGraphics', group: 'Draw', description: 'Remove all drawn graphics and the result layers of the analysis tools (buffers).', params: [], run: function (m) { return m.clearGraphics(); } },
	// bookmarks
	{ name: 'addBookmark', group: 'Bookmarks', description: 'Bookmark the current view.', params: [P('name', 'string', 'Bookmark name')], run: function (m, n) { return m.addBookmark(n); } },
	{ name: 'goToBookmark', group: 'Bookmarks', description: 'Go to a bookmark.', params: [P('name', 'string', 'Bookmark name')], run: function (m, n) { return m.goToBookmark(n); } },
	{ name: 'removeBookmark', group: 'Bookmarks', description: 'Delete a bookmark.', params: [P('name', 'string', 'Bookmark name')], run: function (m, n) { return m.removeBookmark(n); } },
	{ name: 'listBookmarks', group: 'Bookmarks', description: 'List bookmarks.', params: [], run: function (m) { return m.listBookmarks(); } },
	{ name: 'listCommands', group: 'Help', description: 'List the commands this map supports.', params: [], run: function (m) { return mxn.commands.capabilities(m); } }
];

var byName = {};
catalog.forEach(function (c) { byName[c.name.toLowerCase()] = c; });

// ---- safe parser: name(arg, arg, ...) with JSON-ish literals; or JSON {name, arguments}

function parseArgs(src) {
	var out = [], i = 0, s = src;
	var skip = function () { while (i < s.length && /\s/.test(s[i])) { i++; } };
	var value = function () {
		skip();
		var c = s[i];
		if (c === '"' || c === "'") {
			var q = c, v = ''; i++;
			while (i < s.length && s[i] !== q) { if (s[i] === '\\') { i++; v += ({ n: '\n', t: '\t' })[s[i]] || s[i]; } else { v += s[i]; } i++; }
			if (s[i] !== q) { throw new Error('Unterminated string'); }
			i++; return v;
		}
		if (c === '[' || c === '{') {
			var depth = 0, start = i, inStr = null;
			for (; i < s.length; i++) {
				var ch = s[i];
				if (inStr) { if (ch === '\\') { i++; } else if (ch === inStr) { inStr = null; } continue; }
				if (ch === '"' || ch === "'") { inStr = ch; continue; }
				if (ch === '[' || ch === '{') { depth++; }
				if (ch === ']' || ch === '}') { depth--; if (depth === 0) { i++; break; } }
			}
			return JSON.parse(s.slice(start, i).replace(/'/g, '"'));
		}
		var m = s.slice(i).match(/^(-?\d+(\.\d+)?([eE][-+]?\d+)?|true|false|null|undefined)/);
		if (m) { i += m[0].length; return m[0] === 'undefined' ? undefined : JSON.parse(m[0]); }
		var bare = s.slice(i).match(/^[^,)]+/);
		if (bare) { i += bare[0].length; return bare[0].trim(); }
		throw new Error('Cannot read argument at "' + s.slice(i, i + 10) + '"');
	};
	skip();
	if (i >= s.length) { return out; }
	for (;;) {
		out.push(value());
		skip();
		if (i >= s.length) { break; }
		if (s[i] !== ',') { throw new Error('Expected , between arguments'); }
		i++;
	}
	return out;
}

mxn.commands = {
	catalog: catalog,

	get: function (name) { return byName[String(name).toLowerCase()] || null; },

	/** 'panBy(500, "north")' | '{"name":"panBy","arguments":{"distance":500,"direction":"north"}}' -> {name, args[]} */
	parse: function (input) {
		if (input && typeof input === 'object') { return mxn.commands.fromObject(input); }
		var t = String(input).trim().replace(/;\s*$/, '');
		if (t.charAt(0) === '{') { return mxn.commands.fromObject(JSON.parse(t)); }
		var m = t.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(([\s\S]*)\))?$/);
		if (!m) { throw new Error('Not a command: ' + t + ' (expected name(arguments))'); }
		return { name: m[1], args: m[2] !== undefined ? parseArgs(m[2]) : [] };
	},

	/** tool-call objects: {name, arguments|input|params: {..} | [..]} */
	fromObject: function (o) {
		var name = o.name || o.command || o.tool || (o['function'] && o['function'].name);
		var a = o.arguments || o.input || o.params || o.args || (o['function'] && o['function'].arguments) || [];
		if (typeof a === 'string') { a = JSON.parse(a); }
		var c = mxn.commands.get(name);
		if (!c) { throw new Error('Unknown command "' + name + '"'); }
		if (!Array.isArray(a)) {
			a = c.params.map(function (p) { return a[p.name]; });
		}
		return { name: c.name, args: a };
	},

	/** runs a command on a map; returns Promise<result> */
	run: function (map, name, args) {
		var c = mxn.commands.get(name);
		if (!c) { return Promise.reject(new Error('Unknown command "' + name + '". Try listCommands().')); }
		args = args || [];
		var missing = c.params.filter(function (p, i) { return !p.optional && (args[i] === undefined || args[i] === ''); });
		if (missing.length) { return Promise.reject(new Error(c.name + ' needs ' + missing.map(function (p) { return p.name; }).join(', '))); }
		try {
			return Promise.resolve(c.run.apply(null, [map].concat(args)));
		}
		catch (e) {
			return Promise.reject(e);
		}
	},

	/** parse + run: mxn.commands.execute(map, 'zoomToFeatureSize("city")') */
	execute: function (map, input) {
		var p;
		try { p = mxn.commands.parse(input); } catch (e) { return Promise.reject(e); }
		return mxn.commands.run(map, p.name, p.args);
	},

	/** 'native' (provider implements it), 'generic' (works through the core API) or 'unsupported' for each command */
	capabilities: function (map) {
		var out = {};
		catalog.forEach(function (c) {
			var needs = c.needs ? [].concat(c.needs) : [];
			if (!needs.length) { out[c.name] = 'generic'; return; }
			out[c.name] = needs.some(function (n) { return map.invoker.has(n); }) ? 'native' : 'unsupported';
		});
		return out;
	},

	/**
	 * LLM tool definitions for the commands (format 'anthropic' -> {name, description, input_schema};
	 * 'openai' -> {type:'function', function:{name, description, parameters}}). Pass a map to list only what it supports.
	 */
	toolDefinitions: function (format, map) {
		var caps = map ? mxn.commands.capabilities(map) : null;
		return catalog.filter(function (c) { return !caps || caps[c.name] !== 'unsupported'; }).map(function (c) {
			var props = {}, required = [];
			c.params.forEach(function (p) {
				props[p.name] = { type: p.type, description: p.description };
				if (p['enum']) { props[p.name]['enum'] = p['enum']; }
				if (!p.optional) { required.push(p.name); }
			});
			var schema = { type: 'object', properties: props, required: required };
			return format === 'openai' ?
				{ type: 'function', 'function': { name: c.name, description: c.description, parameters: schema } } :
				{ name: c.name, description: c.description, input_schema: schema };
		});
	}
};

})();
