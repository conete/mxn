/* mxn commands on Apple MapKit JS: rotation, map types, Apple geocoder. Not exercised by the tests (needs a token). */
(function () {

mxn.register('mapkitv5', {
Mapstraction: {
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
