/*
 * mxn 3D on Google Maps: photorealistic 3D maps (Maps JavaScript API "maps3d" library, Map3DElement).
 * toggle3D(true) opens a Map3DElement over the 2D map at the same place; the data layers are drawn on it as
 * Polygon3D / Polyline3D / Marker3D elements (extruded when the layer has a height), models as Model3DElement.
 * toggle3D(false) closes it and the 2D map takes the 3D camera's position. Photorealistic 3D includes the terrain
 * and the buildings, so setTerrain / setBuildings just open the 3D view.
 * Needs your Google key with the Maps JavaScript API (3D maps are billed as "Photorealistic 3D Maps").
 * Not exercised by the automated tests (needs a key).
 */
(function () {

var FOV = 35;   // Map3DElement's default field of view (degrees)

function lib() { return google.maps.importLibrary('maps3d'); }
function rgba(c, a) { return mxn.util.parseColor(c || '#3388ff', a).rgba; }

function zoomToRange(zoom, lat, px) {
	var mPerPx = 156543.03392 * Math.cos((lat || 0) * Math.PI / 180) / Math.pow(2, zoom);
	return mPerPx * (px || 600) / (2 * Math.tan(FOV * Math.PI / 360));
}
function rangeToZoom(range, lat, px) {
	var mPerPx = range * 2 * Math.tan(FOV * Math.PI / 360) / (px || 600);
	return Math.max(1, Math.min(21, Math.log(156543.03392 * Math.cos((lat || 0) * Math.PI / 180) / mPerPx) / Math.LN2));
}

/** a small popup for the 3D view (the 2D map's info window is hidden under it) */
function popup(ms, html) {
	var g = ms.google3D;
	if (!g) { return; }
	if (!g.pop) {
		g.pop = document.createElement('div');
		g.pop.style.cssText = 'position:absolute;left:12px;top:12px;z-index:6;max-width:320px;background:#fff;color:#111;border-radius:10px;padding:10px 30px 10px 12px;' +
			'font:13px system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)';
		g.host.appendChild(g.pop);
	}
	g.pop.innerHTML = '<button style="position:absolute;right:6px;top:4px;border:0;background:none;font-size:18px;cursor:pointer" aria-label="Close">×</button>' + html;
	g.pop.firstChild.onclick = function () { g.pop.style.display = 'none'; };
	g.pop.style.display = 'block';
}

/** draws one data layer on the 3D map (called on open and after every redraw of the layer) */
function draw3D(ms, layer) {
	var g = ms.google3D;
	if (!g || layer.native || layer.options.internal) { return; }
	var L = g.lib, el = g.el;
	(g.layers[layer.id] || []).forEach(function (x) { x.remove(); });
	var items = g.layers[layer.id] = [];
	if (!layer._google3DHook) {
		layer._google3DHook = true;
		layer.changed.addHandler(function () { if (ms.google3D) { draw3D(ms, layer); } });
	}
	if (!(layer.visible && layer.inZoomRange())) { return; }
	var absolute = layer.style.elevation === 'absolute';
	var add = function (x, f, at) {
		if (x.addEventListener) {
			x.addEventListener('gmp-click', function (e) {
				var p = e.position || { lat: at[1], lng: at[0] };
				var pt = new mxn.LatLonPoint(p.lat, p.lng);
				var html = layer.popupFor(f);
				if (html) { popup(ms, html); }
				layer._clicked(f, pt);
			});
		}
		el.append(x);
		items.push(x);
	};
	var Poly = L.Polygon3DInteractiveElement || L.Polygon3DElement, Line = L.Polyline3DInteractiveElement || L.Polyline3DElement;
	var Marker = L.Marker3DInteractiveElement || L.Marker3DElement;
	layer.visibleFeatures().forEach(function (f) {
		var s = layer.styleFor(f), op = layer.opacity, z = layer.heightFor(f), gm = f.geometry;
		var path = function (coords, alt) { return coords.map(function (c) { return { lat: c[1], lng: c[0], altitude: alt !== undefined ? alt : (absolute ? c[2] || 0 : 0) }; }); };
		var polygon = function (rings) {
			var top = z && z.height > 0 ? z.base + z.height : undefined;
			add(new Poly({ path: path(rings[0], top), innerPaths: rings.slice(1).map(function (r) { return path(r, top); }),
				altitudeMode: top !== undefined ? 'RELATIVE_TO_GROUND' : 'CLAMP_TO_GROUND', extruded: top !== undefined,
				fillColor: rgba(s.fillColor, (top !== undefined ? Math.max(0.8, s.fillOpacity) : s.fillOpacity) * op), strokeColor: rgba(s.color, s.opacity * op), strokeWidth: s.width }),
				f, mxn.geo.center({ type: 'Polygon', coordinates: rings }));
		};
		var line = function (coords) {
			add(new Line({ path: path(coords), altitudeMode: absolute ? 'ABSOLUTE' : 'CLAMP_TO_GROUND', strokeColor: rgba(s.color, s.opacity * op), strokeWidth: s.width }),
				f, coords[Math.floor(coords.length / 2)]);
		};
		var mdl = layer.modelFor(f);
		var point = function (c) {
			if (mdl && mdl.url && L.Model3DElement) {
				add(new (L.Model3DInteractiveElement || L.Model3DElement)({ src: mdl.url, position: { lat: c[1], lng: c[0], altitude: mdl.altitude || 0 },
					orientation: { heading: mdl.heading || 0, tilt: 0, roll: 0 }, scale: mdl.scale || 1,
					altitudeMode: mdl.altitude ? 'RELATIVE_TO_GROUND' : 'CLAMP_TO_GROUND' }), f, c);
				return;
			}
			if (z && z.height > 0) { polygon([mxn.geo.circle(c[1], c[0], z.radius || 30, 24)]); return; }
			var m = new Marker({ position: { lat: c[1], lng: c[0], altitude: absolute ? c[2] || 0 : 0 }, altitudeMode: absolute ? 'ABSOLUTE' : 'CLAMP_TO_GROUND',
				label: layer.labelFor(f) || undefined });
			if (google.maps.marker && google.maps.marker.PinElement) {
				m.append(new google.maps.marker.PinElement({ background: s.selected ? s.color : s.fillColor, borderColor: '#ffffff', glyphColor: '#ffffff', scale: (s.size || 12) / 14 }));
			}
			add(m, f, c);
		};
		switch (gm.type) {
			case 'Point': point(gm.coordinates); break;
			case 'MultiPoint': gm.coordinates.forEach(point); break;
			case 'LineString': line(gm.coordinates); break;
			case 'MultiLineString': gm.coordinates.forEach(line); break;
			case 'Polygon': polygon(gm.coordinates); break;
			case 'MultiPolygon': gm.coordinates.forEach(polygon); break;
		}
	});
}

function open3D(ms) {
	if (ms.google3D) { return Promise.resolve(ms.google3D); }
	if (ms._google3DOpening) { return ms._google3DOpening; }
	var host = ms.currentElement, c = ms.getCenter(), z = ms.getZoom();
	ms._google3DOpening = lib().then(function (L) {
		if (window.getComputedStyle && getComputedStyle(host).position === 'static') { host.style.position = 'relative'; }
		var el = new L.Map3DElement({ center: { lat: c.lat, lng: c.lon, altitude: 0 }, range: zoomToRange(z, c.lat, host.clientHeight), tilt: 60, heading: 0, mode: 'HYBRID' });
		el.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;z-index:5';
		host.appendChild(el);
		ms.google3D = { el: el, lib: L, host: host, layers: {}, models: [] };
		ms._google3DOpening = null;
		el.addEventListener('gmp-click', function (e) { if (e.position) { ms.click.fire({ location: new mxn.LatLonPoint(e.position.lat, e.position.lng) }); } });
		(ms.dataLayers || []).forEach(function (l) { draw3D(ms, l); });
		if (!ms._google3DAdded) {
			ms._google3DAdded = true;
			if (ms.dataLayerRemoved) {
				ms.dataLayerRemoved.addHandler(function (n, src, args) {
					var l = args && args.layer, g = ms.google3D;
					if (l && g && g.layers[l.id]) { g.layers[l.id].forEach(function (x) { x.remove(); }); delete g.layers[l.id]; }
				});
			}
		}
		return ms.google3D;
	}, function (e) { ms._google3DOpening = null; throw e; });
	return ms._google3DOpening;
}

mxn.register('googlev3', {
Mapstraction: {

	caps3D: function () {
		return { view: true, terrain: true, buildings: true, extrude: true, symbols3D: 'columns', tiles3d: 'google', scene: false, model: true, globe: false, photorealistic: true };
	},

	set3D: function (on) {
		var ms = this;
		if (on) {
			open3D(ms)['catch'](function (e) { if (window.console) { console.warn('mxn: Google 3D maps could not open: ' + e.message); } });
			return true;
		}
		var g = ms.google3D;
		if (g) {
			var c = g.el.center, h = ms.currentElement.clientHeight;
			ms.google3D = null;
			g.el.remove();
			if (g.pop) { g.pop.remove(); }
			if (c) { ms.setCenterAndZoom(new mxn.LatLonPoint(c.lat, c.lng), Math.round(rangeToZoom(g.el.range, c.lat, h))); }
		}
		return true;
	},

	setCamera3D: function (cam) {
		var ms = this;
		open3D(ms).then(function (g) {
			var el = g.el, c = el.center || { lat: 0, lng: 0 };
			var lat = typeof cam.lat === 'number' ? cam.lat : c.lat, lon = typeof cam.lon === 'number' ? cam.lon : c.lng;
			var end = { center: { lat: lat, lng: lon, altitude: 0 }, tilt: typeof cam.pitch === 'number' ? cam.pitch : el.tilt, heading: typeof cam.heading === 'number' ? cam.heading : el.heading,
				range: typeof cam.zoom === 'number' ? zoomToRange(cam.zoom, lat, ms.currentElement.clientHeight) : el.range };
			if (el.flyCameraTo && cam.duration !== 0) { el.flyCameraTo({ endCamera: end, durationMillis: typeof cam.duration === 'number' ? cam.duration : 1500 }); }
			else { el.center = end.center; el.range = end.range; el.tilt = end.tilt; el.heading = end.heading; }
		});
		ms.is3D = true;
		return true;
	},

	getCamera3D: function () {
		var g = this.google3D;
		if (!g || !g.el.center) { return {}; }
		var c = g.el.center;
		return { lat: c.lat, lon: c.lng, zoom: Math.round(rangeToZoom(g.el.range, c.lat, this.currentElement.clientHeight) * 100) / 100,
			heading: Math.round(g.el.heading || 0), pitch: Math.round(g.el.tilt || 0), range: Math.round(g.el.range) };
	},

	set3DTerrain: function (on) { if (on) { open3D(this); } return true; },
	set3DBuildings: function (on) {
		open3D(this).then(function (g) { g.el.mode = on ? 'HYBRID' : 'SATELLITE'; });
		return true;
	},

	/** glTF / GLB models (Model3DElement) -- opens the 3D view */
	dataNative3D: function (layer) {
		var ms = this, o = layer.options;
		// Google's photorealistic 3D Tiles are what the 3D map shows: open it
		if (layer.type === '3dtiles' && o.url === 'google') {
			ms.is3D = true;
			return open3D(ms).then(function (g) { layer.handle = { photorealistic: g }; return layer.handle; });
		}
		if (layer.type !== 'model') { return undefined; }
		ms.is3D = true;
		return open3D(ms).then(function (g) {
			var m = new g.lib.Model3DElement({ src: o.url, position: { lat: o.lat, lng: o.lon, altitude: o.altitude || 0 },
				orientation: { heading: o.heading || 0, tilt: o.pitch || 0, roll: o.roll || 0 }, scale: o.scale || 1,
				altitudeMode: o.altitude ? 'RELATIVE_TO_GROUND' : 'CLAMP_TO_GROUND' });
			g.el.append(m);
			layer.handle = { model: m };
			return layer.handle;
		});
	},
	dataModelMove3D: function (layer, o) {
		var m = layer.handle && layer.handle.model;
		if (!m) { return; }
		m.position = { lat: o.lat, lng: o.lon, altitude: o.altitude || 0 };
		m.orientation = { heading: o.heading || 0, tilt: o.pitch || 0, roll: o.roll || 0 };
	},
	dataVisible3D: function (layer, on) { var h = layer.handle; if (h && h.model) { h.model.style.display = on ? '' : 'none'; } },
	dataRemove3D: function (layer) { var h = layer.handle; if (h && h.model) { h.model.remove(); } if (h && h.photorealistic) { this.toggle3D(false); } },
	dataZoomTo3D: function (layer) {
		var o = layer.options;
		this.setCamera3D({ lat: o.lat, lon: o.lon, zoom: 18, pitch: 65 });
	}
}
});

mxn.google3D = { draw: draw3D, open: open3D, zoomToRange: zoomToRange, rangeToZoom: rangeToZoom };

})();
