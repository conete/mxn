mxn.register('mapiator', {	

	Mapstraction: {
	
	init: function(element, api){
		// must use <meta name="referrer" content="no-referrer" /> in HTML
		var self = this;
		
		/*if (typeof jump === 'undefined') {
			throw new Error(api + ' map script not imported');
		}*/

		this.controls = {
			pan: null,
			zoom: null,
			overview: null,
			scale: null,
			map_type: null
		};
		
		/*
		this.layers = {};
		this.overlays = {};
		*/
		//TODO: add the proper maps
		this.currentMapType = mxn.Mapstraction.ROAD;
		this.defaultBaseMaps = [
			{
				mxnType: mxn.Mapstraction.ROAD,
				providerType: 'mxn.BaseMapProviders.Esri',
				nativeType: false
			},
			{
				mxnType: mxn.Mapstraction.SATELLITE,
				providerType: 'mxn.BaseMapProviders.Esri.WorldImagery',
				nativeType: false
			},
			{
				mxnType: mxn.Mapstraction.HYBRID,
				providerType: 'mxn.BaseMapProviders.Esri.WorldTopoMap',
				nativeType: false
			},
			{
				mxnType: mxn.Mapstraction.PHYSICAL,
				providerType: 'mxn.BaseMapProviders.Esri.WorldPhysical',
				nativeType: false
			}
		];			
		
		//this.initBaseMaps();		
	
		var map = new Mapiator.Map(element.id);
		map.setZoomLevel( 3 );
		map.setCenter(48.0, 10.0); // latitude, longitude
		
		var test = document.createElement('div');
		test.innerHTML = "Cryss";
		test.style.backgroundColor = "red";
		test.onclick = function(){
			alert('Hey, you have found Atlantis!');
		};
		// set an id so the element can be styled with CSS easily:
		test.id = 'test_poi';
		map.overlayLayer.addElement(test, 49, -12.0);
		
		var path = new Mapiator.Path([
			[52.518333, 13.408333], // Berlin
			[50.846667, 4.3525], // Brussels
			[48.862222, 2.350833], // Paris
			[47.378886, 8.540007], // Zurich
			[41.883333, 12.483333] // Rome
		]);
		path.strokeWidth = 3;
		path.strokeStyle = 'rgba(0, 0, 200, 0.9)';
		map.addElement( path );
		
		var poly = Mapiator.parseWKT( "Polygon (7 50, 10 50, 9.5756 48.1371)" );
		poly.fillStyle = 'rgba(0, 0, 100, 0.5)';
		map.addElement( poly );
		
		map.redraw();


		
		this.maps[api] = map;
		this.layers = {};		
		this.loaded[api] = true;
		
	},
	
	disableScrollWheelZoom: function () {
		//this.controls.navigation.disableZoomWheel();
	},

	enableDragging: function () {
		//this.controls.navigation.activate();
	},
	
	enableDoubleClickZoom: function () {
		//null function as this is handled by checking the options in the event handler
	},


},

LatLonPoint: {		

},

Marker: {	
},

Polyline: {	

},

TileMap: {
}

});