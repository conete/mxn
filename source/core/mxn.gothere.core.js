//inherit 
mxn.register('gothere', {	

  Mapstraction: {
		
	init: function(element, api){

		this.layers = {};
		this.defaultBaseMaps = [
				{
					mxnType: mxn.Mapstraction.ROAD,
					providerType: 'mxn.BaseMapProviders.Esri',	//TODO: change to cartociudad
					//http://www.ign.es/wmts/ign-base?layer=IGNBaseTodo&tilematrixset=EPSG%3A3857&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fjpeg&TileMatrix=5&TileCol=19&TileRow=12
					nativeType: false
				},
				{
					mxnType: mxn.Mapstraction.SATELLITE,
					providerType: 'mxn.BaseMapProviders.Esri.WorldImagery', 	//TODO: change to cartociudad
					//http://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&tilematrixset=EPSG%3A3857&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fjpeg&TileMatrix=5&TileCol=14&TileRow=10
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

	
		var me = this;
		var layers = this.layers;		
		var controls;
		var map;
		
		//https://gothere.sg/api/maps/reference.html#GMarker	
		//gothere.load("maps");
        function initialize() {
			alert(1);
            /*if (GBrowserIsCompatible()) {
                // Create the Gothere map object.
            	this.maps[api] = map = new GMap2(document.getElementById(element.id));
            	// Set the center of the map.
            	map.setCenter(new GLatLng(1.29297, 103.8523), 16);
            	// Add zoom controls on the top left of the map.
            	map.addControl(new GSmallMapControl());
            	// Add a scale bar at the bottom left of the map.
            	map.addControl(new GScaleControl());
              }*/
			  
        }
        //gothere.setOnLoadCallback(initialize);
		
		this.maps[api] =  map = new GMap2(document.getElementById(element.id));
		//var center = new GLatLng(1.368405, 103.84779);
		//map.setCenter(center);
		var coordinates = new GLatLng(1.362083, 103.819836);
		map.setCenter(coordinates, 11);
		// Add zoom controls on the top left of the map.
		map.addControl(new GSmallMapControl());
		// Add a scale bar at the bottom left of the map.
		map.addControl(new GScaleControl());
		var marker = new GMarker(coordinates);
		map.addOverlay(marker);
		
		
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

	toProprietary : function() {
		var calon =this.lon;
		var calat = this.lat;   
		return new GLatLng(calat, calon);

	},
	fromProprietary : function(GLatLng) {
		var mlon = this.lon;
		var mlat = this.lat;	   
		return new LatLonPoint (mlat, mlon);
	}
},

Marker: {	
},

Polyline: {	

},

TileMap: {
}

});

