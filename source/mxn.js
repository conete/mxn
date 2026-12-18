/*
 * MXN (Mapstraction) -- one JavaScript API over many web map providers.
 * Core namespace, provider registration, invoker/events and the provider loader.
 *
 * Loading (pick one):
 *
 *   1) Legacy, synchronous (kept for old pages):
 *        <script src="source/mxn.js?(leaflet,googlev3,[autoload,geocoder])"></script>
 *      Providers may be old ids (googlev3, leafletv1, openlayersv3 ...) or new ids with an optional
 *      version: leaflet@1.9.4, maplibre@6.22.0. 'autoload' also writes the provider's own SDK tags.
 *
 *   2) Modern, asynchronous (needed for ES-module SDKs such as MapLibre 6 / ArcGIS 5):
 *        <script src="source/mxn.js"></script>
 *        mxn.load('maplibre', { modules: ['commands', 'data'] }).then(function () {
 *            var map = new mxn.Mapstraction('map', 'maplibre');
 *        });
 *
 * The provider catalogue (versions, status, licences, offline rights, keys) lives in mxn.libs.js.
 */
(function () {

'use strict';

// holds all our implementing functions, keyed by api id
var apis = {};

/**
 * Calls the API specific implementation of a particular method.
 * Deferrable: If the API implementation includes a deferrable hash such as { getCenter: true, setCenter: true},
 * then the methods calls mentioned within it will be queued until runDeferred is called.
 * @private
 */
var invoke = function (sApiId, sObjName, sFnName, oScope, args) {
	if (!hasImplementation(sApiId, sObjName, sFnName)) {
		throw new Error('Method ' + sFnName + ' of object ' + sObjName + ' is not supported by API ' + sApiId + '. Are you missing a script tag?');
	}
	var impl = apis[sApiId][sObjName];
	if (typeof impl.deferrable !== 'undefined' && impl.deferrable[sFnName] === true) {
		mxn.deferUntilLoaded.call(oScope, function () {
			return impl[sFnName].apply(oScope, args);
		});
	}
	else {
		return impl[sFnName].apply(oScope, args);
	}
};

var hasImplementation = function (sApiId, sObjName, sFnName) {
	return !!(apis[sApiId] && apis[sApiId][sObjName] && typeof apis[sApiId][sObjName][sFnName] === 'function');
};

/**
 * @name mxn
 * @namespace
 */
var mxn = window.mxn = /** @lends mxn */ {

	/**
	 * Registers a set of provider specific implementation functions.
	 * @param {String} sApiId The API ID to register implementing functions for.
	 * @param {Object} oApiImpl An object containing the API implementation.
	 */
	register: function (sApiId, oApiImpl) {
		if (!apis.hasOwnProperty(sApiId)) {
			apis[sApiId] = {};
		}
		mxn.util.merge(apis[sApiId], oApiImpl);
	},

	/**
	 * Registers an api id that reuses another implementation (e.g. 'onemap' runs on the Leaflet
	 * implementation, 'mapbox' on the MapLibre one), optionally overriding some functions.
	 * Implementations added to the base later (extra modules) are picked up too.
	 * @param {String} sApiId New api id
	 * @param {String} sBaseId Implementation to reuse
	 * @param {Object} [oOverrides] Functions/values to override, same shape as for register()
	 */
	extend: function (sApiId, sBaseId, oOverrides) {
		if (sApiId === sBaseId) {
			if (oOverrides) { mxn.register(sApiId, oOverrides); }
			return;
		}
		if (!apis[sBaseId]) {
			throw new Error('mxn.extend: base implementation "' + sBaseId + '" is not loaded');
		}
		var target = apis[sApiId] = apis[sApiId] || {};
		var base = apis[sBaseId];
		for (var obj in base) {
			if (base.hasOwnProperty(obj)) {
				target[obj] = target[obj] || {};
				for (var fn in base[obj]) {
					if (base[obj].hasOwnProperty(fn) && !target[obj].hasOwnProperty(fn)) {
						target[obj][fn] = base[obj][fn];
					}
				}
			}
		}
		target.__base = sBaseId;
		if (oOverrides) { mxn.util.merge(target, oOverrides); }
	},

	/**
	 * Adds a list of named proxy methods to the prototype of a specified constructor function.
	 * @private
	 */
	addProxyMethods: function (func, aryMethods, bWithApiArg) {
		var make = function (sMethodName) {
			return bWithApiArg ?
				function () { return this.invoker.go(sMethodName, arguments, { overrideApi: true }); } :
				function () { return this.invoker.go(sMethodName, arguments); };
		};
		for (var i = 0; i < aryMethods.length; i++) {
			func.prototype[aryMethods[i]] = make(aryMethods[i]);
		}
	},

	/** @private */
	checkLoad: function (funcDetails) {
		if (this.loaded[this.api] === false) {
			var scope = this;
			this.onload[this.api].push(function () { funcDetails.callee.apply(scope, funcDetails); });
			return true;
		}
		return false;
	},

	/** @private */
	deferUntilLoaded: function (fnCall) {
		if (this.loaded[this.api] === false) {
			this.onload[this.api].push(fnCall);
		} else {
			fnCall.call(this);
		}
	},

	/**
	 * Bulk add some named events to an object.
	 * @private
	 */
	addEvents: function (oEvtSrc, aEvtNames) {
		for (var i = 0; i < aEvtNames.length; i++) {
			var sEvtName = aEvtNames[i];
			if (sEvtName in oEvtSrc) {
				throw new Error('Event or method ' + sEvtName + ' already declared.');
			}
			oEvtSrc[sEvtName] = new mxn.Event(sEvtName, oEvtSrc);
		}
	},

	getEvents: function (oEvtSrc) {
		var events = {};
		for (var i in oEvtSrc) {
			if (oEvtSrc[i] instanceof mxn.Event) { events[i] = oEvtSrc[i]; }
		}
		return events;
	},

	/**
	 * Lists the api ids that have an implementation registered (i.e. loaded).
	 */
	getRegistered: function () {
		return Object.keys(apis);
	},

	/**
	 * Lists the method names an api implements for one object ('Mapstraction', 'Marker', ...);
	 * used by the capability matrix of the test page.
	 */
	getImplementedMethods: function (sApiId, sObjName) {
		var impl = apis[sApiId] && apis[sApiId][sObjName || 'Mapstraction'];
		if (!impl) { return []; }
		return Object.keys(impl).filter(function (k) { return typeof impl[k] === 'function'; });
	}
};

/**
 * Instantiates a new Event
 * @constructor
 * @private
 */
mxn.Event = function (sEvtName, oEvtSource) {
	var handlers = [];
	if (!sEvtName) {
		throw new Error('Event name must be provided');
	}
	this.addHandler = function (fn, ctx) {
		handlers.push({ context: ctx, handler: fn });
	};
	this.removeHandler = function (fn, ctx) {
		for (var i = handlers.length - 1; i >= 0; i--) {
			if (handlers[i].handler === fn && handlers[i].context === ctx) {
				handlers.splice(i, 1);
			}
		}
	};
	this.removeAllHandlers = function () {
		handlers = [];
	};
	this.fire = function (oEvtArgs) {
		var args = [sEvtName, oEvtSource, oEvtArgs];
		var list = handlers.slice();
		for (var i = 0; i < list.length; i++) {
			list[i].handler.apply(list[i].context, args);
		}
		if (mxn.onEvent) { // global tap, used by the test page event log
			try { mxn.onEvent(sEvtName, oEvtSource, oEvtArgs); } catch (e) { /* ignore */ }
		}
	};
};

/**
 * Creates a new Invoker, a class which helps with on-the-fly invocation of the correct API methods.
 * @constructor
 * @private
 */
mxn.Invoker = function (aobj, asClassName, afnApiIdGetter) {
	var obj = aobj;
	var sClassName = asClassName;
	var fnApiIdGetter = afnApiIdGetter;
	var defOpts = {
		overrideApi: false,
		context: null,
		fallback: null
	};

	this.go = function (sMethodName, args, oOptions) {
		args = typeof args !== 'undefined' ? Array.prototype.slice.apply(args) : [];
		if (typeof oOptions === 'undefined') {
			oOptions = defOpts;
		}
		var sApiId;
		if (oOptions.overrideApi) {
			sApiId = args.shift();
		}
		else {
			sApiId = fnApiIdGetter.apply(obj);
		}
		if (typeof sApiId !== 'string') {
			throw new Error('API ID not available.');
		}
		if (typeof oOptions.context !== 'undefined' && oOptions.context !== null) {
			args.push(oOptions.context);
		}
		if (typeof oOptions.fallback === 'function' && !hasImplementation(sApiId, sClassName, sMethodName)) {
			return oOptions.fallback.apply(obj, args);
		}
		return invoke(sApiId, sClassName, sMethodName, obj, args);
	};

	/** true when the active api implements sMethodName for this class */
	this.has = function (sMethodName) {
		return hasImplementation(fnApiIdGetter.apply(obj), sClassName, sMethodName);
	};
};

/**
 * @namespace
 */
mxn.util = {

	hasImplementation: function (sApiId, sObjName, sFnName) {
		return hasImplementation(sApiId, sObjName, sFnName);
	},

	/**
	 * Merges properties of one object into another recursively.
	 */
	merge: function (oRecv, oGive) {
		for (var sPropName in oGive) {
			// an undefined value (an optional argument left empty) never replaces a value that is already there
			if (oGive.hasOwnProperty(sPropName) && !(oGive[sPropName] === undefined && oRecv.hasOwnProperty(sPropName))) {
				if (!oRecv.hasOwnProperty(sPropName) || typeof oRecv[sPropName] !== 'object' || typeof oGive[sPropName] !== 'object' ||
					oRecv[sPropName] === null || oGive[sPropName] === null || Array.isArray(oGive[sPropName])) {
					oRecv[sPropName] = oGive[sPropName];
				}
				else {
					mxn.util.merge(oRecv[sPropName], oGive[sPropName]);
				}
			}
		}
		return oRecv;
	},

	/**
	 * $m, the dollar function, elegantising getElementById()
	 */
	$m: function () {
		var elements = [];
		for (var i = 0; i < arguments.length; i++) {
			var element = arguments[i];
			if (typeof element === 'string') {
				element = document.getElementById(element);
			}
			if (arguments.length === 1) {
				return element;
			}
			elements.push(element);
		}
		return elements;
	},

	/**
	 * Loads a classic script. Returns a Promise; the optional callback is still supported.
	 */
	loadScript: function (src, callback, attrs) {
		return new Promise(function (resolve, reject) {
			var script = document.createElement('script');
			script.src = src;
			script.async = false;
			if (attrs) { for (var a in attrs) { if (attrs.hasOwnProperty(a)) { script.setAttribute(a, attrs[a]); } } }
			script.onload = function () { if (callback) { callback(); } resolve(); };
			script.onerror = function () { reject(new Error('Could not load script ' + src)); };
			document.head.appendChild(script);
		});
	},

	/**
	 * Loads an ES module and (optionally) exposes it as a global, so that a provider written against a
	 * global namespace (maplibregl, maptilersdk ...) also works with module-only builds.
	 */
	loadModule: function (src, globalName) {
		var url = new URL(src, document.baseURI).href;
		// dynamic import() goes through Function so that old parsers don't choke on the syntax
		var dynImport = new Function('u', 'return import(u);');
		return dynImport(url).then(function (m) {
			if (globalName) {
				var keys = Object.keys(m);
				var value = (m['default'] && keys.length <= 2) ? m['default'] : m;
				if (m['default'] && typeof m['default'] === 'object') {
					value = mxn.util.merge(mxn.util.merge({}, m['default']), m);
				}
				window[globalName] = value;
			}
			return m;
		});
	},

	/**
	 * Load a stylesheet. Returns a Promise.
	 */
	loadStyle: function (href) {
		return new Promise(function (resolve) {
			var link = document.createElement('link');
			link.rel = 'stylesheet';
			link.href = href;
			link.onload = function () { resolve(); };
			link.onerror = function () { resolve(); }; // a missing stylesheet should not stop the map
			document.head.appendChild(link);
		});
	},

	getStyle: function (el, prop) {
		var y;
		if (el.currentStyle) {
			y = el.currentStyle[prop];
		}
		else if (window.getComputedStyle) {
			y = window.getComputedStyle(el, '').getPropertyValue(prop);
		}
		return y;
	},

	/** Convert longitude to metres (spherical earth approximation). */
	lonToMetres: function (lon, lat) {
		return lon * (111200 * Math.cos(lat * (Math.PI / 180)));
	},

	/** Convert metres to longitude. */
	metresToLon: function (m, lat) {
		return m / (111200 * Math.cos(lat * (Math.PI / 180)));
	},

	KMToMiles: function (km) {
		return km / 1.609344;
	},

	milesToKM: function (miles) {
		return miles * 1.609344;
	},

	/**
	 * Converts a distance to metres. unit: m, meters, km, kilometers, mi, miles, ft, feet, yd, yards, nm, nautical miles.
	 */
	toMetres: function (value, unit) {
		var u = String(unit || 'm').toLowerCase().replace(/\s+/g, '');
		var f = {
			m: 1, meter: 1, meters: 1, metre: 1, metres: 1,
			km: 1000, kilometer: 1000, kilometers: 1000, kilometre: 1000, kilometres: 1000,
			mi: 1609.344, mile: 1609.344, miles: 1609.344,
			ft: 0.3048, foot: 0.3048, feet: 0.3048,
			yd: 0.9144, yard: 0.9144, yards: 0.9144,
			nm: 1852, nauticalmile: 1852, nauticalmiles: 1852
		}[u];
		if (!f) { throw new Error('Unknown distance unit: ' + unit); }
		return Number(value) * f;
	},

	/**
	 * Destination point given a start, a bearing (degrees from north) and a distance in metres (great circle).
	 * Returns {lat, lon}.
	 */
	destination: function (lat, lon, bearingDeg, metres) {
		var R = 6371008.8, d = metres / R, b = bearingDeg * Math.PI / 180;
		var p1 = lat * Math.PI / 180, l1 = lon * Math.PI / 180;
		var p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
		var l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
		return { lat: p2 * 180 / Math.PI, lon: ((l2 * 180 / Math.PI + 540) % 360) - 180 };
	},

	/** Web Mercator (EPSG:3857) metres to lat/lon. */
	mercatorToLatLon: function (x, y) {
		var R = 6378137;
		return {
			lat: (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI,
			lon: x / R * 180 / Math.PI
		};
	},

	/** lat/lon to Web Mercator (EPSG:3857) metres. */
	latLonToMercator: function (lat, lon) {
		var R = 6378137;
		return {
			x: lon * Math.PI / 180 * R,
			y: Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * R
		};
	},

	getDegreesFromGoogleZoomLevel: function (pixels, zoom) {
		return (360 * pixels) / (Math.pow(2, zoom + 8));
	},

	getGoogleZoomLevelFromDegrees: function (pixels, degrees) {
		return mxn.util.logN((360 * pixels) / degrees, 2) - 8;
	},

	logN: function (number, base) {
		return Math.log(number) / Math.log(base);
	},

	/**
	 * Returns array of loaded provider apis
	 */
	getAvailableProviders: function () {
		return Object.keys(apis);
	},

	stringFormat: function (strIn) {
		var args = Array.prototype.slice.call(arguments, 1);
		return strIn.replace(/\{\d+\}/g, function (strVal) {
			return args[strVal.slice(1, -1)];
		});
	},

	traverse: function (start) {
		var args = Array.prototype.slice.call(arguments, 1);
		var working = start;
		while (typeof working !== 'undefined' && working !== null && args.length > 0) {
			var op = args.shift();
			working = op(working);
		}
	},

	sanitizeTileURL: function (url) {
		return url.replace(/\{S\}/g, '{s}').replace(/\{Z\}/g, '{z}').replace(/\{X\}/g, '{x}').replace(/\{Y\}/g, '{y}');
	},

	getSubdomainTileURL: function (url, subdomains) {
		var pos = url.search('{s}');
		if (pos !== -1 && subdomains !== null && typeof subdomains !== 'undefined') {
			var randomElement = Math.floor(Math.random() * subdomains.length);
			var domain = typeof subdomains === 'string' ? subdomains.substring(randomElement, randomElement + 1) : subdomains[randomElement];
			if (typeof domain !== 'undefined') {
				return url.replace(/\{s\}/g, domain);
			}
		}
		return url;
	},

	isValidProvider: function (provider) {
		return !!(mxn.libs && mxn.libs.resolve(provider, null, true));
	},

	/**
	 * Translates a provider id or alias (google, leaflet, leafletv1, openlayers@10.11.0, ...) to the api id
	 * used for registration. Unknown ids are returned unchanged so that hand-loaded implementations work.
	 */
	translateProvider: function (provider) {
		provider = String(provider).toLowerCase();
		if (apis.hasOwnProperty(provider)) {
			return provider;
		}
		if (mxn.libs) {
			var r = mxn.libs.resolve(provider, null, true);
			if (r) { return r.apiId; }
		}
		return provider.split('@')[0];
	},

	/** Kept for compatibility with the 2016 implementation: returns the base api of an extended api. */
	inheritProvider: function (provider) {
		return (apis[provider] && apis[provider].__base) || null;
	},

	/** Escape text for safe insertion in HTML. */
	escapeHTML: function (s) {
		return String(s === null || typeof s === 'undefined' ? '' : s).replace(/[&<>"']/g, function (c) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
		});
	}
};

/**
 * China's map datums. Maps of mainland China must use GCJ-02 (AMap, Tencent) or Baidu's BD-09, which are offset from
 * WGS-84 by a few hundred metres. mxn keeps every coordinate in WGS-84 (GPS, GeoJSON, OSM) and converts at the edge:
 * the Baidu / AMap / Tencent implementations call to(datum, lat, lon) before drawing and from(datum, lat, lon) when
 * they read the map. Outside mainland China (Hong Kong, Macau, Taiwan, abroad) the coordinates are left as they are.
 * Set mxn.config.chinaDatum = false when your data is already in the map's datum.
 *   mxn.util.china.to('gcj02', 39.9087, 116.3975) -> {lat, lon} in GCJ-02;  from('bd09', lat, lon) -> WGS-84
 */
mxn.util.china = (function () {
	var A = 6378245.0, EE = 0.00669342162296594323, PI = Math.PI, XPI = PI * 3000 / 180;
	// mainland China as rectangles [north, west, south, east], minus Taiwan, Vietnam's border area, Mongolia and Russia's Far East
	var IN = [[49.2204, 79.4462, 42.8899, 96.33], [54.1415, 109.6872, 39.3742, 135.0002], [42.8899, 73.1246, 29.5297, 124.143255],
		[29.5297, 82.9684, 26.7186, 97.0352], [29.5297, 97.0253, 20.414096, 124.367395], [20.414096, 107.975793, 17.871542, 111.744104]];
	var OUT = [[25.398623, 119.921265, 21.785006, 122.497559], [22.284, 101.8652, 20.0988, 106.665], [21.5422, 106.4525, 20.4878, 108.051],
		[55.8175, 109.0323, 50.3257, 119.127], [55.8175, 127.4568, 49.5574, 137.0227], [44.8922, 131.2662, 42.5692, 137.0227],
		[22.56, 113.82, 22.13, 114.45], [22.22, 113.52, 22.10, 113.61]];   // Hong Kong and Macau use WGS-84
	var hit = function (list, lat, lon) { return list.some(function (r) { return lat <= r[0] && lat >= r[2] && lon >= r[1] && lon <= r[3]; }); };
	var inside = function (lat, lon) { return hit(IN, lat, lon) && !hit(OUT, lat, lon); };
	function tLat(x, y) {
		var r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
		r += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
		r += (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3;
		return r + (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
	}
	function tLon(x, y) {
		var r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
		r += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
		r += (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3;
		return r + (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
	}
	function toGCJ(lat, lon) {
		if (!inside(lat, lon)) { return { lat: lat, lon: lon }; }
		var dLat = tLat(lon - 105, lat - 35), dLon = tLon(lon - 105, lat - 35), rad = lat / 180 * PI, m = Math.sin(rad);
		m = 1 - EE * m * m;
		var sm = Math.sqrt(m);
		return { lat: lat + (dLat * 180) / ((A * (1 - EE)) / (m * sm) * PI), lon: lon + (dLon * 180) / (A / sm * Math.cos(rad) * PI) };
	}
	function fromGCJ(lat, lon) {
		if (!inside(lat, lon)) { return { lat: lat, lon: lon }; }
		var w = { lat: lat, lon: lon };
		for (var i = 0; i < 4; i++) { var g = toGCJ(w.lat, w.lon); w.lat -= g.lat - lat; w.lon -= g.lon - lon; }
		return w;
	}
	function gcjToBD(lat, lon) {
		var z = Math.sqrt(lon * lon + lat * lat) + 0.00002 * Math.sin(lat * XPI), t = Math.atan2(lat, lon) + 0.000003 * Math.cos(lon * XPI);
		return { lat: z * Math.sin(t) + 0.006, lon: z * Math.cos(t) + 0.0065 };
	}
	function bdToGCJ(lat, lon) {
		var x = lon - 0.0065, y = lat - 0.006, z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * XPI), t = Math.atan2(y, x) - 0.000003 * Math.cos(x * XPI);
		return { lat: z * Math.sin(t), lon: z * Math.cos(t) };
	}
	var on = function () { return !(window.mxn && mxn.config && mxn.config.chinaDatum === false); };
	return {
		inside: inside,
		toGCJ: toGCJ, fromGCJ: fromGCJ, gcjToBD: gcjToBD, bdToGCJ: bdToGCJ,
		/** WGS-84 -> 'gcj02' | 'bd09' */
		to: function (datum, lat, lon) {
			if (!on()) { return { lat: lat, lon: lon }; }
			if (datum === 'bd09') { if (!inside(lat, lon)) { return gcjToBD(lat, lon); } var g = toGCJ(lat, lon); return gcjToBD(g.lat, g.lon); }
			return datum === 'gcj02' ? toGCJ(lat, lon) : { lat: lat, lon: lon };
		},
		/** 'gcj02' | 'bd09' -> WGS-84 */
		from: function (datum, lat, lon) {
			if (!on()) { return { lat: lat, lon: lon }; }
			if (datum === 'bd09') { var g = bdToGCJ(lat, lon); return fromGCJ(g.lat, g.lon); }
			return datum === 'gcj02' ? fromGCJ(lat, lon) : { lat: lat, lon: lon };
		}
	};
})();

/**
 * Helper class for converting between HTML and RGB integer color formats.
 * @constructor
 */
mxn.util.Color = function () {
	if (arguments.length === 3) {
		this.red = arguments[0];
		this.green = arguments[1];
		this.blue = arguments[2];
	}
	else if (arguments.length === 1) {
		this.setHexColor(arguments[0]);
	}
};

mxn.util.Color.prototype.reHex = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

mxn.util.Color.prototype.setHexColor = function (hexColor) {
	var match = hexColor.match(this.reHex);
	if (match) {
		hexColor = match[1];
	}
	else {
		throw new Error('Invalid HEX color format, expected #000, 000, #000000 or 000000');
	}
	if (hexColor.length === 3) {
		hexColor = hexColor.replace(/\w/g, function (str) { return str.concat(str); });
	}
	this.red = parseInt(hexColor.substr(0, 2), 16);
	this.green = parseInt(hexColor.substr(2, 2), 16);
	this.blue = parseInt(hexColor.substr(4, 2), 16);
};

mxn.util.Color.prototype.getHexColor = function () {
	var rgb = this.blue | (this.green << 8) | (this.red << 16);
	var hexString = rgb.toString(16).toUpperCase();
	while (hexString.length < 6) {
		hexString = '0' + hexString;
	}
	return '#' + hexString;
};

/**
 * Normalises any CSS colour (name, #rgb, #rrggbb, rgb(), rgba()) to {hex:'#RRGGBB', r, g, b, a}.
 * Colour names are resolved through the browser when available.
 */
mxn.util.parseColor = function (color, opacity) {
	var a = typeof opacity === 'number' ? opacity : 1;
	if (color && typeof color === 'object' && 'r' in color) { return color; }
	var s = String(color || '#3388ff').trim();
	var m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
	if (!m && !/^#/.test(s) && typeof document !== 'undefined' && document.createElement) {
		var ctx = mxn.util._colorCtx || (mxn.util._colorCtx = document.createElement('canvas').getContext('2d'));
		if (ctx) {
			ctx.fillStyle = '#000';
			ctx.fillStyle = s;
			s = ctx.fillStyle;
			m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
		}
	}
	var r, g, b;
	if (m) {
		r = +m[1]; g = +m[2]; b = +m[3];
		if (m[4] !== undefined && typeof opacity !== 'number') { a = +m[4]; }
	}
	else {
		var c = new mxn.util.Color(s);
		r = c.red; g = c.green; b = c.blue;
	}
	var hex = new mxn.util.Color(r, g, b).getHexColor();
	return { hex: hex, r: r, g: g, b: b, a: a, rgba: 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')' };
};

mxn.Version = '4.0.0';
mxn.Build = '2026-12-16';

// ---------------------------------------------------------------------------------------------------
// Configuration, keys and the loader
// ---------------------------------------------------------------------------------------------------

/**
 * Global configuration.
 *   base        folder that holds mxn.js (detected from the script tag)
 *   sourceBase  where dist/mxn.min.js finds the legacy provider files it does not bundle (default <dist>/../source/)
 *   vendorBase  folder with the offline copies of open-source SDKs (tools/vendor.mjs fills it)
 *   offline     true: load SDKs from vendorBase instead of their CDN (only for providers whose licence allows it)
 *   strictLicensing  true: refuse to mix data/services across providers where their terms forbid it (see mxn.policy)
 *   cacheBust   append a random query to mxn's own scripts (development)
 */
mxn.config = {
	base: '',
	vendorBase: null,
	offline: false,
	strictLicensing: true,
	cacheBust: false,
	debug: false
};

(function detectBase() {
	var tags = document.getElementsByTagName('script');
	for (var i = tags.length - 1; i >= 0; i--) {
		var m = (tags[i].src || '').match(/^(.*?)mxn(?:\.min)?\.js(?:\?.*)?$/);
		if (m) {
			mxn.config.base = m[1];
			break;
		}
	}
	if (window.mxnConfig) { mxn.util.merge(mxn.config, window.mxnConfig); }
	if (!mxn.config.vendorBase) { mxn.config.vendorBase = mxn.config.base + '../vendor/'; }
})();

/**
 * API keys / tokens. Never commit keys. Sources, in order:
 *   mxn.keys.set(name, value)            this page only (memory)
 *   window.mxnKeys = { google: '...' }   e.g. from source/mxn.keys.js (git-ignored, see mxn.keys.example.js)
 *   saved keys                           mxn.keys.save({google: '...'}) -- stored ENCRYPTED in this browser:
 *                                        AES-GCM 256 with a non-extractable key kept in IndexedDB; localStorage only
 *                                        holds ciphertext. They survive reloads; mxn.keys.clear() removes them.
 *   the 2016 globals (googlev3_key, mapbox_key, ...)
 * Saved keys are decrypted asynchronously: mxn.load() waits for mxn.keys.ready.
 */
mxn.keys = (function () {
	var values = {}, stored = {};
	var STORE = 'mxn.keys.enc', LEGACY = 'mxn.keys', DB = 'mxn-keys';
	var subtle = window.crypto && window.crypto.subtle;
	var ls = function () { try { return window.localStorage; } catch (e) { return null; } };

	function deviceKey() {
		return new Promise(function (resolve, reject) {
			if (!window.indexedDB || !subtle) { return reject(new Error('no IndexedDB / WebCrypto')); }
			var open = indexedDB.open(DB, 1);
			open.onupgradeneeded = function () { open.result.createObjectStore('k'); };
			open.onerror = function () { reject(open.error); };
			open.onsuccess = function () {
				var db = open.result;
				// closed after use, so clear() can delete the database without being blocked
				var done = function (fn, v) { try { db.close(); } catch (e) { /* closed */ } fn(v); };
				var get = db.transaction('k', 'readonly').objectStore('k').get('device');
				get.onsuccess = function () {
					if (get.result) { return done(resolve, get.result); }
					subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']).then(function (key) {
						var put = db.transaction('k', 'readwrite').objectStore('k').put(key, 'device');
						put.onsuccess = function () { done(resolve, key); };
						put.onerror = function () { done(reject, put.error); };
					}, function (e) { done(reject, e); });
				};
				get.onerror = function () { done(reject, get.error); };
			};
		});
	}
	function b64(buf) { var s = ''; new Uint8Array(buf).forEach(function (c) { s += String.fromCharCode(c); }); return btoa(s); }
	function unb64(str) { var s = atob(str), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) { a[i] = s.charCodeAt(i); } return a; }

	function load() {
		var st = ls();
		var legacy = null;
		try { legacy = st && JSON.parse(st.getItem(LEGACY) || 'null'); } catch (e) { legacy = null; }
		var enc = st && st.getItem(STORE);
		var p = !enc ? Promise.resolve({}) : deviceKey().then(function (key) {
			var o = JSON.parse(enc);
			return subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, key, unb64(o.data));
		}).then(function (plain) {
			return plain && plain.byteLength !== undefined ? JSON.parse(new TextDecoder().decode(plain)) : plain;
		})['catch'](function (e) {
			if (window.console) { console.warn('mxn.keys: saved keys could not be decrypted (' + e.message + ')'); }
			return {};
		});
		return p.then(function (obj) {
			stored = obj || {};
			if (legacy && typeof legacy === 'object') {          // 2026-12 plain-text store: migrate, then delete
				Object.keys(legacy).forEach(function (k) { if (!stored[k]) { stored[k] = legacy[k]; } });
				return save({}).then(function () { try { st.removeItem(LEGACY); } catch (e) { /* ignore */ } });
			}
		});
	}

	function save(obj) {
		Object.keys(obj || {}).forEach(function (k) { if (obj[k]) { stored[k] = obj[k]; } else { delete stored[k]; } });
		var st = ls();
		if (!st) { return Promise.resolve(false); }
		if (!Object.keys(stored).length) { st.removeItem(STORE); return Promise.resolve(true); }
		return deviceKey().then(function (key) {
			var iv = window.crypto.getRandomValues(new Uint8Array(12));
			return subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(stored))).then(function (data) {
				st.setItem(STORE, JSON.stringify({ v: 1, alg: 'AES-GCM-256', iv: b64(iv), data: b64(data) }));
				return true;
			});
		})['catch'](function (e) {
			if (window.console) { console.warn('mxn.keys: this browser cannot encrypt (' + e.message + '); keys kept for this page only'); }
			return false;
		});
	}

	var api = {
		get: function (name) {
			if (!name) { return ''; }
			if (values[name]) { return values[name]; }
			if (window.mxnKeys && window.mxnKeys[name]) { return window.mxnKeys[name]; }
			if (stored[name]) { return stored[name]; }
			if (name === 'esri' && (stored.arcgis || (window.mxnKeys && window.mxnKeys.arcgis))) { return stored.arcgis || window.mxnKeys.arcgis; }
			var legacyGlobal = window[name + '_key'] || window[name + 'v3_key'];
			return typeof legacyGlobal === 'string' ? legacyGlobal : '';
		},
		/** set for this page; persist=true also saves it (encrypted) */
		set: function (name, value, persist) {
			values[name] = value;
			if (persist) { var o = {}; o[name] = value; return save(o); }
			return Promise.resolve(true);
		},
		has: function (name) { return !!api.get(name); },
		/** saves several keys at once (encrypted); empty values delete. Returns Promise<boolean encrypted> */
		save: save,
		/** names of the saved keys (never their values) */
		saved: function () { return Object.keys(stored); },
		/** the saved value (for the Studio's key dialog, which runs in this browser) */
		savedValue: function (name) { return stored[name] || ''; },
		/** deletes one saved key from this computer (the others stay, re-encrypted) */
		remove: function (name) {
			delete values[name];
			var o = {};
			o[name] = '';
			return save(o);
		},
		/**
		 * Deletes every saved key from this computer: the encrypted store in localStorage and the encryption key in
		 * IndexedDB. Keys given in code for this page only (set(), window.mxnKeys) are kept unless page is true.
		 */
		clear: function (page) {
			stored = {};
			if (page) { values = {}; }
			var st = ls();
			if (st) { st.removeItem(STORE); st.removeItem(LEGACY); }
			return new Promise(function (resolve) {
				try {
					if (!window.indexedDB) { resolve(true); return; }
					var rq = indexedDB.deleteDatabase(DB);
					rq.onsuccess = rq.onerror = rq.onblocked = function () { resolve(true); };
				} catch (e) { resolve(true); }
			});
		},
		encrypted: !!(subtle && window.indexedDB)
	};
	api.ready = load();
	return api;
})();

