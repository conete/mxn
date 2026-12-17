/*
 * mxn data layers on AMap 2.0: each feature is an AMap overlay (markers with SVG symbols, polylines, polygons -- with
 * extrusionHeight when the layer is extruded -- and AMap.Text labels). WMS through AMap.TileLayer.WMS (EPSG:3857).
 * Status: written against the AMap 2.0 reference; not exercised by the automated tests (needs a key).
 */
(function () {

var icons = {};
function icon(sym, fill, size) {
	var key = sym + '|' + fill + '|' + size;
	if (!icons[key]) { icons[key] = new AMap.Icon({ image: mxn.symbols.dataUrl(sym, fill, size * 2, '#ffffff', 3), size: new AMap.Size(size, size), imageSize: new AMap.Size(size, size) }); }
	return icons[key];
}

mxn.register('amapv2', {
Mapstraction: {

	dataDraw: function (layer) {
		var map = this.maps[this.api], A = mxn.amap;
		var path = function (coords) { return coords.map(function (c) { return A.toA(c[1], c[0]); }); };
		return mxn.data.overlayDraw(this, layer, {
			extrudes: true,
			point: function (c, s) {
				var size = s.size || 12;
				return new AMap.Marker({ position: A.toA(c[1], c[0]), icon: icon(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size), anchor: 'center' });
			},
			line: function (coords, s) {
				var o = { path: path(coords), strokeColor: A.hex(s.color), strokeOpacity: s.opacity, strokeWeight: s.width, strokeStyle: s.dash ? 'dashed' : 'solid' };
				if (s.dash) { o.strokeDasharray = String(s.dash).split(/[ ,]+/).map(Number); }
				return new AMap.Polyline(o);
			},
			polygon: function (rings, s, f, z) {
				var o = { path: rings.map(path), strokeColor: A.hex(s.color), strokeOpacity: s.opacity, strokeWeight: s.width, fillColor: A.hex(s.fillColor), fillOpacity: s.fillOpacity };
				if (z && z.height > 0) {
					o.extrusionHeight = z.height;
					o.wallColor = A.hex(s.fillColor); o.roofColor = A.hex(s.fillColor);
					o.fillOpacity = Math.max(0.8, s.fillOpacity);
				}
				return new AMap.Polygon(o);
			},
			label: function (c, text, layer, abovePoint) {
				return new AMap.Text({ text: text, position: A.toA(c[1], c[0]), anchor: 'center', offset: new AMap.Pixel(0, abovePoint ? -16 : 0),
					style: { background: 'transparent', border: 'none', color: layer.label.color || '#1f2937', 'font-size': (layer.label.size || 12) + 'px', 'font-weight': '600',
						'text-shadow': '0 0 3px #fff, 0 0 3px #fff' } });
			},
			add: function (o) { map.add(o); },
			remove: function (o) { map.remove(o); },
			visible: function (o, on) { if (on) { o.show(); } else { o.hide(); } },
			click: function (o, fn) { o.on('click', function (e) { fn(e && e.lnglat ? A.fromA(e.lnglat) : null); }); }
		});
	},

	dataVisible: function (layer, on) {
		if (layer.handle && layer.handle.wms) { if (on) { layer.handle.wms.show(); } else { layer.handle.wms.hide(); } return; }
		mxn.data.overlayVisible(layer, on);
	},
	dataOpacity: function (layer, op) { if (layer.handle && layer.handle.wms) { layer.handle.wms.setOpacity(op); } else { layer.redraw(); } },
	dataRemove: function (layer) {
		if (layer.handle && layer.handle.wms) { this.maps[this.api].remove(layer.handle.wms); layer.handle = null; return; }
		mxn.data.overlayRemove(layer);
	},

	dataNative: function (layer) {
		if (layer.type !== 'wms') { return undefined; }
		var o = layer.options;
		var params = mxn.util.merge({ LAYERS: o.layers || o.layer || '', VERSION: '1.1.1', STYLES: o.styles || '', FORMAT: o.format || 'image/png', TRANSPARENT: o.transparent !== false }, o.params || {});
		var w = new AMap.TileLayer.WMS({ url: o.url, blend: false, tileSize: 256, params: params, opacity: layer.opacity, zIndex: 20 });
		this.maps[this.api].add(w);
		layer.handle = { wms: w };
		return layer.handle;
	}
}
});

})();
