/*
 * mxn "tileview": shared code for the small tile engines that have no marker, popup or vector API of their own
 * (Modest Maps, Polymaps, OpenSeadragon, d3-tile). Each of them inherits this file and only supplies an adapter:
 *
 *   tileviewCreate(element, view, tiles) -> {
 *     version(), getCenter() -> {lat, lon}, getZoom(), setView(lat, lon, zoom),
 *     project(lat, lon) -> {x, y} (container pixels), unproject(x, y) -> {lat, lon},
 *     onChange(fn)            fn() on every frame of a pan / zoom,
 *     setTiles(tile)          optional: switch basemap (tile = mxn.Basemaps.tile(name)),
 *     setWheel(on), setDrag(on), resize(w, h), whenReady(fn)   optional
 *   }
 *
 * Markers, info bubbles and polylines are drawn here in an HTML/SVG layer above the map and moved on every change,
 * so the same mxn API works on all four. Basemaps come from the mxn catalogue (mxn.basemap.js).
 */
(function () {

var PIN = '<svg xmlns="http://www.w3.org/2000/svg" width="25" height="41" viewBox="0 0 25 41">' +
	'<path d="M12.5 0C5.6 0 0 5.6 0 12.5 0 21.9 12.5 41 12.5 41S25 21.9 25 12.5C25 5.6 19.4 0 12.5 0z" fill="#2A81CB" stroke="#1d5f99"/>' +
	'<circle cx="12.5" cy="12.5" r="5" fill="#fff"/></svg>';
var SVGNS = 'http://www.w3.org/2000/svg';
var TYPES = {};   // mxn map type -> basemap name

/** Web Mercator helpers (world coordinates 0..1, origin top-left) shared by the adapters */
var merc = mxn.tileview = {
	x: function (lon) { return (lon + 180) / 360; },
	y: function (lat) {
		var s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180);
		return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
	},
	lon: function (x) { return x * 360 - 180; },
	lat: function (y) { return 360 / Math.PI * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - 90; },
	/** url of one tile of a catalogue entry (handles {s}, {z}/{x}/{y}) */
	url: function (tile, z, x, y) {
		var n = Math.pow(2, z);
		x = ((x % n) + n) % n;
		var subs = tile.subdomains ? (typeof tile.subdomains === 'string' ? tile.subdomains.split('') : tile.subdomains) : [''];
		return tile.url.replace('{s}', subs[Math.abs(x + y) % subs.length]).replace('{z}', z).replace('{x}', x).replace('{y}', y);
	},
	/** {lat, lon, zoom} that fits a bounding box into w x h pixels */
	fit: function (sw, ne, w, h) {
		var dx = Math.abs(merc.x(ne.lon) - merc.x(sw.lon)) || 1e-9, dy = Math.abs(merc.y(sw.lat) - merc.y(ne.lat)) || 1e-9;
		var zoom = Math.max(0, Math.min(19, Math.floor(Math.log(Math.min(w / (256 * dx), h / (256 * dy))) / Math.LN2)));
		return { lat: merc.lat((merc.y(sw.lat) + merc.y(ne.lat)) / 2), lon: (sw.lon + ne.lon) / 2, zoom: zoom };
	}
};

function css(el, styles) { for (var k in styles) { if (styles.hasOwnProperty(k)) { el.style[k] = styles[k]; } } return el; }

/** moves every marker, line and the open bubble to the current view */
function redraw(ms) {
	var tv = ms.tv;
	if (!tv || !ms.tvItems) { return; }
	ms.tvItems.forEach(function (item) { item.draw(tv); });
	if (ms.tvBubble) { ms.tvBubble.draw(tv); }
}

function closeBubble(ms) {
	if (ms.tvBubble) {
		if (ms.tvBubble.el.parentNode) { ms.tvBubble.el.parentNode.removeChild(ms.tvBubble.el); }
		ms.tvBubble = null;
	}
}

function openBubble(ms, point, content, marker) {
	closeBubble(ms);
	var box = css(document.createElement('div'), { position: 'absolute', pointerEvents: 'auto', background: '#fff',
		color: '#222', padding: '10px 26px 10px 12px', borderRadius: '8px', boxShadow: '0 3px 14px rgba(0,0,0,.35)',
		font: '13px/1.4 system-ui, sans-serif', maxWidth: '280px', transform: 'translate(-50%, -100%)', zIndex: '2' });
	box.className = 'mxn-tileview-bubble';
	box.innerHTML = content;
	var x = css(document.createElement('button'), { position: 'absolute', right: '4px', top: '2px', border: '0', background: 'none',
		font: '18px/1 system-ui, sans-serif', cursor: 'pointer', color: '#666' });
	x.type = 'button';
	x.textContent = '×';
	x.setAttribute('aria-label', 'Close');
	x.onclick = function (e) {
		e.stopPropagation();
		closeBubble(ms);
		if (marker) { marker.closeInfoBubble.fire({ marker: marker }); }
	};
	box.appendChild(x);
	var lift = marker ? 44 : 8;
	ms.tvBubble = { marker: marker, el: box, draw: function (tv) {
		var p = tv.project(point.lat, point.lon);
		box.style.left = p.x + 'px';
		box.style.top = (p.y - lift) + 'px';
	} };
	ms.tvLayer.appendChild(box);
	ms.tvBubble.draw(ms.tv);
}

function zoomButtons(ms, on) {
	if (ms.tvZoom) { ms.tvZoom.parentNode.removeChild(ms.tvZoom); ms.tvZoom = null; }
	if (!on) { return; }
	var box = ms.tvZoom = css(document.createElement('div'), { position: 'absolute', left: '10px', top: '10px',
		display: 'flex', flexDirection: 'column', pointerEvents: 'auto', boxShadow: '0 1px 4px rgba(0,0,0,.3)', borderRadius: '4px', overflow: 'hidden' });
	box.className = 'mxn-tileview-zoom';
	[['+', 1], ['−', -1]].forEach(function (b) {
		var btn = css(document.createElement('button'), { width: '30px', height: '30px', border: '0', borderBottom: '1px solid #ddd',
			background: '#fff', font: 'bold 18px/1 system-ui, sans-serif', cursor: 'pointer', color: '#333' });
		btn.type = 'button';
		btn.textContent = b[0];
		btn.title = b[1] > 0 ? 'Zoom in' : 'Zoom out';
		btn.onclick = function (e) { e.stopPropagation(); ms.setZoom(ms.getZoom() + b[1]); };
		box.appendChild(btn);
	});
	ms.tvLayer.appendChild(box);
}

mxn.register('tileview', {

Mapstraction: {

	init: function (element, api, properties) {
		var me = this;
		TYPES[mxn.Mapstraction.ROAD] = 'osm';
		TYPES[mxn.Mapstraction.SATELLITE] = 'satellite';
		TYPES[mxn.Mapstraction.HYBRID] = 'hybrid';
		TYPES[mxn.Mapstraction.PHYSICAL] = 'terrain';
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: 'osm', nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'satellite', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'hybrid', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'terrain', nativeType: true }
		];
		this.currentMapType = mxn.Mapstraction.ROAD;
		if (window.getComputedStyle(element).position === 'static') { element.style.position = 'relative'; }
		var view = this.providerHook('defaultView', [], { lat: 20, lon: 0, zoom: 2 });
		if (properties && properties.center) { view = { lat: properties.center.lat, lon: properties.center.lon, zoom: view.zoom }; }
		if (properties && typeof properties.zoom === 'number') { view.zoom = properties.zoom; }

		var tv = this.tv = this.providerHook('tileviewCreate', [element, view, mxn.Basemaps.tile('osm')]);
		this.maps[api] = tv.map;

		// overlay: an SVG for lines, then markers, then the info bubble
		var layer = this.tvLayer = css(document.createElement('div'), { position: 'absolute', left: '0', top: '0', right: '0', bottom: '0',
			pointerEvents: 'none', overflow: 'hidden', zIndex: '500' });
		layer.className = 'mxn-tileview-layer';
		var svg = this.tvSvg = document.createElementNS(SVGNS, 'svg');
		svg.setAttribute('width', '100%');
		svg.setAttribute('height', '100%');
		css(svg, { position: 'absolute', left: '0', top: '0', overflow: 'visible' });
		layer.appendChild(svg);
		element.appendChild(layer);
		this.tvItems = [];

		var endTimer = null, lastZoom = view.zoom;
		tv.onChange(function () {
			redraw(me);
			clearTimeout(endTimer);
			endTimer = setTimeout(function () {
				var z = me.getZoom();
				if (z !== lastZoom) { lastZoom = z; me.changeZoom.fire(); }
				me.endPan.fire();
			}, 120);
		});

		// a click that is not the end of a drag
		var down = null;
		element.addEventListener('pointerdown', function (e) { down = [e.clientX, e.clientY]; }, true);
		element.addEventListener('click', function (e) {
			if (!down || Math.abs(e.clientX - down[0]) + Math.abs(e.clientY - down[1]) > 4) { return; }
			if (e.target.closest && e.target.closest('.mxn-tileview-marker, .mxn-tileview-bubble, .mxn-tileview-zoom')) { return; }
			var r = element.getBoundingClientRect(), ll = tv.unproject(e.clientX - r.left, e.clientY - r.top);
			me.click.fire({ location: new mxn.LatLonPoint(ll.lat, ll.lon) });
		});

		var ready = function () {
			me.loaded[api] = true;
			redraw(me);
			me.load.fire();
		};
		if (tv.whenReady) { tv.whenReady(ready); } else { setTimeout(ready, 0); }
	},

	getVersion: function () {
		return this.tv.version();
	},

	enableScrollWheelZoom: function () { if (this.tv && this.tv.setWheel) { this.tv.setWheel(true); } },
	disableScrollWheelZoom: function () { if (this.tv && this.tv.setWheel) { this.tv.setWheel(false); } },
	enableDragging: function () { if (this.tv && this.tv.setDrag) { this.tv.setDrag(true); } },
	disableDragging: function () { if (this.tv && this.tv.setDrag) { this.tv.setDrag(false); } },
	enableDoubleClickZoom: function () { },
	disableDoubleClickZoom: function () { },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width + 'px';
		this.currentElement.style.height = height + 'px';
		if (this.tv.resize) { this.tv.resize(width, height); }
		redraw(this);
	},

	addSmallControls: function () { zoomButtons(this, true); },
	addLargeControls: function () { zoomButtons(this, true); },
	removeSmallControls: function () { zoomButtons(this, false); },
	removeLargeControls: function () { zoomButtons(this, false); },
	addPanControls: function () { },
	removePanControls: function () { },
	addOverviewControls: function () { },
	removeOverviewControls: function () { },
	addScaleControls: function () { },
	removeScaleControls: function () { },
	addMapTypeControls: function () { },
	removeMapTypeControls: function () { },
	removeAllControls: function () { zoomButtons(this, false); },
	controlNames: function () { return ['zoom']; },

	/** setBasemap(name) for the catalogue basemaps this engine can draw (keyless, or with the key set) */
	setBasemapNamed: function (name) {
		var tile = mxn.Basemaps.tile(name);
		if (!tile || !this.tv.setTiles || (tile.keyName && !mxn.keys.get(tile.keyName)) || mxn.Basemaps.esriOnly.indexOf(name) >= 0) { return false; }
		this.tv.setTiles(tile);
		return true;
	},

	basemapNames: function () {
		return Object.keys(mxn.Basemaps.raster).filter(function (n) {
			var t = mxn.Basemaps.tile(n);
			return t && mxn.Basemaps.esriOnly.indexOf(n) < 0 && !/^onemap/.test(n) && (!t.keyName || mxn.keys.get(t.keyName));
		});
	},

	setCenterAndZoom: function (point, zoom) {
		this.tv.setView(point.lat, point.lon, zoom);
		redraw(this);
	},

	setCenter: function (point) {
		this.tv.setView(point.lat, point.lon, this.tv.getZoom());
		redraw(this);
	},

	getCenter: function () {
		var c = this.tv.getCenter();
		return new mxn.LatLonPoint(c.lat, c.lon);
	},

	setZoom: function (zoom) {
		var c = this.tv.getCenter();
		this.tv.setView(c.lat, c.lon, Math.max(0, Math.min(19, zoom)));
		redraw(this);
	},

	getZoom: function () {
		return Math.round(this.tv.getZoom());
	},

	getZoomLevelForBoundingBox: function (bbox) {
		var el = this.currentElement;
		return merc.fit(bbox.getSouthWest(), bbox.getNorthEast(), el.clientWidth || 600, el.clientHeight || 400).zoom;
	},

	getBounds: function () {
		var el = this.currentElement, w = el.clientWidth, h = el.clientHeight;
		var sw = this.tv.unproject(0, h), ne = this.tv.unproject(w, 0);
		return new mxn.BoundingBox(sw.lat, sw.lon, ne.lat, ne.lon);
	},

	setBounds: function (bounds) {
		var el = this.currentElement;
		var v = merc.fit(bounds.getSouthWest(), bounds.getNorthEast(), el.clientWidth || 600, el.clientHeight || 400);
		this.tv.setView(v.lat, v.lon, v.zoom);
		redraw(this);
	},

	setMapType: function (type) {
		var tile = mxn.Basemaps.tile(TYPES[type] || 'osm');
		if (!tile || !this.tv.setTiles) { return; }
		this.currentMapType = type;
		this.tv.setTiles(tile);
	},

	getMapType: function () {
		return this.currentMapType;
	},

	addMarker: function (marker) {
		var pin = marker.toProprietary(this.api);
		pin.owner = this;
		this.tvLayer.appendChild(pin.el);
		this.tvItems.push(pin);
		pin.draw(this.tv);
		return pin;
	},

	removeMarker: function (marker) {
		var pin = marker.proprietary_marker;
		if (!pin) { return; }
		if (pin.el.parentNode) { pin.el.parentNode.removeChild(pin.el); }
		this.tvItems = this.tvItems.filter(function (i) { return i !== pin; });
		if (this.tvBubble && this.tvBubble.marker === marker) { closeBubble(this); }
	},

	declutterMarkers: function () { },

	addPolyline: function (polyline) {
		var line = polyline.toProprietary(this.api);
		this.tvSvg.appendChild(line.el);
		this.tvItems.push(line);
		line.draw(this.tv);
		return line;
	},

	removePolyline: function (polyline) {
		var line = polyline.proprietary_polyline;
		if (!line) { return; }
		if (line.el.parentNode) { line.el.parentNode.removeChild(line.el); }
		this.tvItems = this.tvItems.filter(function (i) { return i !== line; });
	},

	mousePosition: function (element) {
		var me = this, el = typeof element === 'string' ? document.getElementById(element) : element;
		if (!el) { return; }
		this.currentElement.addEventListener('mousemove', function (e) {
			var r = me.currentElement.getBoundingClientRect(), ll = me.tv.unproject(e.clientX - r.left, e.clientY - r.top);
			el.innerHTML = ll.lat.toFixed(4) + ' / ' + ll.lon.toFixed(4);
		});
	},

	openBubble: function (point, content) { openBubble(this, point, content, null); },

	closeBubble: function () { closeBubble(this); }
},