/**
 * Error thrown for providers that are discontinued, need a key, or are blocked by licensing rules.
 */
mxn.ProviderError = function (message, code, details) {
	var e = new Error(message);
	e.name = 'mxn.ProviderError';
	e.code = code;
	e.details = details || null;
	return e;
};

var loadedAssets = {};   // url -> Promise
var loadedImpl = {};     // impl-file url -> Promise
var hiddenAmd = null, amdHolds = 0;

function assetUrl(asset, provider, version) {
	var url = typeof asset === 'string' ? asset : asset.url;
	if (mxn.config.offline && provider.offline === 'bundle') {
		var local = mxn.libs.vendorPath(url);
		if (local) {
			url = mxn.config.vendorBase + local;
		}
	}
	// keys stored as "key:secret" (AMap's key + security code) put only the first part in the url
	var key = mxn.keys.get(provider.key && provider.key.name) || '';
	if (provider.key && provider.key.split && key.indexOf(provider.key.split) > 0) { key = key.slice(0, key.indexOf(provider.key.split)); }
	return url.replace(/\{key\}/g, encodeURIComponent(key))
		.replace(/\{lang\}/g, (navigator.language || 'en-US'))
		.replace(/\{version\}/g, version);
}

function loadAsset(asset, provider, version) {
	var url = assetUrl(asset, provider, version);
	var type = (typeof asset === 'object' && asset.type) || (/\.css(\?|$)/.test(url) ? 'css' : 'script');
	// one copy per SDK file: keyed by the registry url, so an SDK already loaded online is reused offline (and the
	// other way round) instead of a second copy replacing the global (window.L, ol ...) under maps that already use it
	var id = (typeof asset === 'string' ? asset : asset.url) + '|' + version;
	if (loadedAssets[id]) { return loadedAssets[id]; }
	if (loadedAssets[url]) { return loadedAssets[url]; }
	var p;
	if (type === 'css') {
		p = mxn.util.loadStyle(url);
	}
	else if (type === 'module') {
		p = mxn.util.loadModule(url, asset.global);
	}
	else if (type === 'callback') {
		// SDKs that announce readiness through a callback query parameter (Google Maps, Bing ...)
		p = new Promise(function (resolve, reject) {
			var cb = '__mxn_cb_' + Math.random().toString(36).slice(2);
			window[cb] = function () { resolve(); try { delete window[cb]; } catch (e) { window[cb] = undefined; } };
			mxn.util.loadScript(url.replace('{callback}', cb))['catch'](reject);
		});
	}
	else {
		// UMD SDKs (Leaflet, OpenLayers, d3 ...) register with an AMD loader when one is present (ArcGIS 4 installs one)
		// instead of creating their global: hide define.amd while they run
		var amd = typeof window.define === 'function' && window.define.amd;
		if (amd) { hiddenAmd = hiddenAmd || amd; amdHolds += 1; window.define.amd = undefined; }
		var restore = function () { if (amd && --amdHolds === 0 && typeof window.define === 'function') { window.define.amd = hiddenAmd; hiddenAmd = null; } };
		p = mxn.util.loadScript(url, null, asset.attrs).then(function (v) { restore(); return v; }, function (e) { restore(); throw e; });
	}
	loadedAssets[url] = loadedAssets[id] = p;
	return p;
}

