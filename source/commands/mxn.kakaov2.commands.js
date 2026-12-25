/* mxn commands on Kakao Maps: map types, Kakao controls, pointer events, the Kakao geocoder. No rotation / tilt in the Kakao JS API. */
(function () {

mxn.register('kakaov2', {
Mapstraction: {
	latLonToPixel: function (lat, lon) { var p = this.maps[this.api].getProjection().containerPointFromCoords(new kakao.maps.LatLng(lat, lon)); return { x: p.x, y: p.y }; },
	pixelToLatLon: function (x, y) { var c = this.maps[this.api].getProjection().coordsFromContainerPoint(new kakao.maps.Point(x, y)); return { lat: c.getLat(), lon: c.getLng() }; },
	flyTo: function (lat, lon, zoom) { var m = this.maps[this.api]; m.setLevel(mxn.kakao.level(zoom), { animate: true }); m.panTo(mxn.kakao.LL(lat, lon)); return true; },

	setBasemapNamed: function (name) { return this.providerHook('kakaoBasemap', [name], false); },
	basemapNames: function () { return ['streets', 'satellite', 'hybrid', 'terrain']; },

	setControlVisible: function (name, on) {
		var make = { zoom: function () { return new kakao.maps.ZoomControl(); }, layers: function () { return new kakao.maps.MapTypeControl(); } }[name];
		if (!make) { return false; }
		this.kakaoControl(name, make, on);
		return true;
	},
	controlNames: function () { return ['zoom', 'layers']; },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		var h = function (e) { if (e && e.latLng) { var p = mxn.kakao.fromK(e.latLng); fn({ lat: p.lat, lon: p.lon, x: e.point && e.point.x, y: e.point && e.point.y }); } };
		kakao.maps.event.addListener(map, ev, h);
		return function () { kakao.maps.event.removeListener(map, ev, h); };
	},

	geocodeNative: function (text) { return mxn.services.geocode.kakao(text, 5).then(function (r) { return r.map(function (x) { return { label: x.label, lat: x.point.lat, lon: x.point.lon }; }); }); }
}
});

})();
