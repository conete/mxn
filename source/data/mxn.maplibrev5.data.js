/*
 * mxn data layers on MapLibre / Mapbox GL / MapTiler / TomTom: one GeoJSON source + fill/line/symbol/label layers per
 * mxn.DataLayer. Styles are resolved in JavaScript into feature properties (_c colour, _f fill, _w width ...) so one
 * set of data-driven layers handles classes, selections and per-feature styles. Point symbols are SVG images
 * registered with map.addImage. Native GL heat map layer.
 */
(function () {

function toProps(layer, f) {
	var s = layer.styleFor(f);
	var sym = (s.symbol || 'circle') + '|' + (s.selected ? s.color : s.fillColor) + '|' + (s.size || 12) + '|' + (s.selected ? 1 : 0);
	var p = { _id: f.__mxnId, _c: s.color, _f: s.fillColor, _fo: s.fillOpacity * layer.opacity, _o: s.opacity * layer.opacity, _w: s.width, _sym: sym, _sel: s.selected ? 1 : 0 };
	var label = layer.labelFor(f);
	if (label) { p._label = label; }
	return p;
}

function ensureImages(map, feats) {
	var pending = [];
	feats.forEach(function (f) {
		var key = f.properties._sym;
		if (!key || map.hasImage(key)) { return; }
		var parts = key.split('|');
		var size = Number(parts[2]) * 2;   // 2x for crisp icons
		pending.push(new Promise(function (resolve) {
			var img = new Image(size, size);
			img.onload = function () { if (!map.hasImage(key)) { map.addImage(key, img, { pixelRatio: 2 }); } resolve(); };
			img.onerror = function () { resolve(); };
			img.src = mxn.symbols.dataUrl(parts[0], parts[1], size, parts[3] === '1' ? '#003b46' : '#ffffff', 3);
		}));
	});
	return Promise.all(pending);
}

mxn.register('maplibrev5', {
Mapstraction: {

	dataDraw: function (layer) {
		var ms = this, map = this.maps[this.api], models = [];
		var feats = layer.visibleFeatures().map(function (f) {
			var p = mxn.util.merge(mxn.util.merge({}, f.properties), toProps(layer, f)), g = f.geometry;
			var z = layer.heightFor(f), mdl = layer.modelFor(f);
			if (mdl && mdl.url) { models.push(mdl); p._m = 1; }   // drawn as a glTF object by the 3D module
			else if (z && z.height > 0) {
				p._h = z.base + z.height; p._b = z.base;
				// points become columns: a 24-sided polygon of style.radius metres
				if (g.type === 'Point') { g = { type: 'Polygon', coordinates: [mxn.geo.circle(g.coordinates[1], g.coordinates[0], z.radius || 30, 24)] }; }
				else if (g.type === 'MultiPoint') { g = { type: 'MultiPolygon', coordinates: g.coordinates.map(function (c) { return [mxn.geo.circle(c[1], c[0], z.radius || 30, 24)]; }) }; }
			}
			return { type: 'Feature', geometry: g, properties: p };
		});
		var fc = { type: 'FeatureCollection', features: feats };
		var id = 'mxn-data-' + layer.id;
		var vis = layer.visible && layer.inZoomRange() ? 'visible' : 'none';
		var h = layer.handle;
		var hasGlyphs = function () { var st = map.getStyle(); return !!(st && st.glyphs); };
		if (!h) {
			var lineDash = layer.style.dash ? String(layer.style.dash).split(/[ ,]+/).map(function (n) { return Number(n) / (layer.style.width || 2); }) : null;
			var layers = [
				{ id: id + '-fill', type: 'fill', source: id, filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['!', ['has', '_h']]],
					paint: { 'fill-color': ['get', '_f'], 'fill-opacity': ['get', '_fo'] }, layout: { visibility: vis } },
				// extruded polygons and columns (style.height / layer.extrude / setSymbol3D)
				{ id: id + '-ext', type: 'fill-extrusion', source: id, filter: ['has', '_h'],
					paint: { 'fill-extrusion-color': ['get', '_f'], 'fill-extrusion-height': ['get', '_h'], 'fill-extrusion-base': ['get', '_b'],
						'fill-extrusion-opacity': Math.max(0.6, Math.min(1, (layer.style.fillOpacity || 0.25) * 3)) * layer.opacity }, layout: { visibility: vis } },
				{ id: id + '-line', type: 'line', source: id, filter: ['all', ['!=', ['geometry-type'], 'Point'], ['!', ['has', '_h']]],
					paint: mxn.util.merge({ 'line-color': ['get', '_c'], 'line-width': ['get', '_w'], 'line-opacity': ['get', '_o'] }, lineDash ? { 'line-dasharray': lineDash } : {}),
					layout: { visibility: vis, 'line-join': 'round', 'line-cap': 'round' } },
				{ id: id + '-pt', type: 'symbol', source: id, filter: ['all', ['==', ['geometry-type'], 'Point'], ['!', ['has', '_m']]],
					layout: { visibility: vis, 'icon-image': ['get', '_sym'], 'icon-allow-overlap': true, 'icon-ignore-placement': true } }
			];
			h = { id: id, source: { type: 'geojson', data: fc }, layers: layers };
			h.onAdd = function () {
				ensureImages(map, h.source.data.features).then(function () { map.triggerRepaint(); });
				if (layer.label && hasGlyphs() && !map.getLayer(id + '-label')) {
					map.addLayer({ id: id + '-label', type: 'symbol', source: id, filter: ['has', '_label'],
						layout: { visibility: vis, 'text-field': ['get', '_label'], 'text-size': layer.label.size || 12, 'text-offset': [0, -1.2], 'text-anchor': 'bottom',
							'text-font': ['Noto Sans Regular', 'Open Sans Regular'] },
						paint: { 'text-color': layer.label.color || '#1f2937', 'text-halo-color': layer.label.halo || '#ffffff', 'text-halo-width': 1.5 } });
				}
			};
			if (!this.glDataClick) {
				this.glDataClick = true;
				map.on('click', function (e) {
					var layerIds = (ms.dataLayers || []).filter(function (l) { return l.handle && l.handle.layers; })
						.reduce(function (a, l) { return a.concat(l.handle.layers.map(function (x) { return x.id; })); }, [])
						.filter(function (lid) { return map.getLayer(lid); });
					if (!layerIds.length) { return; }
					var hits = map.queryRenderedFeatures(e.point, { layers: layerIds });
					if (!hits.length) { return; }
					var lid = hits[0].layer.id.replace(/-(fill|ext|line|pt|label)$/, '').replace('mxn-data-', '');
					var lyr = ms.getDataLayer(lid);
					if (!lyr) { return; }
					var fid = hits[0].properties._id;
					var f = lyr.features.features.filter(function (x) { return x.__mxnId === String(fid); })[0];
					if (!f) { return; }
					var popup = lyr.popupFor(f);
					var at = new mxn.LatLonPoint(e.lngLat.lat, e.lngLat.lng);
					if (popup) { ms.openBubble(at, popup); }
					lyr._clicked(f, at);
				});
			}
			mxn.glUtil.add(this, h);
		}
		else {
			h.source.data = fc;
			var src = map.getSource(id);
			if (src) {
				ensureImages(map, feats).then(function () { src.setData(fc); });
				if (layer.label && hasGlyphs() && !map.getLayer(id + '-label')) { h.onAdd(map); }
				if (!layer.label && map.getLayer(id + '-label')) { map.removeLayer(id + '-label'); }
				else if (layer.label && map.getLayer(id + '-label')) {
					map.setLayoutProperty(id + '-label', 'text-size', layer.label.size || 12);
					map.setPaintProperty(id + '-label', 'text-color', layer.label.color || '#1f2937');
				}
			}
			if (map.getLayer(id + '-ext')) { map.setPaintProperty(id + '-ext', 'fill-extrusion-opacity', Math.max(0.6, Math.min(1, (layer.style.fillOpacity || 0.25) * 3)) * layer.opacity); }
			this.providerHook('dataVisible', [layer, vis === 'visible']);
		}
		if (models.length || layer._glModels) {
			layer._glModels = models.length > 0;
			this.providerHook('modelSync3D', [layer, layer.visible && layer.inZoomRange() ? models : []], null);
		}
		return h;
	},

	dataVisible: function (layer, on) {
		if (layer._glModels) { this.providerHook('modelVisible3D', [layer, on], null); }
		var map = this.maps[this.api], h = layer.handle;
		if (!h || !h.layers) { if (layer.tileMap) { if (on) { layer.tileMap.show(); } else { layer.tileMap.hide(); } } return; }
		h.hidden = !on;
		var ids = h.layers.map(function (l) { return l.id; }).concat([h.id + '-label']);
		ids.forEach(function (lid) { if (map.getLayer(lid)) { map.setLayoutProperty(lid, 'visibility', on ? 'visible' : 'none'); } });
	},

	dataOpacity: function (layer) {
		layer.redraw();
	},

	dataRemove: function (layer) {
		var map = this.maps[this.api];
		if (layer._glModels) { this.providerHook('modelSync3D', [layer, []], null); }
		if (layer.handle) {
			if (map.getLayer(layer.handle.id + '-label')) { map.removeLayer(layer.handle.id + '-label'); }
			mxn.glUtil.remove(this, layer.handle);
		}
		layer.handle = null;
	},

	dataNative: function (layer) {
		var o = layer.options;
		if (layer.type === 'wms') {
			var extra = Object.keys(o.params || {}).map(function (k) { return '&' + encodeURIComponent(k) + '=' + encodeURIComponent(o.params[k]); }).join('');
			var url = o.url + (o.url.indexOf('?') >= 0 ? '&' : '?') + 'service=WMS&request=GetMap&version=1.1.1&layers=' + encodeURIComponent(o.layers || o.layer || '') +
				'&styles=' + encodeURIComponent(o.styles || '') + '&format=' + encodeURIComponent(o.format || 'image/png') + '&transparent=' + (o.transparent !== false) +
				'&srs=EPSG:3857&width=256&height=256&bbox={bbox-epsg-3857}' + extra;
			var id = 'mxn-data-' + layer.id;
			return mxn.glUtil.add(this, { id: id, source: { type: 'raster', tiles: [url], tileSize: 256 },
				layers: [{ id: id, type: 'raster', source: id, paint: { 'raster-opacity': layer.opacity } }] });
		}
		return undefined;
	},

	dataHeatmap: function (layer, pts, opts) {
		var ms = this, map = this.maps[this.api];
		var id = mxn.glUtil.uid('heat');
		var cols = mxn.ramps.sequential(opts.from, opts.to, opts.stops);
		var ramp = ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)'];
		cols.forEach(function (c, i) { ramp.push((i + 1) / cols.length, c); });
		var weight = opts.field ? ['to-number', ['get', opts.field], 1] : 1;
		var ov = mxn.glUtil.add(this, { id: id, source: { type: 'geojson', data: { type: 'FeatureCollection', features: pts } },
			layers: [{ id: id, type: 'heatmap', source: id, paint: { 'heatmap-radius': opts.radius, 'heatmap-color': ramp, 'heatmap-weight': weight, 'heatmap-opacity': 0.85 } }] });
		return { remove: function () { mxn.glUtil.remove(ms, ov); }, native: ov };
	}
}
});

})();