/** where implementation files live: next to mxn.js, or -- for dist/mxn.min.js -- in ../source/ (legacy providers only) */
function implBase() {
	return window.__mxnBundled ? (mxn.config.sourceBase || mxn.config.base + '../source/') : mxn.config.base;
}

function loadImplFile(path) {
	var url = implBase() + path + (mxn.config.cacheBust ? '?v=' + Date.now() : '');
	if (!loadedImpl[url]) {
		loadedImpl[url] = mxn.util.loadScript(url);
	}
	return loadedImpl[url];
}

/**
 * Loads one or more providers (SDK + mxn implementation + modules). Returns a Promise resolving to an
 * array of resolved provider descriptors ({apiId, provider, version, impl ...}).
 *
 *   mxn.load('leaflet')                                  latest version
 *   mxn.load('openlayers@10.11.0', {modules: ['data']})
 *   mxn.load(['leaflet', 'maplibre'], {modules: ['commands', 'data'], offline: true})
 *
 * options.modules  extra mxn modules: commands, data, geocoder, interactive, directions, 3d ...
 * options.force    try even if the provider is marked discontinued / needs a missing key
 */
mxn.load = function (spec, options) {
	options = options || {};
	if (typeof options.offline === 'boolean') { mxn.config.offline = options.offline; }
	var specs = Array.isArray(spec) ? spec : String(spec).split(',');
	var modules = options.modules || [];
	var chain = Promise.resolve();
	var results = [];
	specs.forEach(function (s) {
		chain = chain.then(function () {
			return mxn.loadProvider(s.trim(), modules, options).then(function (r) { results.push(r); });
		});
	});
	return chain.then(function () { return results; });
};

