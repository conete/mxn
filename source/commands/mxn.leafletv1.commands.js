/*
 * mxn commands on Leaflet: pointer events for drawing, offline basemap, MapQuest.js basemaps, extra controls.
 * Leaflet has no rotation/tilt (core library), so rotateTo / setPitch report "unsupported".
 */
(function () {

mxn.register('leafletv1', {
Mapstraction: {

	setPopupsEnabled: function (on) {
		var m = this.maps[this.api];
		if (!on) {
			m.closePopup();
			if (!this._lfMute) { this._lfMute = function (e) { m.closePopup(e.popup); }; m.on('popupopen', this._lfMute); }
		}
		else if (this._lfMute) { m.off('popupopen', this._lfMute); this._lfMute = null; }
	},
	latLonToPixel: function (lat, lon) { var p = this.maps[this.api].latLngToContainerPoint([lat, lon]); return { x: p.x, y: p.y }; },
	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		var h = function (e) {
			if (e.originalEvent && type === 'dblclick') { L.DomEvent.stop(e.originalEvent); }
			fn({ lat: e.latlng.lat, lon: e.latlng.lng, x: e.containerPoint && e.containerPoint.x, y: e.containerPoint && e.containerPoint.y });
		};
		if (type === 'dblclick') { map.doubleClickZoom.disable(); }
		map.on(ev, h);
		return function () {
			map.off(ev, h);
			if (type === 'dblclick') { map.doubleClickZoom.enable(); }
		};
	},

	setBasemapNamed: function (name) {
		var map = this.maps[this.api];
		if (name === 'offline') {
			if (this.currentMap.baselayer) { map.removeLayer(this.currentMap.baselayer.tileMap.prop_tilemap); }
			if (this.currentMap.native) { map.removeLayer(this.currentMap.native); this.currentMap.native = null; }
			if (!this.getDataLayer('mxn-offline-basemap')) {
				var bg = this.addData({ id: 'mxn-offline-basemap', name: 'Offline basemap (Natural Earth)', type: 'geojson', internal: true, popup: false,
					url: mxn.config.offlineBasemap || (mxn.config.base + '../examples/data/world-countries.geojson'),
					style: { color: '#9a8f7d', width: 0.6, fillColor: '#f4f1ea', fillOpacity: 1 } });
				bg.ready.then(function () { if (bg.handle && bg.handle.bringToBack) { bg.handle.bringToBack(); } });
				map.getContainer().style.background = '#cfe3f3';
			}
			this.currentMap.type = 'offline';
			return true;
		}
		var bgl = this.getDataLayer && this.getDataLayer('mxn-offline-basemap');
		if (bgl) { bgl.remove(); map.getContainer().style.background = ''; }
		if (this.api === 'esrileaflet') {
			// Esri Leaflet: the canonical names map to Esri's own tile services
			var esri = { streets: 'esri-streets', satellite: 'satellite', imagery: 'satellite', topo: 'esri-topo', light: 'esri-light', dark: 'esri-dark', oceans: 'oceans', terrain: 'terrain' }[name] || name;
			var path = mxn.Basemaps.raster[esri];
			if (!path || !/Esri/.test(path)) { return false; }
			this.addTileMap(path, { addControl: true });
			this.setMapType(path);
			return true;
		}
		if (/^mapquest-/.test(name) && L.mapquest) {
			var t = name.replace('mapquest-', '');
			if (this.currentMap.baselayer) { map.removeLayer(this.currentMap.baselayer.tileMap.prop_tilemap); }
			if (this.currentMap.native) { map.removeLayer(this.currentMap.native); }
			this.currentMap.native = L.mapquest.tileLayer(t === 'streets' ? 'map' : t).addTo(map);
			return true;
		}
		return false;
	},

	basemapNames: function () {
		var r = mxn.libs.loaded[this.api];
		var own = (r && r.provider.basemaps) || [];
		if (this.api === 'mapquest') { return ['mapquest-streets', 'mapquest-satellite', 'mapquest-hybrid', 'mapquest-light', 'mapquest-dark', 'offline']; }
		return own.length ? own : ['osm', 'streets', 'topo', 'light', 'dark', 'satellite', 'hybrid', 'terrain', 'offline'];
	},

	setControlVisible: function (name, on) {
		var map = this.maps[this.api];
		var C = mxn.leafletCompat.control;
		var make = { attribution: function () { return new (C('Attribution'))(); }, fullscreen: function () { var F = C('Fullscreen'); return F ? new F() : null; } }[name];
		if (!make) { return false; }
		this.controls[name] = this.controls[name] || make();
		if (!this.controls[name]) { return false; }
		if (on && !this.controls[name]._map) { map.addControl(this.controls[name]); }
		if (!on && this.controls[name]._map) { map.removeControl(this.controls[name]); }
		return true;
	},

	controlNames: function () {
		return ['zoom', 'scale', 'layers', 'attribution'].concat(mxn.leafletCompat.control('Fullscreen') ? ['fullscreen'] : []);
	},

	pixelToLatLon: function (x, y) {
		var ll = this.maps[this.api].containerPointToLatLng([x, y]);
		return { lat: ll.lat, lon: ll.lng };
	}
}
});

})();
