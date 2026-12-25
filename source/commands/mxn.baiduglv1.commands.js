/* mxn commands on Baidu Maps GL: heading / tilt (3D), map types, Baidu controls, pointer events, the Baidu geocoder. */
(function () {

var TYPES = { streets: 'BMAP_NORMAL_MAP', satellite: 'BMAP_SATELLITE_MAP', hybrid: 'BMAP_EARTH_MAP', earth: 'BMAP_EARTH_MAP' };

mxn.register('baiduglv1', {
Mapstraction: {
	latLonToPixel: function (lat, lon) { var p = this.maps[this.api].pointToPixel(mxn.baidugl.toBD(lat, lon)); return p ? { x: p.x, y: p.y } : null; },
	getBearing: function () { return Math.round((((this.maps[this.api].getHeading() || 0) % 360) + 360) % 360); },
	setBearing: function (deg) { this.maps[this.api].setHeading(deg); return true; },
	getPitch: function () { return Math.round(this.maps[this.api].getTilt() || 0); },
	setPitch: function (deg) { this.maps[this.api].setTilt(Math.max(0, Math.min(73, deg))); return true; },
	flyTo: function (lat, lon, zoom) { this.maps[this.api].flyTo(mxn.baidugl.toBD(lat, lon), zoom + mxn.baidugl.ZOFF); return true; },
	set3D: function (on) {
		var map = this.maps[this.api];
		map.setTilt(on ? 60 : 0);
		map.setHeading(on ? (map.getHeading() || -20) : 0);
		return true;
	},

	setBasemapNamed: function (name) {
		var t = TYPES[String(name).toLowerCase()];
		if (!t) { return false; }
		this.maps[this.api].setMapType(window[t]);
		this.currentMap.name = name;
		return true;
	},
	basemapNames: function () { return Object.keys(TYPES); },

	setControlVisible: function (name, on) {
		var make = { zoom: function () { return new BMapGL.ZoomControl(); }, scale: function () { return new BMapGL.ScaleControl(); },
			compass: function () { return new BMapGL.NavigationControl3D(); }, pitch: function () { return new BMapGL.NavigationControl3D(); },
			layers: function () { return new BMapGL.MapTypeControl(); }, locate: function () { return new BMapGL.LocationControl(); } }[name];
		if (!make) { return false; }
		this.baiduControl(name === 'pitch' ? 'compass' : name, make, on);
		return true;
	},
	controlNames: function () { return ['zoom', 'scale', 'compass', 'pitch', 'layers', 'locate']; },

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'dblclick', move: 'mousemove', down: 'mousedown', up: 'mouseup' }[type];
		if (!ev) { return null; }
		var h = function (e) {
			var ll = e.latlng || e.point;
			if (ll) { var p = mxn.baidugl.fromBD(ll); fn({ lat: p.lat, lon: p.lon, x: e.pixel && e.pixel.x, y: e.pixel && e.pixel.y }); }
		};
		map.addEventListener(ev, h);
		return function () { map.removeEventListener(ev, h); };
	},

	pixelToLatLon: function (x, y) {
		var p = this.maps[this.api].pixelToPoint(new BMapGL.Pixel(x, y));
		if (!p) { return null; }
		var w = mxn.baidugl.fromBD(p);
		return { lat: w.lat, lon: w.lon };
	},

	geocodeNative: function (text) { return mxn.services.geocode.baidu(text, 5).then(function (r) { return r.map(function (x) { return { label: x.label, lat: x.point.lat, lon: x.point.lon }; }); }); }
}
});

})();
