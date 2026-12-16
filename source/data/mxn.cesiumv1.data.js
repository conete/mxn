/*
 * mxn data layers on CesiumJS: one CustomDataSource per mxn.DataLayer (entities: billboard symbols, polylines,
 * polygons, labels), so selection/classes/labels/opacity follow the mxn layer state.
 */
(function () {

function color(c, a) { var p = mxn.util.parseColor(c, a); return new Cesium.Color(p.r / 255, p.g / 255, p.b / 255, p.a); }
function flat(coords) { var out = []; coords.forEach(function (c) { out.push(c[0], c[1]); }); return out; }

mxn.register('cesiumv1', {
Mapstraction: {

	dataDraw: function (layer) {
		var v = this.maps[this.api];
		var ds = layer.handle;
		if (!ds) {
			ds = new Cesium.CustomDataSource('mxn-' + layer.id);
			ds.mxnLayer = layer;
			v.dataSources.add(ds);
			if (!this.cesiumDataClick) {
				this.cesiumDataClick = true;
				var me = this;
				new Cesium.ScreenSpaceEventHandler(v.scene.canvas).setInputAction(function (click) {
					var picked = v.scene.pick(click.position);
					var e = picked && picked.id;
					if (e && e.mxnFeature && e.mxnLayer) {
						var c = mxn.geo.center(e.mxnFeature.geometry);
						e.mxnLayer._clicked(e.mxnFeature, new mxn.LatLonPoint(c[1], c[0]));
					}
				}, Cesium.ScreenSpaceEventType.LEFT_CLICK);
			}
		}
		ds.entities.suspendEvents();
		ds.entities.removeAll();
		layer.visibleFeatures().forEach(function (f) {
			var s = layer.styleFor(f), g = f.geometry, op = layer.opacity;
			var popup = layer.popupFor(f), label = layer.labelFor(f);
			var add = function (opts, center) {
				opts.description = popup || undefined;
				if (label && center) {
					opts.position = opts.position || Cesium.Cartesian3.fromDegrees(center[0], center[1]);
					opts.label = { text: label, font: '600 ' + (layer.label.size || 12) + 'px system-ui', fillColor: color(layer.label.color || '#1f2937'),
						outlineColor: color(layer.label.halo || '#ffffff'), outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
						verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -12) };
				}
				var e = ds.entities.add(opts);
				e.mxnFeature = f; e.mxnLayer = layer;
			};
			var point = function (c) {
				var size = s.size || 12;
				add({ position: Cesium.Cartesian3.fromDegrees(c[0], c[1]), billboard: { image: mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size * 2, '#ffffff', 3),
					width: size, height: size, color: new Cesium.Color(1, 1, 1, op) } }, c);
			};
			var line = function (coords) { add({ polyline: { positions: Cesium.Cartesian3.fromDegreesArray(flat(coords)), width: s.width, material: color(s.color, s.opacity * op) } }, coords[Math.floor(coords.length / 2)]); };
			var poly = function (rings) {
				add({ polygon: { hierarchy: Cesium.Cartesian3.fromDegreesArray(flat(rings[0])), material: color(s.fillColor, s.fillOpacity * op), height: 0 },
					polyline: { positions: Cesium.Cartesian3.fromDegreesArray(flat(rings[0])), width: s.width, material: color(s.color, s.opacity * op) } }, mxn.geo.center({ type: 'Polygon', coordinates: rings }));
			};
			switch (g.type) {
				case 'Point': point(g.coordinates); break;
				case 'MultiPoint': g.coordinates.forEach(point); break;
				case 'LineString': line(g.coordinates); break;
				case 'MultiLineString': g.coordinates.forEach(line); break;
				case 'Polygon': poly(g.coordinates); break;
				case 'MultiPolygon': g.coordinates.forEach(poly); break;
			}
		});
		ds.entities.resumeEvents();
		ds.show = layer.visible && layer.inZoomRange();
		return ds;
	},

	dataVisible: function (layer, on) { if (layer.handle) { layer.handle.show = on; } else if (layer.tileMap) { layer.tileMap.prop_tilemap.show = on; } },
	dataOpacity: function (layer) { layer.redraw(); },
	dataRemove: function (layer) { if (layer.handle) { this.maps[this.api].dataSources.remove(layer.handle, true); } layer.handle = null; },

	dataNative: function (layer) {
		var o = layer.options, v = this.maps[this.api];
		if (layer.type === 'kml') { var k = Cesium.KmlDataSource.load(o.url, { camera: v.scene.camera, canvas: v.scene.canvas }); v.dataSources.add(k); return k; }
		if (layer.type === 'wms') {
			var l = v.imageryLayers.addImageryProvider(new Cesium.WebMapServiceImageryProvider({ url: o.url, layers: o.layers || o.layer || '', parameters: mxn.util.merge({ transparent: o.transparent !== false, format: o.format || 'image/png', styles: o.styles || '' }, o.params || {}) }));
			l.alpha = layer.opacity;
			return l;
		}
		return undefined;
	}
}
});

})();
