/* mxn commands on HERE 3.x: heading/tilt, named base layers, pointer events, HERE geocoder. Not exercised by the tests (needs a key). */
(function () {

mxn.register('herev3', {
Mapstraction: {
	latLonToPixel: function (lat, lon) { var p = this.maps[this.api].geoToScreen({ lat: lat, lng: lon }); return p ? { x: p.x, y: p.y } : null; },
	pixelToLatLon: function (x, y) { var g = this.maps[this.api].screenToGeo(x, y); return g ? { lat: g.lat, lon: g.lng } : null; },
	getBearing: function () { var d = this.maps[this.api].getViewModel().getLookAtData(); return Math.round(((d.heading || 0) % 360 + 360) % 360); },
	setBearing: function (deg) { this.maps[this.api].getViewModel().setLookAtData({ heading: deg }, true); return true; },
	getPitch: function () { return Math.round(this.maps[this.api].getViewModel().getLookAtData().tilt || 0); },
	setPitch: function (deg) { this.maps[this.api].getViewModel().setLookAtData({ tilt: deg }, true); return true; },
	flyTo: function (lat, lon, zoom) { this.maps[this.api].getViewModel().setLookAtData({ position: { lat: lat, lng: lon }, zoom: zoom }, true); return true; },

	setBasemapNamed: function (name) {
		var l = this.providerHook('hereLayerFor', [name], null);
		if (!l) { return false; }
		this.maps[this.api].setBaseLayer(l);
		return true;
	},
	basemapNames: function () { return ['streets', 'satellite', 'hybrid', 'terrain', 'night']; },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'tap', dblclick: 'dbltap', move: 'pointermove', down: 'pointerdown', up: 'pointerup' }[type];
		if (!ev) { return null; }
		var h = function (e) {
			var p = map.screenToGeo(e.currentPointer.viewportX, e.currentPointer.viewportY);
			if (p) { fn({ lat: p.lat, lon: p.lng, x: e.currentPointer.viewportX, y: e.currentPointer.viewportY }); }
		};
		map.addEventListener(ev, h);
		return function () { map.removeEventListener(ev, h); };
	},

	geocodeNative: function (text) {
		var svc = this.herePlatform.getSearchService();
		return new Promise(function (resolve, reject) {
			svc.geocode({ q: text, limit: 5 }, function (r) {
				resolve((r.items || []).map(function (x) {
					var b = x.mapView;
					return { label: x.title, lat: x.position.lat, lon: x.position.lng, bbox: b ? [b.south, b.north, b.west, b.east] : null };
				}));
			}, reject);
		});
	}
}
});

})();
