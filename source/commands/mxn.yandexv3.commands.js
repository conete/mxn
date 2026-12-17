/* mxn commands on Yandex Maps v3: rotation / tilt (camera azimuth and tilt), light / dark theme, the Yandex geocoder. Not exercised by the tests (needs a key). */
(function () {

var RAD = Math.PI / 180;

mxn.register('yandexv3', {
Mapstraction: {
	getBearing: function () { return Math.round(((((this.maps[this.api].azimuth || 0) / RAD) % 360) + 360) % 360); },
	setBearing: function (deg) { this.maps[this.api].setCamera({ azimuth: deg * RAD, duration: 300 }); return true; },
	getPitch: function () { return Math.round((this.maps[this.api].tilt || 0) / RAD); },
	setPitch: function (deg) { this.maps[this.api].setCamera({ tilt: Math.max(0, Math.min(50, deg)) * RAD, duration: 300 }); return true; },
	flyTo: function (lat, lon, zoom) { this.maps[this.api].setLocation({ center: [lon, lat], zoom: zoom, duration: 800 }); return true; },
	set3D: function (on) { this.maps[this.api].setCamera({ tilt: (on ? 45 : 0) * RAD, azimuth: (on ? -20 : 0) * RAD, duration: 600 }); return true; },

	setBasemapNamed: function (name) { return this.providerHook('yandexTheme', [name], false); },
	basemapNames: function () { return ['streets', 'dark']; },

	geocodeNative: function (text) { return mxn.services.geocode.yandex(text, 5).then(function (r) { return r.map(function (x) { return { label: x.label, lat: x.point.lat, lon: x.point.lon }; }); }); }
}
});

})();
