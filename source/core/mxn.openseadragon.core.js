/*
 * mxn OpenSeadragon implementation -- OpenSeadragon 6 (deep-zoom image viewer) showing the web map tiles as one huge
 * image: level z+8 of the image is zoom level z of the map. Good for very smooth zooming / image-like viewing.
 * Only the adapter is here: markers, bubbles, lines and controls come from mxn.tileview.core.js (inherited).
 * (The 2016 file, with a hard-coded #map element, is in archive/variants/mxn.openseadragon.2016-stub.core.js.)
 */
mxn.register('openseadragon', {

Mapstraction: {

	tileviewCreate: function (element, view, tile) {
		if (typeof OpenSeadragon === 'undefined') { throw new Error('openseadragon map script not imported'); }
		var T = mxn.tileview, OSD = OpenSeadragon, MAXZ = 19, current = tile;
		var source = function (t) {
			return { width: 256 * Math.pow(2, MAXZ), height: 256 * Math.pow(2, MAXZ), tileSize: 256, minLevel: 8, maxLevel: 8 + MAXZ,
				getTileUrl: function (level, x, y) { return T.url(t, level - 8, x, y); } };
		};
		var host = document.createElement('div');
		host.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0';
		element.appendChild(host);
		var viewer = OSD({
			element: host, tileSources: source(tile), prefixUrl: 'https://cdn.jsdelivr.net/npm/openseadragon@6.1.1/build/openseadragon/images/',
			showNavigationControl: false, showNavigator: false, wrapHorizontal: true, visibilityRatio: 0.5, constrainDuringPan: false,
			minZoomImageRatio: 0.5, maxZoomPixelRatio: 2, immediateRender: true, animationTime: 0.6, crossOriginPolicy: 'Anonymous',
			gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true, scrollToZoom: true, dragToPan: true }
		});
		var vp = function () { return viewer.viewport; };
		var width = function () { return host.clientWidth || 600; };
		var osdZoom = function (z) { return 256 * Math.pow(2, z) / width(); };
		var isOpen = false, pending = view, readyFns = [];
		viewer.addOnceHandler('open', function () {
			isOpen = true;
			api.setView(pending.lat, pending.lon, pending.zoom);
			readyFns.forEach(function (f) { f(); });
		});
		var api = {
			map: viewer,
			version: function () { return 'OpenSeadragon ' + (OSD.version ? OSD.version.versionStr : ''); },
			getCenter: function () {
				if (!isOpen) { return { lat: pending.lat, lon: pending.lon }; }
				var c = vp().getCenter(true);
				return { lat: T.lat(c.y), lon: T.lon(c.x) };
			},
			getZoom: function () { return isOpen ? Math.log(vp().getZoom(true) * width() / 256) / Math.LN2 : pending.zoom; },
			setView: function (lat, lon, zoom) {
				if (!isOpen) { pending = { lat: lat, lon: lon, zoom: zoom }; return; }
				vp().zoomTo(osdZoom(zoom), null, true);
				vp().panTo(new OSD.Point(T.x(lon), T.y(lat)), true);
				viewer.forceRedraw();
			},
			project: function (lat, lon) {
				if (!isOpen) { return { x: -9999, y: -9999 }; }
				var p = vp().pixelFromPoint(new OSD.Point(T.x(lon), T.y(lat)), true);
				return { x: p.x, y: p.y };
			},
			unproject: function (x, y) {
				if (!isOpen) { return { lat: pending.lat, lon: pending.lon }; }
				var p = vp().pointFromPixel(new OSD.Point(x, y), true);
				return { lat: T.lat(p.y), lon: T.lon(p.x) };
			},
			onChange: function (fn) { viewer.addHandler('animation', fn); viewer.addHandler('update-viewport', fn); },
			setTiles: function (t) {
				current = t;
				// swap the image in place: the viewport (centre, zoom) stays where it is
				viewer.addTiledImage({ tileSource: source(current), index: 0, replace: true, crossOriginPolicy: 'Anonymous' });
			},
			setWheel: function (on) { viewer.gestureSettingsMouse.scrollToZoom = on; },
			setDrag: function (on) { viewer.panHorizontal = viewer.panVertical = on; },
			whenReady: function (fn) { if (isOpen) { fn(); } else { readyFns.push(fn); } }
		};
		return api;
	}
}

});
