/*
 * mxn commands on MapLibre / Mapbox GL / MapTiler / TomTom: rotation, pitch / 3D (fill-extrusion buildings when the
 * style has them), named styles, controls, pointer events, canvas export, Mapbox/MapTiler geocoding.
 */
(function () {

mxn.register('maplibrev5', {
Mapstraction: {

	getBearing: function () { return Math.round(((this.maps[this.api].getBearing() % 360) + 360) % 360); },
	setBearing: function (deg) { this.maps[this.api].rotateTo(deg > 180 ? deg - 360 : deg, { duration: 300 }); return true; },
	getPitch: function () { return Math.round(this.maps[this.api].getPitch()); },
	setPitch: function (deg) { this.maps[this.api].easeTo({ pitch: Math.max(0, Math.min(85, deg)), duration: 300 }); return true; },

	flyTo: function (lat, lon, zoom) {
		this.maps[this.api].flyTo({ center: [lon, lat], zoom: Math.max(0, zoom - mxn.glUtil.ZOOM_OFFSET), speed: 1.6 });
		return true;
	},

	set3D: function (on) {
		var map = this.maps[this.api];
		map.easeTo({ pitch: on ? 60 : 0, bearing: on ? map.getBearing() || -20 : 0, duration: 600 });
		var style = map.getStyle();
		var hasBuildings = style && style.sources && Object.keys(style.sources).some(function (k) { return style.sources[k].type === 'vector'; });
		if (on && hasBuildings && !map.getLayer('mxn-3d-buildings')) {
			var src = Object.keys(style.sources).filter(function (k) { return style.sources[k].type === 'vector'; })[0];
			try {
				map.addLayer({ id: 'mxn-3d-buildings', source: src, 'source-layer': 'building', type: 'fill-extrusion', minzoom: 14,
					paint: { 'fill-extrusion-color': '#c8c2b8', 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 10],
						'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0], 'fill-extrusion-opacity': 0.85 } });
			} catch (e) { /* style has no building layer */ }
		}
		if (!on && map.getLayer('mxn-3d-buildings')) { map.removeLayer('mxn-3d-buildings'); }
		return true;
	},

	setBasemapNamed: function (name) {
		var style = mxn.glUtil.styleFor(this.glKind, name);
		if (!style) { return false; }
		this.maps[this.api].setStyle(style);
		this.currentMap.name = name;
		return true;
	},

	basemapNames: function () {
		var r = mxn.libs.loaded[this.api];
		return ((r && r.provider.basemaps) || []).slice();
	},

	setControlVisible: function (name, on) {
		var gl = this.gl, map = this.maps[this.api];
		var make = {
			compass: function () { return new gl.NavigationControl({ showZoom: false, visualizePitch: true }); },
			fullscreen: function () { return gl.FullscreenControl ? new gl.FullscreenControl() : null; },
			locate: function () { return gl.GeolocateControl ? new gl.GeolocateControl({ trackUserLocation: false }) : null; },
			attribution: function () { return new gl.AttributionControl({ compact: true }); },
			pitch: function () { return new gl.NavigationControl({ showZoom: false, showCompass: true, visualizePitch: true }); }
		}[name];
		if (!make) { return false; }
		if (on && !this.controls[name]) { this.controls[name] = make(); if (this.controls[name]) { map.addControl(this.controls[name], 'top-right'); } }
		if (!on && this.controls[name]) { map.removeControl(this.controls[name]); this.controls[name] = null; }
		return true;
	},

	controlNames: function () { return ['zoom', 'scale', 'layers', 'compass', 'fullscreen', 'locate', 'attribution', 'pitch']; },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		var h = function (e) {
			if (type === 'dblclick') { e.preventDefault(); }
			fn({ lat: e.lngLat.lat, lon: e.lngLat.lng, x: e.point.x, y: e.point.y });
		};
		if (type === 'dblclick') { map.doubleClickZoom.disable(); }
		map.on(ev, h);
		return function () { map.off(ev, h); if (type === 'dblclick') { map.doubleClickZoom.enable(); } };
	},

	exportImage: function () {
		var map = this.maps[this.api];
		return new Promise(function (resolve) {
			map.once('render', function () { resolve(map.getCanvas().toDataURL('image/png')); });
			map.triggerRepaint();
		});
	},

	pixelToLatLon: function (x, y) {
		var ll = this.maps[this.api].unproject([x, y]);
		return { lat: ll.lat, lon: ll.lng };
	},

	geocodeNative: function (text) {
		var kind = this.glKind, q = encodeURIComponent(text);
		if (kind === 'mapbox') {
			return fetch('https://api.mapbox.com/search/geocode/v6/forward?limit=5&q=' + q + '&access_token=' + mxn.keys.get('mapbox'))
				.then(function (r) { return r.json(); })
				.then(function (j) { return (j.features || []).map(function (f) { return { label: f.properties.full_address || f.properties.name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], bbox: f.properties.bbox ? [f.properties.bbox[1], f.properties.bbox[3], f.properties.bbox[0], f.properties.bbox[2]] : null }; }); });
		}
		if (kind === 'maptiler') {
			return fetch('https://api.maptiler.com/geocoding/' + q + '.json?limit=5&key=' + mxn.keys.get('maptiler'))
				.then(function (r) { return r.json(); })
				.then(function (j) { return (j.features || []).map(function (f) { return { label: f.place_name, lat: f.center[1], lon: f.center[0], bbox: f.bbox ? [f.bbox[1], f.bbox[3], f.bbox[0], f.bbox[2]] : null }; }); });
		}
		return null; // maplibre / protomaps: open data -> Nominatim in the generic module
	}
}
});

})();
