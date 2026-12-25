/*
 * mxn commands on OpenLayers 6-10: rotation, pointer events, controls (compass, fullscreen, attribution),
 * offline basemap, canvas export.
 */
(function () {

mxn.register('openlayersv10', {
Mapstraction: {

	latLonToPixel: function (lat, lon) { var px = this.maps[this.api].getPixelFromCoordinate(ol.proj.fromLonLat([lon, lat])); return px ? { x: px[0], y: px[1] } : null; },
	getBearing: function () {
		var r = this.maps[this.api].getView().getRotation();
		return Math.round(((-r * 180 / Math.PI) % 360 + 360) % 360);
	},

	setBearing: function (deg) {
		this.maps[this.api].getView().animate({ rotation: -deg * Math.PI / 180, duration: 300 });
		return true;
	},

	flyTo: function (lat, lon, zoom) {
		this.maps[this.api].getView().animate({ center: ol.proj.fromLonLat([lon, lat]), zoom: zoom, duration: 600 });
		return true;
	},

	onPointer: function (type, fn) {
		var map = this.maps[this.api];
		var wrap = function (evt) {
			var ll = ol.proj.toLonLat(evt.coordinate);
			fn({ lat: ll[1], lon: ll[0], x: evt.pixel[0], y: evt.pixel[1] });
		};
		var key;
		if (type === 'click') { key = map.on('singleclick', wrap); }
		else if (type === 'dblclick') {
			var dz = null;
			map.getInteractions().forEach(function (i) { if (i instanceof ol.interaction.DoubleClickZoom) { dz = i; i.setActive(false); } });
			key = map.on('dblclick', function (e) { wrap(e); return false; });
			return function () { ol.Observable.unByKey(key); if (dz) { dz.setActive(true); } };
		}
		else if (type === 'move') { key = map.on('pointermove', wrap); }
		else if (type === 'down' || type === 'up') {
			var el = map.getViewport();
			var h = function (e) { var px = map.getEventPixel(e); var c = map.getCoordinateFromPixel(px); if (!c) { return; } var ll = ol.proj.toLonLat(c); fn({ lat: ll[1], lon: ll[0], x: px[0], y: px[1] }); };
			var ev = type === 'down' ? 'pointerdown' : 'pointerup';
			el.addEventListener(ev, h);
			return function () { el.removeEventListener(ev, h); };
		}
		else { return null; }
		return function () { ol.Observable.unByKey(key); };
	},

	setBasemapNamed: function (name) {
		if (name !== 'offline') {
			var bg = this.getDataLayer && this.getDataLayer('mxn-offline-basemap');
			if (bg) { bg.remove(); this.maps[this.api].getViewport().style.background = ''; }
			return false;
		}
		this.customBaseMaps.forEach(function (b) { b.tileMap.prop_tilemap.setVisible(false); });
		if (!this.getDataLayer('mxn-offline-basemap')) {
			var l = this.addData({ id: 'mxn-offline-basemap', name: 'Offline basemap', type: 'geojson', internal: true, popup: false,
				url: mxn.config.offlineBasemap || (mxn.config.base + '../examples/data/world-countries.geojson'),
				style: { color: '#9a8f7d', width: 0.6, fillColor: '#f4f1ea', fillOpacity: 1 } });
			l.ready.then(function () { if (l.handle) { l.handle.setZIndex(1); } });
			this.maps[this.api].getViewport().style.background = '#cfe3f3';
		}
		this.currentMap.type = 'offline';
		return true;
	},

	basemapNames: function () {
		return ['osm', 'streets', 'topo', 'light', 'dark', 'satellite', 'hybrid', 'terrain', 'oceans', 'humanitarian', 'cycle', 'offline'];
	},

	setControlVisible: function (name, on) {
		var make = { compass: function () { return new ol.control.Rotate({ autoHide: false }); }, fullscreen: function () { return new ol.control.FullScreen(); },
			attribution: function () { return new ol.control.Attribution(); } }[name];
		if (!make) { return false; }
		var map = this.maps[this.api];
		if (on && !this.controls[name]) { this.controls[name] = make(); map.addControl(this.controls[name]); }
		if (!on && this.controls[name]) { map.removeControl(this.controls[name]); this.controls[name] = null; }
		return true;
	},

	controlNames: function () { return ['zoom', 'scale', 'layers', 'overview', 'compass', 'fullscreen', 'attribution']; },

	exportImage: function () {
		var map = this.maps[this.api];
		return new Promise(function (resolve, reject) {
			map.once('rendercomplete', function () {
				var size = map.getSize();
				var cv = document.createElement('canvas');
				cv.width = size[0]; cv.height = size[1];
				var ctx = cv.getContext('2d');
				Array.prototype.forEach.call(map.getViewport().querySelectorAll('.ol-layer canvas, canvas.ol-layer'), function (c) {
					if (c.width > 0) {
						var op = c.parentNode.style.opacity || c.style.opacity;
						ctx.globalAlpha = op === '' ? 1 : Number(op);
						var m = c.style.transform.match(/^matrix\(([^(]*)\)$/);
						if (m) { ctx.setTransform.apply(ctx, m[1].split(',').map(Number)); } else { ctx.setTransform(1, 0, 0, 1, 0, 0); }
						ctx.drawImage(c, 0, 0);
					}
				});
				ctx.setTransform(1, 0, 0, 1, 0, 0);
				try { resolve(cv.toDataURL('image/png')); } catch (e) { reject(e); }
			});
			map.renderSync();
		});
	},

	pixelToLatLon: function (x, y) {
		var c = this.maps[this.api].getCoordinateFromPixel([x, y]);
		var ll = ol.proj.toLonLat(c);
		return { lat: ll[1], lon: ll[0] };
	}
}
});

})();
