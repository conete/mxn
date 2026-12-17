/*
 * mxn data layers on Kakao Maps: each feature is a Kakao overlay (markers with SVG symbols, polylines, polygons with
 * holes, CustomOverlay labels). Not exercised by the tests (needs a registered key).
 */
(function () {

mxn.register('kakaov2', {
Mapstraction: {

	dataDraw: function (layer) {
		var map = this.maps[this.api], K = mxn.kakao;
		var path = function (coords) { return coords.map(function (c) { return K.LL(c[1], c[0]); }); };
		return mxn.data.overlayDraw(this, layer, {
			point: function (c, s) {
				var size = s.size || 12;
				return new kakao.maps.Marker({ position: K.LL(c[1], c[0]), image: new kakao.maps.MarkerImage(mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size * 2, '#ffffff', 3),
					new kakao.maps.Size(size, size), { offset: new kakao.maps.Point(size / 2, size / 2) }) });
			},
			line: function (coords, s) {
				return new kakao.maps.Polyline({ path: path(coords), strokeColor: K.hex(s.color), strokeOpacity: s.opacity, strokeWeight: s.width, strokeStyle: s.dash ? 'shortdash' : 'solid' });
			},
			polygon: function (rings, s) {
				return new kakao.maps.Polygon({ path: rings.map(path), strokeColor: K.hex(s.color), strokeOpacity: s.opacity, strokeWeight: s.width, fillColor: K.hex(s.fillColor), fillOpacity: s.fillOpacity });
			},
			label: function (c, text, layer, abovePoint) {
				return new kakao.maps.CustomOverlay({ position: K.LL(c[1], c[0]), content: mxn.data.labelHTML(text, layer, abovePoint), xAnchor: 0, yAnchor: 0 });
			},
			add: function (o) { o.setMap(map); },
			remove: function (o) { o.setMap(null); },
			visible: function (o, on) { if (o.setVisible) { o.setVisible(on); } else { o.setMap(on ? map : null); } },
			click: function (o, fn) { kakao.maps.event.addListener(o, 'click', function (e) { fn(e && e.latLng ? K.fromK(e.latLng) : null); }); }
		});
	},

	dataVisible: function (layer, on) { mxn.data.overlayVisible(layer, on); },
	dataOpacity: function (layer) { layer.redraw(); },
	dataRemove: function (layer) { mxn.data.overlayRemove(layer); }
}
});

})();
