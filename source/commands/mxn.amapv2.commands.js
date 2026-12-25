/* mxn commands on AMap 2.0: rotation / pitch (3D view), base maps and styles, controls, pointer events, the AMap geocoder. Not exercised by the tests (needs a key). */
(function () {

mxn.register('amapv2', {
Mapstraction: {
	latLonToPixel: function (lat, lon) { var p = this.maps[this.api].lngLatToContainer(mxn.amap.toA(lat, lon)); return p ? { x: p.x !== undefined ? p.x : p.getX(), y: p.y !== undefined ? p.y : p.getY() } : null; },
	getBearing: function () { return Math.round((((this.maps[this.api].getRotation() || 0) % 360) + 360) % 360); },
	setBearing: function (deg) { this.maps[this.api].setRotation(deg, false, 300); return true; },
	getPitch: function () { return Math.round(this.maps[this.api].getPitch() || 0); },
	setPitch: function (deg) { this.maps[this.api].setPitch(Math.max(0, Math.min(83, deg)), false, 300); return true; },
	flyTo: function (lat, lon, zoom) { this.maps[this.api].setZoomAndCenter(zoom, mxn.amap.toA(lat, lon), false, 900); return true; },
	set3D: function (on) {
		var map = this.maps[this.api];
		map.setPitch(on ? 55 : 0, false, 600);
		map.setRotation(on ? (map.getRotation() || -20) : 0, false, 600);
		return true;
	},

	setBasemapNamed: function (name) { return this.providerHook('amapBasemap', [name], false); },
	basemapNames: function () { return ['streets', 'satellite', 'hybrid', 'light', 'dark', 'grey']; },

	setControlVisible: function (name, on) {
		var make = { zoom: function () { return AMap.ToolBar ? new AMap.ToolBar() : null; }, scale: function () { return AMap.Scale ? new AMap.Scale() : null; },
			compass: function () { return AMap.ControlBar ? new AMap.ControlBar() : null; }, pitch: function () { return AMap.ControlBar ? new AMap.ControlBar() : null; } }[name];
		if (!make) { return false; }
		this.amapControl(name === 'pitch' ? 'compass' : name, make, on);
		return true;
	},
	controlNames: function () { return ['zoom', 'scale', 'compass', 'pitch']; },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		var h = function (e) { if (e.lnglat) { var p = mxn.amap.fromA(e.lnglat); fn({ lat: p.lat, lon: p.lon, x: e.pixel && e.pixel.x, y: e.pixel && e.pixel.y }); } };
		map.on(ev, h);
		return function () { map.off(ev, h); };
	},

	pixelToLatLon: function (x, y) {
		var ll = this.maps[this.api].containerToLngLat(new AMap.Pixel(x, y));
		if (!ll) { return null; }
		var p = mxn.amap.fromA(ll);
		return { lat: p.lat, lon: p.lon };
	},

	geocodeNative: function (text) { return mxn.services.geocode.amap(text, 5).then(function (r) { return r.map(function (x) { return { label: x.label, lat: x.point.lat, lon: x.point.lon }; }); }); }
}
});

})();