mxn.loadProvider = function (spec, modules, options) {
	options = options || {};
	if (!mxn.libs) {
		return Promise.reject(new Error('mxn.libs.js is not loaded'));
	}
	return mxn.keys.ready.then(function () { return loadProviderNow(spec, modules, options); });
};

function loadProviderNow(spec, modules, options) {
	var r = mxn.libs.resolve(spec);
	var isModule = function (e) { return (e.js || []).some(function (a) { return a.type === 'module'; }); };
	// browsers do not load local ES modules from file:// pages: offline on file:// uses a classic-script version
	if (typeof location !== 'undefined' && location.protocol === 'file:' && (options.offline || mxn.config.offline) && isModule(r.entry)) {
		var alt = Object.keys(r.provider.versions).filter(function (v) {
			var e = r.provider.versions[v];
			return (e.js || []).length && !isModule(e) && (e.status || r.provider.status) !== 'discontinued';
		})[0];
		if (alt) {
			if (window.console) { console.info('mxn: ' + r.provider.name + ' ' + r.version + ' is an ES module, which file:// pages cannot load from disk -- using ' + alt); }
			r = mxn.libs.resolve(r.providerId + '@' + alt);
		}
	}
	var problem = mxn.libs.check(r);
	if (problem && !options.force) {
		return Promise.reject(problem);
	}
	if (options.offline && r.provider.offline !== 'bundle' && !options.force) {
		return Promise.reject(mxn.ProviderError(r.provider.name + ' cannot run offline: ' + mxn.libs.offlineText(r.provider), 'online-only', r));
	}
	var version = r.version;
	var assets = r.entry.css.concat(r.entry.js);
	// settings an SDK reads while it loads (AMap's security code)
	var prepare = r.entry.prepare || r.provider.prepare;
	if (prepare) { prepare(r); }
	var chain = Promise.resolve();
	// css in parallel, scripts in order (later scripts depend on earlier ones)
	r.entry.css.forEach(function (a) { loadAsset(a, r.provider, version); });
	r.entry.js.forEach(function (a) {
		chain = chain.then(function () { return loadAsset(a, r.provider, version); });
	});
	return chain.then(function () {
		var ready = r.entry.ready || r.provider.ready;
		return ready ? ready(r) : null;
	}).then(function () {
		return mxn.loadImplementation(r, modules);
	}).then(function () {
		r.assets = assets.map(function (a) { return assetUrl(a, r.provider, version); });
		return r;
	});
}

