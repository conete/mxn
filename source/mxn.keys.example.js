/*
 * Copy to source/mxn.keys.js (git-ignored) and load it before mxn.js, or set window.mxnKeys yourself.
 * Never commit real keys. Restrict browser keys by HTTP referrer in each vendor's console.
 * The key names match "key.name" in source/mxn.libs.js.
 */
window.mxnKeys = {
	google: '',       // Google Maps Platform API key
	esri: '',         // ArcGIS location platform API key (optional: classic basemaps work without)
	azure: '',        // Azure Maps subscription key
	here: '',         // HERE platform API key
	apple: '',        // MapKit JS token (JWT)
	mapbox: '',       // Mapbox access token (pk....)
	maptiler: '',     // MapTiler Cloud key
	tomtom: '',       // TomTom developer key
	osmaps: '',       // OS Data Hub project key
	stadia: '',       // Stadia Maps key (not needed on localhost)
	mapquest: '',     // MapQuest key
	microsoftv7: '',  // Bing Maps key (Enterprise only, retiring 2028-06-30)
	yandex: '',       // Yandex JS API key
	baidu: '',        // Baidu AK
	cesium: ''        // Cesium ion token (optional)
};
