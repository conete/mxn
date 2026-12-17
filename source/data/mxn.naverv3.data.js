/*
 * mxn data layers on NAVER Maps v3: each feature is a NAVER overlay (markers with SVG symbols, polylines, polygons,
 * HTML labels). XYZ overlays through naver.maps.Layer + ImageMapType. Not exercised by the tests (needs a registered key).
 */
(function () {

mxn.register('naverv3', {
Mapstraction: {

	dataDraw: function (layer) {
		var map = this.maps[this.api], N = mxn.naver;
		var path = function (coords) { return coords.map(function (c) { return N.LL(c[1], c[0]); }); };
		return mxn.data.overlayDraw(this, layer, {
			point: function (c, s) {
				var size = s.size || 12;
				return new naver.maps.Marker({ position: N.LL(c[1], c[0]), icon: { url: mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size * 2, '#ffffff', 3),
					size: new naver.maps.Size(size, size), scaledSize: new naver.maps.Size(size, size), anchor: new naver.maps.Point(size / 2, size / 2) } });
			},
			line: function (coords, s) {
				return new naver.maps.Polyline({ path: path(coords), strokeColor: N.hex(s.color), strokeOpacity: s.opacity, strokeWeight: s.width, strokeStyle: s.dash ? 'shortdash' : 'solid', clickable: true });
			},
			polygon: function (rings, s) {
				return new naver.maps.Polygon({ paths: rings.map(path), strokeColor: N.hex(s.color), strokeOpacity: s.opacity, strokeWeight: s.width,
					fillColor: N.hex(s.fillColor), fillOpacity: s.fillOpacity, clickable: true });
			},
			label: function (c, text, layer, abovePoint) {
				return new naver.maps.Marker({ position: N.LL(c[1], c[0]), clickable: false, icon: { content: mxn.data.labelHTML(text, layer, abovePoint), anchor: new naver.maps.Point(0, 0) } });
			},
			add: function (o) { o.setMap(map); },
			remove: function (o) { o.setMap(null); },
			visible: function (o, on) { o.setVisible(on); },
			click: function (o, fn) { naver.maps.Event.addListener(o, 'click', function (e) { fn(e && e.coord ? N.fromN(e.coord) : null); }); }
		});
	},

	dataVisible: function (layer, on) { mxn.data.overlayVisible(layer, on); },
	dataOpacity: function (layer) { layer.redraw(); },
	dataRemove: function (layer) { mxn.data.overlayRemove(layer); }
}
});

})();