/**
 * Loads the mxn implementation files for a resolved provider: mxn.core.js, the provider core and
 * each requested module (generic file mxn.<module>.js + provider file <module>/mxn.<impl>.<module>.js
 * when the registry says it exists).
 */
mxn.loadImplementation = function (r, modules) {
	var files = [];
	var impl = r.impl;
	modules = (modules || []).slice();
	// the commands module draws its graphics in a data layer: load data first
	if (modules.indexOf('commands') >= 0) {
		['data', 'geocoder', 'directions', '3d'].forEach(function (m) { if (modules.indexOf(m) < 0) { modules.push(m); } });
	}
	modules.sort(function (a, b) { return (a === 'data' ? -1 : 0) - (b === 'data' ? -1 : 0); });
	if (!mxn.Mapstraction) { files.push('mxn.core.js'); }
	if (!mxn.BaseMapProviders) { files.push('mxn.basemap.js'); }
	(modules || []).forEach(function (mod) {
		var generic = mxn.libs.modules[mod];
		if (generic && generic.file && !(generic.present && generic.present()) && files.indexOf(generic.file) < 0) { files.push(generic.file); }
	});
	// the implementation and the ones it inherits from (esriv5 -> esriv4 first); skipped when already registered
	// (e.g. bundled in dist/mxn.min.js)
	var chain = mxn.libs.implChain(impl);
	chain.forEach(function (i) {
		var inBundle = (mxn.libs.bundled && mxn.libs.bundled[i]) || [];   // what dist/mxn.min.js already contains
		var own = (mxn.libs.implementations[i] && mxn.libs.implementations[i].modules) || [];
		if (inBundle.indexOf('core') < 0) { files.push('core/mxn.' + i + '.core.js'); }
		(modules || []).forEach(function (mod) { if (own.indexOf(mod) !== -1 && inBundle.indexOf(mod) < 0) { files.push(mxn.libs.moduleFile(mod, i)); } });
	});
	var loadChain = Promise.resolve();
	files.forEach(function (f) {
		loadChain = loadChain.then(function () { return loadImplFile(f); });
	});
	return loadChain.then(function () {
		for (var k = 1; k < chain.length; k++) { mxn.extend(chain[k], chain[k - 1]); }
		if (r.apiId !== impl) {
			mxn.extend(r.apiId, impl, r.provider.overrides ? r.provider.overrides(r) : null);
		}
		mxn.libs.loaded[r.apiId] = r;
	});
};

