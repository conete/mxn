/*
 * mxn data layers on Apple MapKit JS: image annotations (SVG symbols) for points, polyline/polygon overlays for shapes,
 * annotation titles as labels.
 * Status: written against the 5.x API reference; not exercised by the automated tests (needs a token).
 */
(function () {

mxn.register('mapkitv5', {
Mapstraction: {

	dataDraw: function (layer) {
		var map = this.maps[this.api];
		var h = layer.handle;
		if (h) { map.removeAnnotations(h.annotations); map.removeOverlays(h.overlays); }
		h = { annotations: [], overlays: [] };
		var on = layer.visible && layer.inZoomRange();
		layer.visibleFeatures().forEach(function (f) {
			var s = layer.styleFor(f), op = layer.opacity, label = layer.labelFor(f), popup = layer.popupFor(f);
			var coords = function (cs) { return cs.map(function (c) { return new mapkit.Coordinate(c[1], c[0]); }); };
			var style = new mapkit.Style({ strokeColor: s.color, strokeOpacity: s.opacity * op, lineWidth: s.width, fillColor: s.fillColor, fillOpacity: s.fillOpacity * op });
			var point = function (c) {
				var size = s.size || 12;
				var a = new mapkit.ImageAnnotation(new mapkit.Coordinate(c[1], c[0]), {
					url: { 1: mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size), 2: mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size * 2) },
					size: { width: size, height: size }, anchorOffset: new DOMPoint(0, size / 2), title: label || '',
					callout: popup ? { calloutContentForAnnotation: function () { var d = document.createElement('div'); d.style.padding = '8px'; d.innerHTML = popup; return d; } } : undefined });
				a.addEventListener('select', function () { layer._clicked(f, new mxn.LatLonPoint(c[1], c[0])); });
				h.annotations.push(a);
			};
			var g = f.geometry;
			switch (g.type) {
				case 'Point': point(g.coordinates); break;
				case 'MultiPoint': g.coordinates.forEach(point); break;
				case 'LineString': h.overlays.push(new mapkit.PolylineOverlay(coords(g.coordinates), { style: style })); break;
				case 'MultiLineString': g.coordinates.forEach(function (c) { h.overlays.push(new mapkit.PolylineOverlay(coords(c), { style: style })); }); break;
				case 'Polygon': h.overlays.push(new mapkit.PolygonOverlay(coords(g.coordinates[0]), { style: style })); break;
				case 'MultiPolygon': g.coordinates.forEach(function (p) { h.overlays.push(new mapkit.PolygonOverlay(coords(p[0]), { style: style })); }); break;
			}
		});
		h.annotations.concat(h.overlays).forEach(function (x) { x.visible = on; });
		map.addAnnotations(h.annotations);
		map.addOverlays(h.overlays);
		return h;
	},

	dataVisible: function (layer, on) { var h = layer.handle; if (h) { h.annotations.concat(h.overlays).forEach(function (x) { x.visible = on; }); } },
	dataOpacity: function (layer) { layer.redraw(); },
	dataRemove: function (layer) {
		var h = layer.handle, map = this.maps[this.api];
		if (h) { map.removeAnnotations(h.annotations); map.removeOverlays(h.overlays); }
		layer.handle = null;
	}
}
});

})();
