mxn.register('glosm', {	

  Mapstraction: {
		
	init: function(element, api){

		/*if (typeof Melown === 'undefined') {
			throw new Error(api + ' map script not imported');
		}*/
			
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
			
		var osm_attr = 'Map data &copy; <a href="http://openstreetmap.org">OpenStreetMap</a> contributors';
		var glosm_attr = osm_attr + ', Imagery &copy; 2012 <a href="http://openstreetmap.org/user/AMDmi3">AMDmi3</a>, coverage: Moscow, Saint Petersburg (Russia). Last updated: 2012-03-22';

		var glosm_layer = L.tileLayer('http://glosm.amdmi3.ru/tiles/{z}/{x}/{y}.png', { attribution: glosm_attr, maxZoom: 18 });
		var glosm_old_layer = L.tileLayer('http://glosm.amdmi3.ru/tiles.old/{z}/{x}/{y}.png', { attribution: glosm_attr, maxZoom: 18 });
		var mapnik_layer = L.tileLayer('http://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: osm_attr, maxZoom: 18 });

		map = L.map('map', { center: new L.LatLng(55.747, 37.68), zoom: 11, layers: [glosm_layer]});
		map.addControl(new L.Control.Permalink());

		L.control.layers( {
			"glosm": glosm_layer,
			"glosm (old set)": glosm_old_layer,
			"Mapnik": mapnik_layer,
		} ).addTo(map);
				
		this.maps[api] = map;	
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