/**
 * Legacy synchronous autoload: mxn.js?(provider1,provider2,[module1,module2]) -- writes script tags with
 * document.write so the old pages keep working. Called at the end of mxn.libs.js.
 * @private
 */
mxn._legacyAutoload = function (inputProviders, inputModules) {
	var styles = [], scripts = [], core = [], seen = {};
	var tag = function (src, type) {
		if (seen[src]) { return; }
		seen[src] = true;
		if (type === 'module') {
			scripts.push('<script type="module" src="' + src + '"><\/script>');
		}
		else {
			scripts.push('<script src="' + src + '"><\/script>');
		}
	};
	var autoload = inputModules.indexOf('autoload') !== -1;
	var bust = inputModules.indexOf('cacheBust') !== -1 ? '?v=' + Math.random() : '';
	var mods = inputModules.filter(function (m) { return m !== 'autoload' && m !== 'cacheBust' && m !== 'core'; });
	if (!mxn.Mapstraction) { core.push(implBase() + 'mxn.core.js' + bust, implBase() + 'mxn.basemap.js' + bust); }
	mods.forEach(function (m) {
		var g = mxn.libs.modules[m];
		if (!(g && g.present && g.present())) { core.push(implBase() + (g && g.file ? g.file : 'mxn.' + m + '.js') + bust); }
	});
	var extendCalls = [], inheritCalls = [];
	inputProviders.forEach(function (p) {
		var r = mxn.libs.resolve(p);
		var problem = mxn.libs.check(r);
		if (problem) {
			if (window.console) { console.warn(problem.message); }
			if (problem.code === 'discontinued') { return; }
		}
		if (autoload) {
			r.entry.css.forEach(function (a) { styles.push('<link rel="stylesheet" href="' + assetUrl(a, r.provider, r.version) + '" />'); });
			r.entry.js.forEach(function (a) {
				var t = typeof a === 'object' && a.type;
				if (t === 'module' || t === 'callback') {
					if (window.console) { console.warn('mxn: ' + r.apiId + ' needs the asynchronous loader (mxn.load) -- ' + t + ' scripts cannot be document.written'); }
				}
				tag(assetUrl(a, r.provider, r.version), t);
			});
		}
		var chain = mxn.libs.implChain(r.impl);
		chain.forEach(function (i, k) {
			var own = (mxn.libs.implementations[i] && mxn.libs.implementations[i].modules) || [];
			var inBundle = (mxn.libs.bundled && mxn.libs.bundled[i]) || [];
			if (inBundle.indexOf('core') < 0) { core.push(implBase() + 'core/mxn.' + i + '.core.js' + bust); }
			mods.forEach(function (m) { if (own.indexOf(m) !== -1 && inBundle.indexOf(m) < 0) { core.push(implBase() + mxn.libs.moduleFile(m, i) + bust); } });
			if (k > 0) { inheritCalls.push([i, chain[k - 1]]); }
		});
		if (r.apiId !== r.impl) { extendCalls.push([r.apiId, r.impl, p]); }
		mxn.libs.loaded[r.apiId] = r;
	});
	core.forEach(function (src) { tag(src); });
	var html = styles.join('') + scripts.join('');
	if (inheritCalls.length || extendCalls.length) {
		html += '<script>' + inheritCalls.map(function (c) { return 'mxn.extend(' + JSON.stringify(c[0]) + ',' + JSON.stringify(c[1]) + ');'; }).join('') + extendCalls.map(function (c) {
			return 'mxn.extend(' + JSON.stringify(c[0]) + ',' + JSON.stringify(c[1]) + ',mxn.libs.resolve(' + JSON.stringify(c[2]) + ').provider.overrides?mxn.libs.resolve(' + JSON.stringify(c[2]) + ').provider.overrides(mxn.libs.resolve(' + JSON.stringify(c[2]) + ')):null);';
		}).join('') + '<\/script>';
	}
	document.write(html);
};

