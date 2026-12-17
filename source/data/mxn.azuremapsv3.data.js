/*
 * mxn data layers on Azure Maps v3: one DataSource per mxn.DataLayer with Polygon, Line, Bubble (points) and Symbol
 * (labels) layers driven by per-feature properties computed from the mxn layer state.
 * Status: written against the v3 API reference; not exercised by the automated tests (needs a key).
 */
(function () {

function props(layer, f) {
	var s = layer.styleFor(f);
	var p = mxn.util.merge({}, f.properties);
	p._c = s.selected ? s.color : s.color; p._f = s.selected ? s.color : s.fillColor;
	p._fo = s.fillOpacity * layer.opacity; p._o = s.opacity * layer.opacity; p._w = s.width; p._r = (s.size || 12) / 2;
	p._id = f.__mxnId;
	var label = layer.labelFor(f);
	if (label) { p._label = label; }
	return p;
}

mxn.register('azuremapsv3', {
Mapstraction: {

	dataDraw: function (layer) {
		var map = this.maps[this.api], me = this;
		var feats = layer.visibleFeatures().map(function (f) {
			var p = props(layer, f), g = f.geometry, z = layer.heightFor(f);
			if (z && z.height > 0) {
				p._h = z.base + z.height; p._b = z.base;
				if (g.type === 'Point') { g = { type: 'Polygon', coordinates: [mxn.geo.circle(g.coordinates[1], g.coordinates[0], z.radius || 30, 24)] }; }
			}
			return new atlas.data.Feature(g, p);
		});
		var h = layer.handle;
		var make = function () {
			if (!h) {
				h = { source: new atlas.source.DataSource() };
				map.sources.add(h.source);
				h.layers = [
					new atlas.layer.PolygonLayer(h.source, null, { fillColor: ['get', '_f'], fillOpacity: ['get', '_fo'], filter: ['!', ['has', '_h']] }),
					// extruded polygons and columns (style.height / layer.extrude); seen in 3D when the map is pitched
					new atlas.layer.PolygonExtrusionLayer(h.source, null, { fillColor: ['get', '_f'], fillOpacity: 0.85, height: ['get', '_h'], base: ['get', '_b'], filter: ['has', '_h'] }),
					new atlas.layer.LineLayer(h.source, null, { strokeColor: ['get', '_c'], strokeWidth: ['get', '_w'], strokeOpacity: ['get', '_o'] }),
					new atlas.layer.BubbleLayer(h.source, null, { color: ['get', '_f'], radius: ['get', '_r'], strokeColor: '#ffffff', strokeWidth: 1.5,
						filter: ['==', ['geometry-type'], 'Point'] }),
					new atlas.layer.SymbolLayer(h.source, null, { iconOptions: { image: 'none' }, textOptions: { textField: ['get', '_label'], offset: [0, -1.2],
						color: (layer.label && layer.label.color) || '#1f2937', haloColor: '#ffffff', haloWidth: 1.5 } })
				];
				map.layers.add(h.layers);
				map.events.add('click', h.layers.slice(0, 4), function (e) {
					var sf = e.shapes && e.shapes[0];
					var id = sf && (sf.getProperties ? sf.getProperties()._id : sf.properties && sf.properties._id);
					var f = layer.features.features.filter(function (x) { return x.__mxnId === id; })[0];
					if (f) {
						var at = new mxn.LatLonPoint(e.position[1], e.position[0]);
						var popup = layer.popupFor(f);
						if (popup) { me.openBubble(at, popup); }
						layer._clicked(f, at);
					}
				});
			}
			h.source.clear();
			h.source.add(feats);
			var on = layer.visible && layer.inZoomRange();
			h.layers.forEach(function (l) { l.setOptions({ visible: on }); });
			layer.handle = h;
		};
		if (this.loaded[this.api]) { make(); } else { this.onload[this.api].push(make); }
		layer.handle = h || { pending: true };
		return h || layer.handle;
	},

	dataVisible: function (layer, on) { var h = layer.handle; if (h && h.layers) { h.layers.forEach(function (l) { l.setOptions({ visible: on }); }); } },
	dataOpacity: function (layer) { layer.redraw(); },
	dataRemove: function (layer) {
		var h = layer.handle, map = this.maps[this.api];
		if (h && h.layers) { map.layers.remove(h.layers); map.sources.remove(h.source); }
		layer.handle = null;
	}
}
});

})();
