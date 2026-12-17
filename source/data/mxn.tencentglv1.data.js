/*
 * mxn data layers on Tencent Maps GL: one batch overlay per kind and mxn.DataLayer (MultiMarker with SVG symbols,
 * MultiPolyline, MultiPolygon -- ExtrudablePolygonStyle for extruded layers and columns -- and MultiLabel), styles
 * keyed by their look so classes and selections share them. WGS-84 -> GCJ-02 like the rest of the Tencent engine.
 */
(function () {

function key(o) { return Object.keys(o).map(function (k) { return k + '=' + o[k]; }).join(';').replace(/[^a-zA-Z0-9]/g, '_'); }

mxn.register('tencentglv1', {
Mapstraction: {

	dataDraw: function (layer) {
		var ms = this, map = this.maps[this.api], T = mxn.tencentgl;
		var h = layer.handle;
		if (h) { ['markers', 'lines', 'polys', 'labels'].forEach(function (k) { if (h[k]) { h[k].setMap(null); } }); }
		h = layer.handle = { fids: {} };
		var on = layer.visible && layer.inZoomRange();
		var S = { markers: {}, lines: {}, polys: {}, labels: {} }, G = { markers: [], lines: [], polys: [], labels: [] }, n = 0;
		var path = function (coords) { return coords.map(function (c) { return T.toTX(c[1], c[0]); }); };
		layer.visibleFeatures().forEach(function (f) {
			var s = layer.styleFor(f), op = layer.opacity, z = layer.heightFor(f), g = f.geometry;
			var fill = s.selected ? s.color : s.fillColor;
			var geo = function (kind, styleKey, style, extra) {
				if (!S[kind][styleKey]) { S[kind][styleKey] = style(); }
				n += 1;
				var id = 'g' + n;
				h.fids[id] = f;
				G[kind].push(mxn.util.merge({ id: id, styleId: styleKey, properties: { fid: f.__mxnId } }, extra));
			};
			var polygon = function (rings) {
				if (z && z.height > 0) {
					var ek = 'e' + key({ c: fill, h: Math.round(z.height) });
					geo('polys', ek, function () { return new TMap.ExtrudablePolygonStyle({ color: T.rgba(fill, Math.max(0.8, s.fillOpacity) * op), extrudeHeight: z.height,
						showBorder: true, borderColor: T.rgba(s.color, op) }); }, { paths: rings.map(path) });
					return;
				}
				geo('polys', 'p' + key({ c: fill, o: s.fillOpacity * op, b: s.color, w: s.width }), function () {
					return new TMap.PolygonStyle({ color: T.rgba(fill, s.fillOpacity * op), showBorder: true, borderColor: T.rgba(s.color, s.opacity * op), borderWidth: s.width });
				}, { paths: rings.map(path) });
			};
			var point = function (c) {
				if (z && z.height > 0) { polygon([mxn.geo.circle(c[1], c[0], z.radius || 30, 24)]); return; }
				var size = s.size || 12;
				geo('markers', 'm' + key({ s: s.symbol || 'circle', c: fill, z: size }), function () {
					return new TMap.MarkerStyle({ width: size, height: size, anchor: { x: size / 2, y: size / 2 }, src: mxn.symbols.dataUrl(s.symbol || 'circle', fill, size * 2, '#ffffff', 3) });
				}, { position: T.toTX(c[1], c[0]) });
			};
			var line = function (coords) {
				geo('lines', 'l' + key({ c: s.color, o: s.opacity * op, w: s.width, d: s.dash || '' }), function () {
					var st = { color: T.rgba(s.color, s.opacity * op), width: s.width, borderWidth: 0, lineCap: 'round' };
					if (s.dash) { st.dashArray = String(s.dash).split(/[ ,]+/).map(Number); }
					return new TMap.PolylineStyle(st);
				}, { paths: path(coords) });
			};
			switch (g.type) {
				case 'Point': point(g.coordinates); break;
				case 'MultiPoint': g.coordinates.forEach(point); break;
				case 'LineString': line(g.coordinates); break;
				case 'MultiLineString': g.coordinates.forEach(line); break;
				case 'Polygon': polygon(g.coordinates); break;
				case 'MultiPolygon': g.coordinates.forEach(polygon); break;
			}
			var label = layer.labelFor(f);
			if (label) {
				var c = mxn.geo.center(g);
				geo('labels', 't' + key({ c: layer.label.color || '#1f2937', s: layer.label.size || 12, p: g.type === 'Point' ? 1 : 0 }), function () {
					return new TMap.LabelStyle({ color: layer.label.color || '#1f2937', size: layer.label.size || 12, offset: { x: 0, y: g.type === 'Point' ? -14 : 0 },
						strokeColor: layer.label.halo || '#ffffff', strokeWidth: 2 });
				}, { position: T.toTX(c[1], c[0]), content: label });
			}
		});
		var click = function (e) {
			var gid = e && e.geometry && e.geometry.id, f = gid && h.fids[gid];
			if (!f) { return; }
			var at = e.latLng ? T.fromTX(e.latLng) : null;
			if (!at) { var c = mxn.geo.center(f.geometry); at = new mxn.LatLonPoint(c[1], c[0]); }
			var popup = layer.popupFor(f);
			if (popup) { ms.openBubble(at, popup); }
			layer._clicked(f, at);
		};
		var make = { markers: TMap.MultiMarker, lines: TMap.MultiPolyline, polys: TMap.MultiPolygon, labels: TMap.MultiLabel };
		Object.keys(make).forEach(function (k) {
			if (!G[k].length) { return; }
			h[k] = new make[k]({ map: map, styles: S[k], geometries: G[k], zIndex: k === 'labels' ? 3 : 2 });
			if (k !== 'labels') { h[k].on('click', click); }
			if (!on) { h[k].setVisible(false); }
		});
		return h;
	},

	dataVisible: function (layer, on) {
		var h = layer.handle;
		if (h && h.tile) { h.tile.setVisible(on); return; }
		if (h) { ['markers', 'lines', 'polys', 'labels'].forEach(function (k) { if (h[k]) { h[k].setVisible(on); } }); }
		else if (layer.tileMap) { if (on) { layer.tileMap.show(); } else { layer.tileMap.hide(); } }
	},
	dataOpacity: function (layer, op) { if (layer.handle && layer.handle.tile) { layer.handle.tile.setOpacity(op); } else { layer.redraw(); } },
	dataRemove: function (layer) {
		var h = layer.handle;
		if (h) { ['markers', 'lines', 'polys', 'labels', 'tile'].forEach(function (k) { if (h[k]) { h[k].setMap(null); } }); }
		layer.handle = null;
	},

	dataNative: function (layer) {
		if (layer.type !== 'wms') { return undefined; }
		var o = layer.options;
		var params = mxn.util.merge({ layers: o.layers || o.layer || '', version: '1.1.1', styles: o.styles || '', format: o.format || 'image/png', transparent: o.transparent !== false }, o.params || {});
		layer.handle = { tile: new TMap.WMSLayer({ url: o.url, map: this.maps[this.api], params: params, opacity: layer.opacity, zIndex: 2 }) };
		return layer.handle;
	}
}
});

})();