// Parse our own script tag for the legacy syntax and, if used, make sure mxn.libs.js is loaded first.
(function () {
	var tags = document.getElementsByTagName('script');
	var providers = null, modules = 'core';
	for (var i = tags.length - 1; i >= 0; i--) {
		var src = (tags[i].src || '').replace(/%5B/gi, '[').replace(/%5D/gi, ']').replace(/%20/g, '');
		var match = src.match(/^(.*?)mxn(?:\.min)?\.js(\?\(\[?(.*?)\]?\))?(.*)$/);
		if (match !== null) {
			if (match[3]) {
				var settings = match[3].split(',[');
				providers = settings[0].replace(']', '');
				if (settings[1]) { modules += ',' + settings[1]; }
			}
			break;
		}
	}
	if (providers === null || providers === 'none' || providers === '') {
		mxn._autoloadRequest = null;
	}
	else {
		mxn._autoloadRequest = {
			providers: providers.replace(/ /g, '').split(','),
			modules: modules.replace(/ /g, '').split(',')
		};
	}
	if (!mxn.libs && document.readyState === 'loading' && !window.__mxnBundled) {
		// The registry is a separate file (also used by the tools and the test page). Bundled builds (dist/mxn.js)
		// already contain it, so this only happens with source/ files.
		document.write('<script src="' + mxn.config.base + 'mxn.libs.js"><\/script>');
	}
	else if (mxn.libs && mxn._autoloadRequest) {
		mxn._legacyAutoload(mxn._autoloadRequest.providers, mxn._autoloadRequest.modules);
	}
})();

})();
