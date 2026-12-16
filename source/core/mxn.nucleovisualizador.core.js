mxn.register('nucleovisualizador', {	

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
		
		var version=""; //V2_4
		window.IGN_URL_REPOSITORY = "https://componentes.ign.es/NucleoVisualizador" + version;
		
		//this.maps[api] = new OpenLayers.Map(
		( function( $ ) {

	       //alert("ancho:" +  $(window).width() + "alto:" +  $(window).height());
		   //example for API container
		   /*function setSizes() {
			   $(".ign-api-container").height($(window).height()-20);
			   $(".ign-api-container").width($(window).width()-20);
			   $(".ign-api-container").css('margin-top', 0 + 'px');
			   $(".ign-api-container").css('margin-bottom', 0 + 'px');
			   $(".ign-api-container").css('margin-left', 'auto');
			   $(".ign-api-container").css('margin-right', 'auto');
           }
		   //$(window).resize(function() { setSizes(); });		   
		   setSizes();*/
		   

    		var apiMap;
			this.maps[api] = apiMap	= $('#'+element.id).IGN_API_CORE(
    				{
    					completeVectorial : function(event, result) {

    					},
    					divIdMap : 'apiIgn-map',
//     					SRS: "EPSG:4258",
    					SRS: "EPSG:3857",
    					completeVectorial : function(event, result) {
    					},
    					defaultZoom : true,
    					defaultExtension : true,
    					defaultZoomBox : true,
    					defaultSearching : true,
    					defaultTools : true,
    					//possible value: map, image, hybrid
    					baseMap : 'map',
    					minZoomLevel : '',  // '' = 0 
    					maxZoomLevel : ''  // no se puede dejar vacio, hay que poner 0, o '', o "", o null
    					
    				});

    		// Method to get map object reference
    		var objMap = apiMap.IGN_API_CORE("GetMap");
    		// Add new components to the tool box
    		var newControlAddLayers = $('<div id="apiIgn-addNewLayers" class="apiIgn"></div>');
    		// Method "AddNewComponent" to add the new component with title
    		// "Introducir Mapas"
    		apiMap.IGN_API_CORE("AddNewComponent", newControlAddLayers,
    				"Introducir Mapas", "apiIgn-Introducir_Mapas");

    		// Add new components to the tool box
    		var newControlMapLayers = $('<div id="apiIgn-newMapLayers" class="apiIgn"></div>');
    		// Method "AddNewComponent" to add the new component with title "Mapas"
    		apiMap.IGN_API_CORE("AddNewComponent", newControlMapLayers, "Mapas",
    				"apiIgn-Mapas");
    		// Launch IGN_Map_Layers widget invocation
    		var managMapLay = newControlMapLayers.IGN_Map_Layers({
    			map : objMap
    		});
    		jQuery.apiVisualizador.InitMapLayers(newControlMapLayers);
    		// Launch IGN_Service_Layers widget invocation
    		var managLay = newControlAddLayers.IGN_Service_Layers({
    			map : objMap
    		});
    		jQuery.apiVisualizador.InitServiceLayers(newControlAddLayers);
    		

//     		apiMap.IGN_API_CORE("AddNewVector","EPSG:4326","http://rep-gnss.es/files/geojson/visorGNSSdata.geojson","GeoJSON");
//          	apiMap.IGN_API_CORE("AddNewVector","EPSG:4326","http://www.rep-gnss.es/files/regape/red_REGAPE.kml","KML", 0.6);
			apiMap.IGN_API_CORE("AddNewVector","EPSG:4326","http://www.ign.es/resources/concurso/delegacionesIGN.kml","KML");

//     		apiMap.IGN_API_CORE("AddWMSLayers","http://www.ign.es/wms-inspire/cuadriculas");
//         apiMap.IGN_API_CORE("AddNewVectorCluster","EPSG:4258","http://www.ign.es/atom/Resultados2016.kml","KML", 40, false, 0.3);
//         apiMap.IGN_API_CORE("AddNewVectorCluster","EPSG:4326","http://www.rep-gnss.es/files/regape/red_REGAPE.kml","KML", 40, false, 0.3);
//         apiMap.IGN_API_CORE("AddNewVectorCluster","EPSG:4326","http://rep-gnss.es/files/geojson/visorGNSSdata.geojson","GeoJSON", 40, false, 0.085);
      	
        //Load vectorial layer: AddNewVector
//         apiMap.IGN_API_CORE("AddNewVector","EPSG:4326","http://rep-gnss.es/files/geojson/visorGNSSdata.geojson","GeoJSON", 0.085);

 
        jQuery.apiVisualizador.InitSearch($('#'+element.id).data("IGN-IGN_API_CORE"));
        jQuery.apiVisualizador.InitApiCore(apiMap);

// 		 var i = 0;
// 		apiMap.IGN_API_CORE("ActivateLayers",["Cuadriculas MTN50 - ETRS89", "Cuadriculas MTN25 - RegCan95", "Cuadriculas MTN25 - ETRS89"]);
// 		apiMap.IGN_API_CORE("DesactivateLayers",["Cuadriculas MTN50 - ETRS89", "Cuadriculas MTN25 - ETRS89"]);
// 		apiMap.IGN_API_CORE("ActivateLayers",["Cuadriculas MTN50 - ETRS89"]);
		

    })( jQuery );
		
		
	}
	

},

LatLonPoint: {		

},

Marker: {	
	// inherit openlayersv2: Marker-toProprietary, Marker-openBubble, Marker-closeBubble, Marker-hide, Marker-show, Marker-update, 
},

Polyline: {	
	// inherit openlayersv2: Polyline-toProprietary, Polyline-show, Polyline-hide, 

},

TileMap: {
	// inherit openlayersv2: TileMap-addToMapTypeControl, TileMap-removeFromMapTypeControl, TileMap-hide, TileMap-show, TileMap-toProprietary,
}

});

