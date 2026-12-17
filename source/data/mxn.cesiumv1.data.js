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
					opts.position = opts.position || Cesium.Cartesian3.fromDegrees(center[0], center[1], z ? z.base + z.height + 5 : 0);
					opts.label = { text: label, font: '600 ' + (layer.label.size || 12) + 'px system-ui', fillColor: color(layer.label.color || '#1f2937'),
						outlineColor: color(layer.label.halo || '#ffffff'), outlineWidth: 3, style: Cesium.LabelStyle.FILL_AND_OUTLINE,
						verticalOrigin: Cesium.VerticalOrigin.BOTTOM, pixelOffset: new Cesium.Cartesian2(0, -12) };
				}
				var e = ds.entities.add(opts);
				e.mxnFeature = f; e.mxnLayer = layer;
			};
			var z = layer.heightFor(f);
			var mdl = layer.modelFor(f);
			var point = function (c) {
				var size = s.size || 12, fill = s.selected ? s.color : s.fillColor;
				if (mdl && mdl.url) {
					// a glTF object (layer.setModel); its heading follows mxn's convention (degrees clockwise from north)
					var mp = Cesium.Cartesian3.fromDegrees(c[0], c[1], mdl.altitude || 0);
					add({ position: mp, orientation: mxn.cesium3D ? mxn.cesium3D.orient(mp, mdl.heading, 0, 0) : undefined,
						model: { uri: mdl.url, scale: mdl.scale || 1, minimumPixelSize: s.minimumPixelSize || 0,
							heightReference: mdl.altitude ? Cesium.HeightReference.RELATIVE_TO_GROUND : Cesium.HeightReference.CLAMP_TO_GROUND,
							silhouetteColor: s.selected ? color(s.color) : undefined, silhouetteSize: s.selected ? 2 : 0 } }, c);
					var ent = ds.entities.values[ds.entities.values.length - 1];
					if (mdl.size && mxn.gltfSize) { mxn.gltfSize(mdl.url).then(function (d) { ent.model.scale = mdl.size / (d.y || 1); })['catch'](function () { }); }
					return;
				}
				if (z && z.height > 0) {
					// 3D symbols: cylinder / cone / column (default), sphere, cube -- standing on the ground, z.height tall
					var r = z.radius || 30, hgt = z.height, shape = z.symbol || 'cylinder', mat = color(fill, Math.max(0.75, s.fillOpacity) * op);
					var o3 = { position: Cesium.Cartesian3.fromDegrees(c[0], c[1], z.base + hgt / 2) };
					if (shape === 'sphere') { o3.position = Cesium.Cartesian3.fromDegrees(c[0], c[1], z.base + hgt); o3.ellipsoid = { radii: new Cesium.Cartesian3(r, r, r), material: mat }; }
					else if (shape === 'cube') { o3.box = { dimensions: new Cesium.Cartesian3(r * 2, r * 2, hgt), material: mat, outline: true, outlineColor: color(s.color, op) }; }
					else { o3.cylinder = { length: hgt, topRadius: shape === 'cone' ? 0 : r, bottomRadius: r, material: mat }; }
					add(o3, c);
					return;
				}
				var alt = c.length > 2 && layer.style.elevation === 'absolute' ? c[2] : 0;
				add({ position: Cesium.Cartesian3.fromDegrees(c[0], c[1], alt), billboard: { image: mxn.symbols.dataUrl(s.symbol || 'circle', fill, size * 2, '#ffffff', 3),
					width: size, height: size, color: new Cesium.Color(1, 1, 1, op), heightReference: alt ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
					disableDepthTestDistance: Number.POSITIVE_INFINITY } }, c);
			};
			var line = function (coords) {
				// lines with altitudes (z) are drawn in the air when style.elevation is 'absolute' (flight paths, cables); others drape on the ground
				var air = layer.style.elevation === 'absolute' && coords[0].length > 2;
				var pos = air ? Cesium.Cartesian3.fromDegreesArrayHeights([].concat.apply([], coords.map(function (c) { return [c[0], c[1], c[2] || 0]; }))) : Cesium.Cartesian3.fromDegreesArray(flat(coords));
				add({ polyline: { positions: pos, width: s.width, material: color(s.color, s.opacity * op), clampToGround: !air } }, coords[Math.floor(coords.length / 2)]);
			};
			var poly = function (rings) {
				var hier = new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(flat(rings[0])),
					rings.slice(1).map(function (r) { return new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(flat(r))); }));
				var pg = { hierarchy: hier, material: color(s.fillColor, (z ? Math.max(0.8, s.fillOpacity) : s.fillOpacity) * op) };
				if (z) { pg.height = z.base; pg.extrudedHeight = z.base + z.height; pg.outline = true; pg.outlineColor = color(s.color, s.opacity * op); }
				var e = { polygon: pg };
				if (!z) { e.polyline = { positions: Cesium.Cartesian3.fromDegreesArray(flat(rings[0])), width: s.width, material: color(s.color, s.opacity * op), clampToGround: true }; }
				add(e, mxn.geo.center({ type: 'Polygon', coordinates: rings }));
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
