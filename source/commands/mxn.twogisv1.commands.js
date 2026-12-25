/* mxn commands on 2GIS MapGL: rotation / pitch (3D buildings), styles, pointer events, the 2GIS Catalog geocoder. */
(function () {

mxn.register('twogisv1', {
Mapstraction: {
	latLonToPixel: function (lat, lon) { var p = this.maps[this.api].project([lon, lat]); return p ? { x: p[0], y: p[1] } : null; },
	getBearing: function () { return Math.round((((this.maps[this.api].getRotation() || 0) % 360) + 360) % 360); },
	setBearing: function (deg) { this.maps[this.api].setRotation(deg, { duration: 300 }); return true; },
	getPitch: function () { return Math.round(this.maps[this.api].getPitch() || 0); },
	setPitch: function (deg) { this.maps[this.api].setPitch(Math.max(0, Math.min(60, deg)), { duration: 300 }); return true; },
	flyTo: function (lat, lon, zoom) { var m = this.maps[this.api]; m.setCenter([lon, lat], { duration: 800 }); m.setZoom(zoom, { duration: 800 }); return true; },
	set3D: function (on) {
		var map = this.maps[this.api];
		map.setPitch(on ? 45 : 0, { duration: 600 });
		map.setRotation(on ? (map.getRotation() || -20) : 0, { duration: 600 });
		return true;
	},

	setBasemapNamed: function (name) { return this.providerHook('twogisStyle', [name], false); },
	basemapNames: function () { return ['streets', 'dark']; },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		var h = function (e) { if (e && e.lngLat) { fn({ lat: e.lngLat[1], lon: e.lngLat[0], x: e.point && e.point[0], y: e.point && e.point[1] }); } };
		map.on(ev, h);
		return function () { map.off(ev, h); };
	},

	pixelToLatLon: function (x, y) { var ll = this.maps[this.api].unproject([x, y]); return ll ? { lat: ll[1], lon: ll[0] } : null; },

	geocodeNative: function (text) { return mxn.services.geocode.twogis(text, 5).then(function (r) { return r.map(function (x) { return { label: x.label, lat: x.point.lat, lon: x.point.lon }; }); }); }
}
});

})();
