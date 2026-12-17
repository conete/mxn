/*
 * mxn data layers on Baidu Maps GL: each feature is a Baidu overlay (SVG-symbol markers, polylines, polygons, labels);
 * extruded layers (style.height / layer.extrude) become BMapGL.Prism. Coordinates are converted WGS-84 -> BD-09.
 * WMS and XYZ layers use Baidu's own WMSLayer / XYZLayer, which reproject Web Mercator tiles onto the BD-09 map.
 */
(function () {

var icons = {};
function icon(sym, fill, size) {
	var key = sym + '|' + fill + '|' + size;
	if (!icons[key]) {
		icons[key] = new BMapGL.Icon(mxn.symbols.dataUrl(sym, fill, size * 2, '#ffffff', 3), new BMapGL.Size(size, size),
			{ anchor: new BMapGL.Size(size / 2, size / 2), imageSize: new BMapGL.Size(size, size) });
	}
	return icons[key];
}

mxn.register('baiduglv1', {
Mapstraction: {

	dataDraw: function (layer) {
		var map = this.maps[this.api], B = mxn.baidugl;
		var pts = function (coords) { return coords.map(function (c) { return B.toBD(c[1], c[0]); }); };
		return mxn.data.overlayDraw(this, layer, {
			extrudes: true,
			point: function (c, s) {
				return new BMapGL.Marker(B.toBD(c[1], c[0]), { icon: icon(s.symbol || 'circle', s.selected ? s.color : s.fillColor, s.size || 12) });
			},
			line: function (coords, s) {
				return new BMapGL.Polyline(pts(coords), { strokeColor: B.color(s.color), strokeWeight: s.width, strokeOpacity: s.opacity, strokeStyle: s.dash ? 'dashed' : 'solid' });
			},
			polygon: function (rings, s, f, z) {
				var fill = B.color(s.fillColor);
				if (z && z.height > 0) {
					return new BMapGL.Prism(pts(rings[0]), z.height, { topFillColor: fill, topFillOpacity: Math.max(0.65, s.fillOpacity), sideFillColor: fill, sideFillOpacity: 0.85 });
				}
				return new BMapGL.Polygon(pts(rings[0]), { strokeColor: B.color(s.color), strokeWeight: s.width, strokeOpacity: s.opacity, fillColor: fill, fillOpacity: s.fillOpacity,
					strokeStyle: s.dash ? 'dashed' : 'solid' });
			},
			label: function (c, text, layer, abovePoint) {
				var l = new BMapGL.Label(mxn.util.escapeHTML(text), { position: B.toBD(c[1], c[0]), offset: new BMapGL.Size(0, abovePoint ? -26 : -8) });
				l.setStyle({ border: 'none', background: 'transparent', color: layer.label.color || '#1f2937', fontSize: (layer.label.size || 12) + 'px', fontWeight: '600',
					textShadow: '0 0 3px #fff, 0 0 3px #fff', transform: 'translateX(-50%)', pointerEvents: 'none' });
				return l;
			},
			add: function (o) { map.addOverlay(o); },
			remove: function (o) { map.removeOverlay(o); },
			visible: function (o, on) { if (on) { o.show(); } else { o.hide(); } },
			click: function (o, fn) { o.addEventListener('click', function (e) { var ll = e && (e.latLng || e.latlng); fn(ll ? B.fromBD(ll) : null); }); }
		});
	},

	dataVisible: function (layer, on) {
		if (layer.native && layer.handle && layer.handle.bdTile) { var m = this.maps[this.api]; if (on) { m.addTileLayer(layer.handle.bdTile); } else { m.removeTileLayer(layer.handle.bdTile); } return; }
		mxn.data.overlayVisible(layer, on);
	},
	dataOpacity: function (layer) { if (!layer.native) { layer.redraw(); } },
	dataRemove: function (layer) {
		if (layer.native && layer.handle && layer.handle.bdTile) { this.maps[this.api].removeTileLayer(layer.handle.bdTile); layer.handle = null; return; }
		mxn.data.overlayRemove(layer);
	},

	dataNative: function (layer) {
		if (layer.type !== 'wms') { return undefined; }
		var o = layer.options;
		var params = mxn.util.merge({ LAYERS: o.layers || o.layer || '', STYLES: o.styles || '', FORMAT: o.format || 'image/png', TRANSPARENT: o.transparent !== false, VERSION: '1.1.1' }, o.params || {});
		var t = new BMapGL.WMSLayer({ url: o.url, params: params, opacity: layer.opacity });
		this.maps[this.api].addTileLayer(t);
		layer.handle = { bdTile: t };
		return layer.handle;
	}
}
});

})();
