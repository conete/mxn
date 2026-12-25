/* mxn commands on Apple MapKit JS: rotation, map types, Apple geocoder. Not exercised by the tests (needs a token). */
(function () {

mxn.register('mapkitv5', {
Mapstraction: {
	latLonToPixel: function (lat, lon) {
		var m = this.maps[this.api], p = m.convertCoordinateToPointOnPage(new mapkit.Coordinate(lat, lon)), r = this.currentElement.getBoundingClientRect();
		return p ? { x: p.x - r.left - window.pageXOffset, y: p.y - r.top - window.pageYOffset } : null;
	},
	pixelToLatLon: function (x, y) {
		var r = this.currentElement.getBoundingClientRect(), c = this.maps[this.api].convertPointOnPageToCoordinate(new DOMPoint(x + r.left + window.pageXOffset, y + r.top + window.pageYOffset));
		return c ? { lat: c.latitude, lon: c.longitude } : null;
	},
	getBearing: function () { return Math.round(this.maps[this.api].rotation || 0); },
	setBearing: function (deg) { this.maps[this.api].setRotationAnimated(deg, true); return true; },

	setBasemapNamed: function (name) {
		var t = this.providerHook('mapkitTypeFor', [name], null);
		if (!t) { return false; }
		this.maps[this.api].mapType = t;
		return true;
	},
	basemapNames: function () { return ['streets', 'satellite', 'hybrid', 'muted']; },

	geocodeNative: function (text) {
		var g = new mapkit.Geocoder({ language: navigator.language || 'en-US' });
		return new Promise(function (resolve, reject) {
			g.lookup(text, function (err, data) {
				if (err) { return reject(err); }
				resolve((data.results || []).map(function (x) {
					return { label: x.formattedAddress || x.name, lat: x.coordinate.latitude, lon: x.coordinate.longitude };
				}));
			});
		});
	}
}
});

})();
