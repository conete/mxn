/*
 * mxn data layers on Yandex Maps v3: points as YMapMarker elements (SVG symbols), lines and polygons as YMapFeature,
 * labels as marker elements. Clicks on features come through the map's YMapListener (core file).
 * Not exercised by the tests (needs a key).
 */
(function () {

mxn.register('yandexv3', {
Mapstraction: {

	dataDraw: function (layer) {
		var ms = this, map = this.maps[this.api], Y3 = mxn.yandex3;
		var el = function (html, anchor) { var d = document.createElement('div'); d.style.cssText = 'position:absolute;transform:' + anchor; d.innerHTML = html; return d; };
		return mxn.data.overlayDraw(this, layer, {
			point: function (c, s) {
				var size = s.size || 12;
				var d = el('<img src="' + mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size * 2, '#ffffff', 3) + '" width="' + size + '" height="' + size + '" alt="" style="cursor:pointer">', 'translate(-50%,-50%)');
				var m = new ymaps3.YMapMarker({ coordinates: [c[0], c[1]] }, d);
				m.mxnElement = d;
				return m;
			},
			line: function (coords, s) {
				var st = { color: Y3.rgba(s.color, s.opacity), width: s.width };
				if (s.dash) { st.dash = String(s.dash).split(/[ ,]+/).map(Number); }
				var f = new ymaps3.YMapFeature({ geometry: { type: 'LineString', coordinates: coords.map(function (x) { return [x[0], x[1]]; }) }, style: { stroke: [st] } });
				f.mxnStyle = { stroke: [st] };
				return f;
			},
			polygon: function (rings, s) {
				var style = { stroke: [{ color: Y3.rgba(s.color, s.opacity), width: s.width }], fill: Y3.rgba(s.fillColor, s.fillOpacity) };
				var f = new ymaps3.YMapFeature({ geometry: { type: 'Polygon', coordinates: rings }, style: style });
				f.mxnStyle = style;
				return f;
			},
			label: function (c, text, layer, abovePoint) {
				var d = el(mxn.data.labelHTML(text, layer, false), abovePoint ? 'translate(0,-16px)' : 'translate(0,0)');
				var m = new ymaps3.YMapMarker({ coordinates: [c[0], c[1]] }, d);
				m.mxnElement = d;
				return m;
			},
			add: function (o) { map.addChild(o); },
			remove: function (o) { map.removeChild(o); },
			visible: function (o, on) {
				if (o.mxnElement) { o.mxnElement.style.display = on ? '' : 'none'; return; }
				o.update({ style: on ? o.mxnStyle : { stroke: [{ color: 'rgba(0,0,0,0)', width: 0 }], fill: 'rgba(0,0,0,0)' } });
			},
			click: function (o, fn) {
				if (o.mxnElement) { o.mxnElement.addEventListener('click', function (e) { e.stopPropagation(); fn(null); }); return; }
				ms.yandexFeatures.set(o, function (coords) { fn(coords ? new mxn.LatLonPoint(coords[1], coords[0]) : null); });
			}
		});
	},

	dataVisible: function (layer, on) { mxn.data.overlayVisible(layer, on); },
	dataOpacity: function (layer) { layer.redraw(); },
	dataRemove: function (layer) { mxn.data.overlayRemove(layer); }
}
});

})();