LatLonPoint: {

	toProprietary: function () {
		return { lat: this.lat, lon: this.lon };
	},

	fromProprietary: function (point) {
		this.lat = point.lat;
		this.lon = point.lon;
		this.lng = this.lon;
	}
},

Marker: {

	toProprietary: function () {
		var self = this, el = css(document.createElement('div'), { position: 'absolute', pointerEvents: 'auto', cursor: 'pointer' });
		el.className = 'mxn-tileview-marker';
		var size = this.iconSize || [25, 41], anchor = this.iconAnchor || [size[0] / 2, size[1]];
		if (this.htmlContent) { el.innerHTML = this.htmlContent; }
		else if (this.iconUrl) {
			var img = document.createElement('img');
			img.src = this.iconUrl;
			img.alt = '';
			img.width = size[0];
			img.height = size[1];
			el.appendChild(img);
		}
		else { el.innerHTML = PIN; size = [25, 41]; anchor = [12.5, 41]; }
		if (this.labelText) { el.title = this.labelText; }
		if (typeof this.zIndex === 'number') { el.style.zIndex = String(this.zIndex); }
		el.addEventListener('click', function (e) {
			e.stopPropagation();
			self.click.fire();
			if (self.infoBubble) { self.openBubble(); }
		});
		return { el: el, marker: this, draw: function (tv) {
			var p = tv.project(self.location.lat, self.location.lon);
			el.style.left = (p.x - anchor[0]) + 'px';
			el.style.top = (p.y - anchor[1]) + 'px';
		} };
	},

	openBubble: function () {
		if (this.infoBubble && this.mapstraction) {
			openBubble(this.mapstraction, this.location, this.infoBubble, this);
			this.openInfoBubble.fire({ marker: this });
		}
	},

	closeBubble: function () {
		if (this.mapstraction && this.mapstraction.tvBubble && this.mapstraction.tvBubble.marker === this) {
			closeBubble(this.mapstraction);
			this.closeInfoBubble.fire({ marker: this });
		}
	},

	hide: function () { if (this.proprietary_marker) { this.proprietary_marker.el.style.display = 'none'; } },
	show: function () { if (this.proprietary_marker) { this.proprietary_marker.el.style.display = ''; } },
	isHidden: function () { return !!(this.proprietary_marker && this.proprietary_marker.el.style.display === 'none'); },

	update: function () {
		if (this.proprietary_marker && this.mapstraction) { this.proprietary_marker.draw(this.mapstraction.tv); }
	}
},

Polyline: {

	toProprietary: function () {
		var self = this, path = document.createElementNS(SVGNS, 'path');
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		path.setAttribute('stroke', this.color || '#3388ff');
		path.setAttribute('stroke-width', this.width || 3);
		path.setAttribute('stroke-opacity', typeof this.opacity === 'number' ? this.opacity : 0.8);
		path.setAttribute('stroke-linejoin', 'round');
		path.setAttribute('stroke-linecap', 'round');
		path.setAttribute('fill', this.closed ? (this.fillColor || this.color || '#3388ff') : 'none');
		path.setAttribute('fill-opacity', typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2);
		if (this.dashArray) { path.setAttribute('stroke-dasharray', this.dashArray); }
		this.proprietary_polyline = { el: path, draw: function (tv) {
			var d = self.points.map(function (pt, i) { var p = tv.project(pt.lat, pt.lon); return (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); }).join('');
			path.setAttribute('d', d + (self.closed ? 'Z' : ''));
		} };
		return this.proprietary_polyline;
	},

	show: function () { this.proprietary_polyline.el.style.display = ''; },
	hide: function () { this.proprietary_polyline.el.style.display = 'none'; },
	isHidden: function () { return this.proprietary_polyline.el.style.display === 'none'; }
}

});

})();
