/*
 * mxn data layers on HERE 3.x: one H.map.Group per mxn.DataLayer (SVG-symbol markers, polylines, polygons, DOM labels).
 * Status: written against the 3.1/3.2 API reference; not exercised by the automated tests (needs a key).
 */
(function () {

function rgba(c, a) { return mxn.util.parseColor(c, a).rgba; }

mxn.register('herev3', {
Mapstraction: {

	dataDraw: function (layer) {
		var map = this.maps[this.api], me = this;
		var g = layer.handle;
		if (!g) {
			g = new H.map.Group();
			g.mxnLayer = layer;
			map.addObject(g);
			g.addEventListener('tap', function (evt) {
				var f = evt.target.getData && evt.target.getData();
				if (!f) { return; }
				var p = map.screenToGeo(evt.currentPointer.viewportX, evt.currentPointer.viewportY);
				var at = new mxn.LatLonPoint(p.lat, p.lng);
				var popup = layer.popupFor(f);
				if (popup) { me.openBubble(at, popup); }
				layer._clicked(f, at);
			});
		}
		g.removeAll();
		var icons = {};
		layer.visibleFeatures().forEach(function (f) {
			var s = layer.styleFor(f), op = layer.opacity, label = layer.labelFor(f);
			var style = { strokeColor: rgba(s.color, s.opacity * op), lineWidth: s.width, fillColor: rgba(s.fillColor, s.fillOpacity * op) };
			var ls = function (coords) { var l = new H.geo.LineString(); coords.forEach(function (c) { l.pushPoint({ lat: c[1], lng: c[0] }); }); return l; };
			// rings -> H.geo.Polygon (exterior + holes)
			var poly = function (rings) { return new H.geo.Polygon(ls(rings[0]), rings.slice(1).map(ls)); };
			var add = function (obj) { obj.setData(f); g.addObject(obj); };
			var z = layer.heightFor(f);
			// extruded polygons (HERE 3.1+ HARP engine: extrusion / elevation in metres, max 2047)
			var ext = function (o) { if (z && z.height > 0) { o.extrusion = Math.min(2047, z.height); o.elevation = Math.min(2047, z.base); } return o; };
			var point = function (c) {
				if (z && z.height > 0) {
					add(new H.map.Polygon(poly([mxn.geo.circle(c[1], c[0], z.radius || 30, 24)]), ext({ style: style })));
					return;
				}
				var size = s.size || 12, key = [s.symbol, s.selected ? s.color : s.fillColor, size].join('|');
				icons[key] = icons[key] || new H.map.Icon(mxn.symbols.svg(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size), { anchor: { x: size / 2, y: size / 2 } });
				add(new H.map.Marker({ lat: c[1], lng: c[0] }, { icon: icons[key] }));
			};
			switch (f.geometry.type) {
				case 'Point': point(f.geometry.coordinates); break;
				case 'MultiPoint': f.geometry.coordinates.forEach(point); break;
				case 'LineString': add(new H.map.Polyline(ls(f.geometry.coordinates), { style: style })); break;
				case 'MultiLineString': f.geometry.coordinates.forEach(function (c) { add(new H.map.Polyline(ls(c), { style: style })); }); break;
				case 'Polygon': add(new H.map.Polygon(poly(f.geometry.coordinates), ext({ style: style }))); break;
				case 'MultiPolygon': f.geometry.coordinates.forEach(function (p) { add(new H.map.Polygon(poly(p), ext({ style: style }))); }); break;
			}
			if (label && H.map.DomMarker) {
				var c = mxn.geo.center(f.geometry);
				var div = '<div style="transform:translate(-50%,-130%);white-space:nowrap;font:600 ' + (layer.label.size || 12) + 'px system-ui;color:' + (layer.label.color || '#1f2937') +
					';text-shadow:0 0 3px #fff,0 0 3px #fff">' + mxn.util.escapeHTML(label) + '</div>';
				g.addObject(new H.map.DomMarker({ lat: c[1], lng: c[0] }, { icon: new H.map.DomIcon(div) }));
			}
		});
		g.setVisibility(layer.visible && layer.inZoomRange());
		return g;
	},

	dataVisible: function (layer, on) { if (layer.handle && layer.handle.setVisibility) { layer.handle.setVisibility(on); } },
	dataOpacity: function (layer) { layer.redraw(); },
	dataRemove: function (layer) { if (layer.handle) { this.maps[this.api].removeObject(layer.handle); } layer.handle = null; }
}
});

})();
