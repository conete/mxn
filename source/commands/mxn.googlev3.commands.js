/*
 * mxn commands on Google Maps: heading/tilt (vector maps with a Map ID), named map types, controls, pointer events,
 * the Google geocoder (results must be shown on a Google map -- Google Maps Platform terms).
 * Status: not exercised by the automated tests (needs a Google Maps API key).
 */
(function () {

var TYPES = { streets: 'roadmap', road: 'roadmap', satellite: 'satellite', hybrid: 'hybrid', terrain: 'terrain' };
var CONTROLS = { zoom: 'zoomControl', layers: 'mapTypeControl', scale: 'scaleControl', fullscreen: 'fullscreenControl', compass: 'rotateControl', streetview: 'streetViewControl', camera: 'cameraControl' };

mxn.register('googlev3', {
Mapstraction: {

	getBearing: function () { return Math.round(this.maps[this.api].getHeading() || 0); },
	setBearing: function (deg) { this.maps[this.api].setHeading(deg); return true; },
	getPitch: function () { return Math.round(this.maps[this.api].getTilt() || 0); },
	setPitch: function (deg) { this.maps[this.api].setTilt(deg); return true; },

	flyTo: function (lat, lon, zoom) {
		var map = this.maps[this.api];
		if (map.moveCamera) { map.moveCamera({ center: { lat: lat, lng: lon }, zoom: zoom }); }
		else { map.panTo({ lat: lat, lng: lon }); map.setZoom(zoom); }
		return true;
	},

	setBasemapNamed: function (name) {
		var t = TYPES[name];
		if (!t) { return false; }
		this.maps[this.api].setMapTypeId(t);
		return true;
	},

	basemapNames: function () { return Object.keys(TYPES); },

	setControlVisible: function (name, on) {
		var opt = CONTROLS[name];
		if (!opt) { return false; }
		var o = {};
		o[opt] = on;
		this.maps[this.api].setOptions(o);
		return true;
	},

	controlNames: function () { return Object.keys(CONTROLS); },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		if (type === 'dblclick') { map.setOptions({ disableDoubleClickZoom: true }); }
		var l = map.addListener(ev, function (e) { fn({ lat: e.latLng.lat(), lon: e.latLng.lng() }); });
		return function () { l.remove(); if (type === 'dblclick') { map.setOptions({ disableDoubleClickZoom: false }); } };
	},

	geocodeNative: function (text) {
		var g = new google.maps.Geocoder();
		return g.geocode({ address: text }).then(function (r) {
			return r.results.map(function (x) {
				var v = x.geometry.viewport;
				return { label: x.formatted_address, lat: x.geometry.location.lat(), lon: x.geometry.location.lng(),
					bbox: v ? [v.getSouthWest().lat(), v.getNorthEast().lat(), v.getSouthWest().lng(), v.getNorthEast().lng()] : null };
			});
		});
	}
}
});

})();
