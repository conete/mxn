/*
 * mxn data layers on Google Maps: one google.maps.Data per mxn.DataLayer (GeoJSON + style function),
 * labels as label-only markers, KML through google.maps.KmlLayer. Google's terms: show only your own data, Google
 * content and open data here -- ArcGIS services are refused by mxn.policy (see docs/LICENSING.md).
 * Status: not exercised by the automated tests (needs a Google Maps API key).
 */
(function () {

mxn.register('googlev3', {
Mapstraction: {

	dataDraw: function (layer) {
		var map = this.maps[this.api];
		var h = layer.handle;
		if (!h) {
			h = { data: new google.maps.Data(), labels: [] };
			h.data.setStyle(function (gf) {
				var f = gf.getProperty('__mxnFeature');
				var s = layer.styleFor(f);
				var o = { strokeColor: s.color, strokeWeight: s.width, strokeOpacity: s.opacity * layer.opacity, fillColor: s.fillColor,
					fillOpacity: s.fillOpacity * layer.opacity, zIndex: s.selected ? 10 : 1 };
				if (f.geometry.type === 'Point' || f.geometry.type === 'MultiPoint') {
					var size = s.size || 12;
					o.icon = { url: mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size), anchor: new google.maps.Point(size / 2, size / 2) };
				}
				return o;
			});
			var info = new google.maps.InfoWindow();
			h.data.addListener('click', function (e) {
				var f = e.feature.getProperty('__mxnFeature');
				var popup = layer.popupFor(f);
				if (popup) { info.setContent(popup); info.setPosition(e.latLng); info.open(map); }
				layer._clicked(f, new mxn.LatLonPoint(e.latLng.lat(), e.latLng.lng()));
			});
		}
		h.data.forEach(function (gf) { h.data.remove(gf); });
		h.labels.forEach(function (m) { m.setMap(null); });
		h.labels = [];
		layer.visibleFeatures().forEach(function (f) {
			var added = h.data.addGeoJson({ type: 'Feature', geometry: f.geometry, properties: { __mxnFeature: f } });
			var label = layer.labelFor(f);
			if (label) {
				var c = mxn.geo.center(f.geometry);
				h.labels.push(new google.maps.Marker({ position: { lat: c[1], lng: c[0] }, map: map, clickable: false,
					icon: { path: google.maps.SymbolPath.CIRCLE, scale: 0 },
					label: { text: label, color: layer.label.color || '#1f2937', fontSize: (layer.label.size || 12) + 'px', fontWeight: '600' } }));
			}
			return added;
		});
		var on = layer.visible && layer.inZoomRange();
		h.data.setMap(on ? map : null);
		h.labels.forEach(function (m) { m.setMap(on ? map : null); });
		return h;
	},

	dataVisible: function (layer, on) {
		var map = this.maps[this.api], h = layer.handle;
		if (!h) { return; }
		if (h.data) { h.data.setMap(on ? map : null); h.labels.forEach(function (m) { m.setMap(on ? map : null); }); }
		else if (h.setMap) { h.setMap(on ? map : null); }
	},

	dataOpacity: function (layer) { layer.redraw(); },

	dataRemove: function (layer) {
		var h = layer.handle;
		if (h && h.data) { h.data.setMap(null); h.labels.forEach(function (m) { m.setMap(null); }); }
		else if (h && h.setMap) { h.setMap(null); }
		layer.handle = null;
	},

	dataNative: function (layer) {
		if (layer.type === 'kml') {
			var k = new google.maps.KmlLayer({ url: layer.options.url, map: this.maps[this.api], preserveViewport: !layer.options.zoomTo });
			return k;
		}
		return undefined;
	}
}
});

})();
