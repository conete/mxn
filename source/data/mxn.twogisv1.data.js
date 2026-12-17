/*
 * mxn data layers on 2GIS MapGL: each feature is a 2GIS object (markers with SVG symbols, polylines, polygons, labels);
 * lines and polygons are rebuilt when shown again (2GIS objects can only be destroyed).
 */
(function () {

mxn.register('twogisv1', {
Mapstraction: {

	dataDraw: function (layer) {
		var map = this.maps[this.api], G = mxn.twogis;
		var xy = function (coords) { return coords.map(function (c) { return [c[0], c[1]]; }); };
		return mxn.data.overlayDraw(this, layer, {
			point: function (c, s) {
				var size = s.size || 12;
				var m = new G.Shape(map, mapgl.Marker, { coordinates: [c[0], c[1]], icon: mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size * 2, '#ffffff', 3),
					size: [size, size], anchor: [size / 2, size / 2] });
				return m;
			},
			line: function (coords, s) {
				var o = { coordinates: xy(coords), color: G.hex8(s.color, s.opacity), width: s.width };
				if (s.dash) { var d = String(s.dash).split(/[ ,]+/).map(Number); o.dashLength = d[0]; o.gapLength = d[1] || d[0]; }
				return new G.Shape(map, mapgl.Polyline, o);
			},
			polygon: function (rings, s) {
				return new G.Shape(map, mapgl.Polygon, { coordinates: rings.map(xy), color: G.hex8(s.fillColor, s.fillOpacity), strokeColor: G.hex8(s.color, s.opacity), strokeWidth: s.width });
			},
			label: function (c, text, layer, abovePoint) {
				return new G.Shape(map, mapgl.Label, { coordinates: [c[0], c[1]], text: text, fontSize: layer.label.size || 12, color: layer.label.color || '#1f2937',
					haloRadius: 1.5, haloColor: layer.label.halo || '#ffffff', relativeAnchor: [0.5, abovePoint ? 1.6 : 0.5] });
			},
			add: function (o) { o.show(); },
			remove: function (o) { o.destroy(); },
			visible: function (o, on) { if (on) { o.show(); } else { o.hide(); } },
			click: function (o, fn) { o.on('click', function (e) { fn(e && e.lngLat ? new mxn.LatLonPoint(e.lngLat[1], e.lngLat[0]) : null); }); }
		});
	},

	dataVisible: function (layer, on) { mxn.data.overlayVisible(layer, on); },
	dataOpacity: function (layer) { layer.redraw(); },
	dataRemove: function (layer) { mxn.data.overlayRemove(layer); }
}
});

})();
