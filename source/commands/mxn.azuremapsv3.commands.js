/* mxn commands on Azure Maps v3: bearing/pitch, named styles, pointer events, Azure search geocoder. Not exercised by the tests (needs a key). */
(function () {

var ZOOM_OFFSET = 1;

mxn.register('azuremapsv3', {
Mapstraction: {
	latLonToPixel: function (lat, lon) { var p = this.maps[this.api].positionsToPixels([[lon, lat]]); return p && p[0] ? { x: p[0][0], y: p[0][1] } : null; },
	pixelToLatLon: function (x, y) { var p = this.maps[this.api].pixelsToPositions([[x, y]]); return p && p[0] ? { lat: p[0][1], lon: p[0][0] } : null; },
	getBearing: function () { return Math.round(((this.maps[this.api].getCamera().bearing % 360) + 360) % 360); },
	setBearing: function (deg) { this.maps[this.api].setCamera({ bearing: deg, type: 'ease', duration: 300 }); return true; },
	getPitch: function () { return Math.round(this.maps[this.api].getCamera().pitch); },
	setPitch: function (deg) { this.maps[this.api].setCamera({ pitch: deg, type: 'ease', duration: 300 }); return true; },
	flyTo: function (lat, lon, zoom) { this.maps[this.api].setCamera({ center: [lon, lat], zoom: zoom - ZOOM_OFFSET, type: 'fly', duration: 900 }); return true; },

	setBasemapNamed: function (name) {
		var s = this.providerHook('azureStyleFor', [name], null);
		if (!s) { return false; }
		this.maps[this.api].setStyle({ style: s });
		return true;
	},
	basemapNames: function () { return ['streets', 'satellite', 'hybrid', 'light', 'dark', 'night', 'terrain', 'contrast']; },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		var h = function (e) { if (e.position) { fn({ lat: e.position[1], lon: e.position[0] }); } };
		if (type === 'dblclick') { map.setUserInteraction({ dblClickZoomInteraction: false }); }
		map.events.add(ev, h);
		return function () { map.events.remove(ev, h); if (type === 'dblclick') { map.setUserInteraction({ dblClickZoomInteraction: true }); } };
	},

	geocodeNative: function (text) {
		return fetch('https://atlas.microsoft.com/search/address/json?api-version=1.0&limit=5&query=' + encodeURIComponent(text) + '&subscription-key=' + mxn.keys.get('azure'))
			.then(function (r) { return r.json(); })
			.then(function (j) {
				return (j.results || []).map(function (x) {
					var v = x.viewport;
					return { label: x.address && x.address.freeformAddress, lat: x.position.lat, lon: x.position.lon,
						bbox: v ? [v.btmRightPoint.lat, v.topLeftPoint.lat, v.topLeftPoint.lon, v.btmRightPoint.lon] : null };
				});
			});
	}
}
});

})();
