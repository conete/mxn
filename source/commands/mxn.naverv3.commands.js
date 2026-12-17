/* mxn commands on NAVER Maps v3: rotation / tilt (GL mode), map types, pointer events, the NAVER geocoder. Not exercised by the tests (needs a registered key). */
(function () {

var TYPES = { streets: 'NORMAL', satellite: 'SATELLITE', hybrid: 'HYBRID', terrain: 'TERRAIN' };

mxn.register('naverv3', {
Mapstraction: {
	getBearing: function () { var m = this.maps[this.api]; return m.getRotation ? Math.round(((m.getRotation() % 360) + 360) % 360) : 0; },
	setBearing: function (deg) { var m = this.maps[this.api]; if (!m.setRotation) { return false; } m.setRotation(deg); return true; },
	getPitch: function () { var m = this.maps[this.api]; return m.getTilt ? Math.round(m.getTilt() || 0) : 0; },
	setPitch: function (deg) { var m = this.maps[this.api]; if (!m.setTilt) { return false; } m.setTilt(deg); return true; },
	flyTo: function (lat, lon, zoom) { var m = this.maps[this.api]; m.morph(mxn.naver.LL(lat, lon), zoom); return true; },

	setBasemapNamed: function (name) {
		var t = TYPES[String(name).toLowerCase()];
		if (!t) { return false; }
		this.maps[this.api].setMapTypeId(naver.maps.MapTypeId[t]);
		this.currentMap.name = name;
		return true;
	},
	basemapNames: function () { return Object.keys(TYPES); },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		var l = naver.maps.Event.addListener(map, ev, function (e) {
			if (e.coord) { var p = mxn.naver.fromN(e.coord); fn({ lat: p.lat, lon: p.lon, x: e.offset && e.offset.x, y: e.offset && e.offset.y }); }
		});
		return function () { naver.maps.Event.removeListener(l); };
	},

	geocodeNative: function (text) { return mxn.services.geocode.naver(text, 5).then(function (r) { return r.map(function (x) { return { label: x.label, lat: x.point.lat, lon: x.point.lon }; }); }); }
}
});

})();
