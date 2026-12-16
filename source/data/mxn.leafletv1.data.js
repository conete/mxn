/*
 * mxn data layers on Leaflet (1.x / 2.x): one L.GeoJSON layer per mxn.DataLayer.
 * Points use SVG DivIcons (circle, square, triangle, star ...), labels are permanent tooltips.
 * Esri Leaflet (when loaded) draws ArcGIS feature/map services natively -- the 'esrileaflet' provider.
 */
(function () {

function ensureCss() {
	if (document.getElementById('mxn-leaflet-data-css')) { return; }
	var st = document.createElement('style');
	st.id = 'mxn-leaflet-data-css';
	st.textContent = '.mxn-sym{background:none;border:0}.mxn-label{background:transparent;border:0;box-shadow:none;font-weight:600;padding:0}' +
		'.mxn-label:before{display:none}';
	document.head.appendChild(st);
}

mxn.register('leafletv1', {
Mapstraction: {

	dataDraw: function (layer) {
		ensureCss();
		var map = this.maps[this.api];
		if (layer.handle) { map.removeLayer(layer.handle); }
		var style = function (f) {
			var s = layer.styleFor(f);
			return { color: s.color, weight: s.width, opacity: s.opacity * layer.opacity, fillColor: s.fillColor,
				fillOpacity: s.fillOpacity * layer.opacity, dashArray: s.dash || null };
		};
		var g = mxn.leafletCompat.geoJSON({ type: 'FeatureCollection', features: layer.visibleFeatures() }, {
			style: style,
			pointToLayer: function (f, ll) {
				var s = layer.styleFor(f), size = s.size || 12;
				var icon = new L.DivIcon({ className: 'mxn-sym', html: mxn.symbols.svg(s.symbol || 'circle', s.selected ? s.color : s.fillColor, size, s.selected ? '#003b46' : '#ffffff'),
					iconSize: [size, size], iconAnchor: s.symbol === 'pin' ? [size * 0.31, size] : [size / 2, size / 2] });
				return new L.Marker(ll, { icon: icon, opacity: layer.opacity });
			},
			onEachFeature: function (f, l) {
				var popup = layer.popupFor(f);
				if (popup) { l.bindPopup(popup); }
				var label = layer.labelFor(f);
				if (label && l.bindTooltip) {
					var lb = layer.label;
					l.bindTooltip('<span style="font-size:' + (lb.size || 12) + 'px;color:' + (lb.color || '#1f2937') + ';text-shadow:0 0 3px ' + (lb.halo || '#fff') + ',0 0 3px ' + (lb.halo || '#fff') + '">' + mxn.util.escapeHTML(label) + '</span>',
						{ permanent: true, direction: f.geometry.type === 'Point' ? 'top' : 'center', className: 'mxn-label', offset: [0, f.geometry.type === 'Point' ? -6 : 0] });
				}
				l.on('click', function (e) { layer._clicked(f, new mxn.LatLonPoint(e.latlng.lat, e.latlng.lng)); });
				// edited with the Leaflet-Geoman toolbar: geometry back into the mxn feature
				l.on('pm:edit pm:dragend', function () { layer._geometryEdited(f, l.toGeoJSON().geometry); });
				l.on('pm:remove', function () { layer.deleteFeature(f); });
			}
		});
		if (layer.visible && layer.inZoomRange()) { g.addTo(map); }
		return g;
	},

	/** the Leaflet-Geoman toolbar (MIT, loaded on demand) on this layer: draw, move, edit vertices, delete */
	dataEditWidget: function (layer, on, opts) {
		var map = this.maps[this.api];
		if (!on) {
			if (map.pm) { map.pm.removeControls(); map.pm.disableGlobalEditMode(); map.pm.disableGlobalDragMode(); map.pm.disableGlobalRemovalMode(); }
			if (layer._pmCreate) { map.off('pm:create', layer._pmCreate); layer._pmCreate = null; }
			return true;
		}
		if (L.version && !/^1\./.test(L.version)) { return false; }   // Geoman needs Leaflet 1.x
		var base = (mxn.config.geomanBase || 'https://cdn.jsdelivr.net/npm/@geoman-io/leaflet-geoman-free@2.20.9/dist/');
		mxn.util.loadStyle(base + 'leaflet-geoman.css');
		var ready = map.pm ? Promise.resolve() : mxn.util.loadScript(base + 'leaflet-geoman.min.js').then(function () { if (!map.pm && L.PM) { L.PM.reInitLayer(map); } });
		return ready.then(function () {
			var g = opts.geometry || 'all';
			map.pm.addControls({ position: 'topleft', drawCircle: false, drawCircleMarker: false, drawText: false, drawRectangle: false, cutPolygon: false, rotateMode: false,
				drawMarker: g === 'all' || g === 'point', drawPolyline: g === 'all' || g === 'line', drawPolygon: g === 'all' || g === 'polygon' });
			layer._pmCreate = function (e) {
				var gj = e.layer.toGeoJSON();
				map.removeLayer(e.layer);
				layer.addFeature(gj, mxn.util.merge({}, opts.properties || {}));
			};
			map.on('pm:create', layer._pmCreate);
			return true;
		});
	},

	dataVisible: function (layer, on) {
		var map = this.maps[this.api];
		var h = layer.handle || (layer.tileMap && layer.tileMap.prop_tilemap);
		if (!h) { return; }
		if (on && !map.hasLayer(h)) { map.addLayer(h); }
		if (!on && map.hasLayer(h)) { map.removeLayer(h); }
	},

	dataOpacity: function (layer, op) {
		if (layer.native && layer.handle && layer.handle.setOpacity) { layer.handle.setOpacity(op); return; }
		layer.redraw();
	},

	dataRemove: function (layer) {
		if (layer.handle) { this.maps[this.api].removeLayer(layer.handle); }
		layer.handle = null;
	},

	/** server-rendered sources Leaflet can draw itself: WMS, and ArcGIS services through Esri Leaflet */
	dataNative: function (layer) {
		var o = layer.options, map = this.maps[this.api];
		if (layer.type === 'wms') {
			var WMS = mxn.leafletCompat.wms();
			var h = new WMS(o.url, mxn.util.merge({ layers: o.layers || o.layer || '', styles: o.styles || '', format: o.format || 'image/png', transparent: o.transparent !== false,
				version: o.version || '1.1.1', opacity: layer.opacity, attribution: o.attribution || '' }, o.params || {}));
			h.addTo(map);
			return h;
		}
		if (layer.type === 'mapservice' && typeof L.esri !== 'undefined') {
			// server-rendered ArcGIS map service through Esri Leaflet (feature services load as GeoJSON via the REST API)
			var d = L.esri.dynamicMapLayer({ url: o.url, opacity: layer.opacity });
			d.addTo(map);
			return d;
		}
		return undefined;
	}
	// no dataHeatmap: Leaflet needs a plugin for heat maps, mxn uses its generic density grid
}
});

})();
