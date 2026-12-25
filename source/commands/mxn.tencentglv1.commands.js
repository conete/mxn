/* mxn commands on Tencent Maps GL: rotation / pitch (3D), base maps, pointer events, the Tencent geocoder. */
(function () {

mxn.register('tencentglv1', {
Mapstraction: {
	latLonToPixel: function (lat, lon) { var p = this.maps[this.api].projectToContainer(mxn.tencentgl.toTX(lat, lon)); return p ? { x: p.x, y: p.y } : null; },
	getBearing: function () { return Math.round((((this.maps[this.api].getRotation() || 0) % 360) + 360) % 360); },
	setBearing: function (deg) { this.maps[this.api].easeTo({ rotation: deg }, { duration: 300 }); return true; },
	getPitch: function () { return Math.round(this.maps[this.api].getPitch() || 0); },
	setPitch: function (deg) { this.maps[this.api].easeTo({ pitch: Math.max(0, Math.min(80, deg)) }, { duration: 300 }); return true; },
	flyTo: function (lat, lon, zoom) { this.maps[this.api].easeTo({ center: mxn.tencentgl.toTX(lat, lon), zoom: zoom }, { duration: 900 }); return true; },
	set3D: function (on) {
		var map = this.maps[this.api];
		map.easeTo({ pitch: on ? 60 : 0, rotation: on ? (map.getRotation() || -20) : 0 }, { duration: 600 });
		return true;
	},

	setBasemapNamed: function (name) {
		var b = this.providerHook('tencentBaseMap', [name], null);
		if (!b) { return false; }
		this.maps[this.api].setBaseMap(b);
		this.currentMap.name = name;
		return true;
	},
	basemapNames: function () { return ['streets', 'satellite', 'hybrid']; },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		var h = function (e) {
			if (e && e.latLng) { var p = mxn.tencentgl.fromTX(e.latLng); fn({ lat: p.lat, lon: p.lon, x: e.point && e.point.x, y: e.point && e.point.y }); }
		};
		map.on(ev, h);
		return function () { map.off(ev, h); };
	},

	pixelToLatLon: function (x, y) {
		var ll = this.maps[this.api].unprojectFromContainer(new TMap.Point(x, y));
		if (!ll) { return null; }
		var p = mxn.tencentgl.fromTX(ll);
		return { lat: p.lat, lon: p.lon };
	},

	geocodeNative: function (text) { return mxn.services.geocode.tencent(text, 5).then(function (r) { return r.map(function (x) { return { label: x.label, lat: x.point.lat, lon: x.point.lon }; }); }); }
}
});

})();
