/*
 * mxn data layers on OpenLayers 6-10: one ol.layer.Vector per mxn.DataLayer with a style function that
 * reads the mxn layer state (classes, selection, labels), native ol.layer.Heatmap, WMS image layers and KML.
 */
(function () {

var iconCache = {};

function olStyle(layer, f, olf) {
	var s = layer.styleFor(f);
	var op = layer.opacity;
	var stroke = mxn.util.parseColor(s.color, s.opacity * op);
	var fill = mxn.util.parseColor(s.fillColor, s.fillOpacity * op);
	var label = layer.labelFor(f);
	var opts = {};
	var t = f.geometry.type;
	if (t === 'Point' || t === 'MultiPoint') {
		var size = s.size || 12;
		var key = [s.symbol, s.selected ? s.color : s.fillColor, size, s.selected].join('|');
		if (!iconCache[key]) {
			iconCache[key] = new ol.style.Icon({ src: mxn.symbols.dataUrl(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size, s.selected ? '#003b46' : '#ffffff'),
				anchor: s.symbol === 'pin' ? [0.5, 1] : [0.5, 0.5], opacity: op });
		}
		opts.image = iconCache[key];
	}
	else {
		opts.stroke = new ol.style.Stroke({ color: stroke.rgba, width: s.width, lineDash: s.dash ? String(s.dash).split(/[ ,]+/).map(Number) : undefined });
		opts.fill = new ol.style.Fill({ color: fill.rgba });
	}
	if (label) {
		var lb = layer.label;
		opts.text = new ol.style.Text({ text: label, font: '600 ' + (lb.size || 12) + 'px system-ui,sans-serif', offsetY: t === 'Point' ? -((s.size || 12) / 2 + 8) : 0,
			fill: new ol.style.Fill({ color: lb.color || '#1f2937' }), stroke: new ol.style.Stroke({ color: lb.halo || '#ffffff', width: 3 }), overflow: true });
	}
	opts.zIndex = s.selected ? 10 : 0;
	return new ol.style.Style(opts);
}

mxn.register('openlayersv10', {
Mapstraction: {

	/** OpenLayers' own editing interactions on this layer: drag points / vertices (Modify), drag whole features (Translate, Alt) */
	dataEditWidget: function (layer, on) {
		var map = this.maps[this.api];
		if (layer._olEdit) { layer._olEdit.forEach(function (i) { map.removeInteraction(i); }); layer._olEdit = null; }
		if (!on) { return true; }
		if (!layer.handle) { return false; }
		var src = layer.handle.getSource(), fmt = new ol.format.GeoJSON();
		var back = function (e) {
			e.features.forEach(function (of) {
				if (of.mxnFeature) { layer._geometryEdited(of.mxnFeature, fmt.writeGeometryObject(of.getGeometry(), { featureProjection: 'EPSG:3857' })); }
			});
		};
		var modify = new ol.interaction.Modify({ source: src });
		modify.on('modifyend', back);
		var translate = new ol.interaction.Translate({ layers: [layer.handle], condition: ol.events.condition.altKeyOnly });
		translate.on('translateend', back);
		layer._olEdit = [modify, translate, new ol.interaction.Snap({ source: src })];
		layer._olEdit.forEach(function (i) { map.addInteraction(i); });
		return true;
	},

	dataDraw: function (layer) {
		var map = this.maps[this.api];
		var fmt = new ol.format.GeoJSON();
		var olFeatures = layer.visibleFeatures().map(function (f) {
			var of = fmt.readFeature(f, { featureProjection: 'EPSG:3857' });
			of.mxnFeature = f;
			return of;
		});
		var h = layer.handle;
		if (!h) {
			var src = new ol.source.Vector();
			h = new ol.layer.Vector({ source: src, zIndex: 500, style: function (of) { return olStyle(layer, of.mxnFeature, of); } });
			h.mxnLayer = layer;
			map.addLayer(h);
			if (!this.olDataClick) {
				var me = this;
				this.olDataClick = map.on('singleclick', function (evt) {
					map.forEachFeatureAtPixel(evt.pixel, function (of, l) {
						if (l && l.mxnLayer && of.mxnFeature) {
							var lyr = l.mxnLayer, f = of.mxnFeature;
							var ll = ol.proj.toLonLat(evt.coordinate);
							var popup = lyr.popupFor(f);
							if (popup) { me.openBubble(new mxn.LatLonPoint(ll[1], ll[0]), popup); }
							lyr._clicked(f, new mxn.LatLonPoint(ll[1], ll[0]));
							return true;
						}
					});
				});
			}
		}
		h.getSource().clear(true);
		h.getSource().addFeatures(olFeatures);
		h.setVisible(layer.visible && layer.inZoomRange());
		return h;
	},

	dataVisible: function (layer, on) {
		var h = layer.handle || (layer.tileMap && layer.tileMap.prop_tilemap);
		if (h && h.setVisible) { h.setVisible(on); }
	},

	dataOpacity: function (layer, op) {
		if (layer.native && layer.handle) { layer.handle.setOpacity(op); return; }
		iconCache = {};
		if (layer.handle) { layer.handle.changed(); }
	},

	dataRemove: function (layer) {
		if (layer.handle) { this.maps[this.api].removeLayer(layer.handle); }
		layer.handle = null;
	},

	dataNative: function (layer) {
		var o = layer.options, map = this.maps[this.api];
		var h;
		if (layer.type === 'wms') {
			h = new ol.layer.Image({ opacity: layer.opacity, source: new ol.source.ImageWMS({ url: o.url, params: mxn.util.merge({ LAYERS: o.layers || o.layer || '', STYLES: o.styles || '', FORMAT: o.format || 'image/png', TRANSPARENT: o.transparent !== false,
				VERSION: o.version || '1.3.0' }, o.params || {}), crossOrigin: 'anonymous', attributions: o.attribution || undefined }) });
		}
		else if (layer.type === 'kml' || layer.type === 'gpx') {
			h = new ol.layer.Vector({ opacity: layer.opacity, source: new ol.source.Vector({ url: o.url, format: layer.type === 'kml' ? new ol.format.KML() : new ol.format.GPX() }) });
		}
		else {
			return undefined;
		}
		h.setZIndex(400);
		map.addLayer(h);
		return h;
	},

	dataNativeZoomTo: function (layer) {
		var h = layer.handle, map = this.maps[this.api];
		if (h && h.getSource && h.getSource().getExtent) {
			var ext = h.getSource().getExtent();
			if (ext && isFinite(ext[0])) { map.getView().fit(ext, { padding: [30, 30, 30, 30] }); }
		}
	},

	dataHeatmap: function (layer, pts, opts) {
		var map = this.maps[this.api];
		var fmt = new ol.format.GeoJSON();
		var max = 1;
		if (opts.field) { pts.forEach(function (f) { max = Math.max(max, Number(f.properties[opts.field]) || 0); }); }
		var src = new ol.source.Vector({ features: pts.map(function (f) {
			var of = fmt.readFeature(f, { featureProjection: 'EPSG:3857' });
			of.set('w', opts.field ? (Number(f.properties[opts.field]) || 0) / max : 1);
			return of;
		}) });
		var h = new ol.layer.Heatmap({ source: src, radius: opts.radius, blur: opts.radius * 1.2, weight: 'w',
			gradient: mxn.ramps.sequential(opts.from, opts.to, opts.stops), zIndex: 450 });
		map.addLayer(h);
		return { remove: function () { map.removeLayer(h); }, native: h };
	}
}
});

})();
