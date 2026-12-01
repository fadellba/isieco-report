import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { LEAFLET_CSS, LEAFLET_JS } from '../features/map/leaflet-assets';
import { AppIcon } from './Icon';
import { tapHaptic } from './haptics';
import { COLORS, ELEVATED_SHADOW } from './theme';

export type MapPinTone = 'emerald' | 'amber' | 'sky' | 'orange' | 'rose' | 'indigo';

export interface MapMarkerItem {
  id: string;
  latitude: number;
  longitude: number;
  title?: string;
  subtitle?: string;
  tone?: MapPinTone;
}

export interface MapCoordinates {
  latitude: number;
  longitude: number;
}

interface InteractiveMapProps {
  center?: MapCoordinates | undefined;
  zoom?: number | undefined;
  markers?: MapMarkerItem[] | undefined;
  selectedMarkerId?: string | null | undefined;
  userLocation?: MapCoordinates | null | undefined;
  radiusMeters?: number | undefined;
  pickerMode?: boolean | undefined;
  pickedLocation?: MapCoordinates | null | undefined;
  fitMarkers?: boolean | undefined;
  height?: number | undefined;
  showZoomControls?: boolean | undefined;
  showFitButton?: boolean | undefined;
  gpsLoading?: boolean | undefined;
  onSelectMarker?: ((id: string) => void) | undefined;
  onPickLocation?: ((coords: MapCoordinates) => void) | undefined;
  onRequestGps?: (() => void) | undefined;
  accessibilityLabel?: string | undefined;
}

const DEFAULT_CENTER: MapCoordinates = { latitude: 14.7167, longitude: -17.4677 }; // Dakar

function buildMapHtml(initialCenter: MapCoordinates, initialZoom: number) {
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>${LEAFLET_CSS}</style>
  <style>
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    html, body, #map {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background-color: #E7EEE9;
      background-image:
        linear-gradient(rgba(17, 94, 70, 0.045) 1px, transparent 1px),
        linear-gradient(90deg, rgba(17, 94, 70, 0.045) 1px, transparent 1px);
      background-size: 28px 28px;
      touch-action: none;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .leaflet-control-attribution {
      font-size: 8.5px !important;
      background: rgba(255, 255, 255, 0.85) !important;
      color: #4F615A !important;
      padding: 1px 6px !important;
      border-top-left-radius: 8px !important;
      box-shadow: none !important;
    }
    .isieco-pin-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.18s ease;
    }
    .isieco-pin-wrap.is-selected {
      transform: scale(1.18) translateY(-2px);
    }
    .isieco-user-dot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #0284C7;
      border: 3px solid #FFFFFF;
      box-shadow: 0 0 0 6px rgba(2, 132, 199, 0.22), 0 4px 10px rgba(0, 0, 0, 0.22);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>${LEAFLET_JS}</script>
  <script>
    (function () {
      var TONE_HEX = {
        emerald: '#059669',
        amber: '#D97706',
        sky: '#0284C7',
        orange: '#EA580C',
        rose: '#E11D48',
        indigo: '#4F46E5'
      };

      function post(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }

      var map = L.map('map', {
        zoomControl: false,
        attributionControl: true,
        tap: true
      }).setView([${initialCenter.latitude}, ${initialCenter.longitude}], ${initialZoom});

      map.attributionControl.setPrefix(false);

      var voyagerLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 19,
        attribution: '© OpenStreetMap · CARTO'
      });

      var osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap'
      });

      var fallbackTriggered = false;
      var tileErrors = 0;
      voyagerLayer.on('tileerror', function () {
        tileErrors += 1;
        if (!fallbackTriggered && tileErrors >= 3) {
          fallbackTriggered = true;
          map.removeLayer(voyagerLayer);
          osmLayer.addTo(map);
        }
      });
      voyagerLayer.addTo(map);

      var markersLayer = L.layerGroup().addTo(map);
      var userLayer = L.layerGroup().addTo(map);
      var pickerMarker = null;
      var isPickerMode = false;
      var hasAutoFitted = false;
      var lastCenterKey = '';

      function pinSvg(fill, selected) {
        var ring = selected
          ? '<circle cx="18" cy="18" r="16" fill="' + fill + '" fill-opacity="0.24"/>'
          : '';
        return '<div class="isieco-pin-wrap' + (selected ? ' is-selected' : '') + '">' +
          '<svg width="36" height="44" viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          ring +
          '<path d="M18 4C11.37 4 6 9.37 6 16C6 24.5 18 39 18 39C18 39 30 24.5 30 16C30 9.37 24.63 4 18 4Z" fill="' + fill + '" stroke="#FFFFFF" stroke-width="2.5"/>' +
          '<circle cx="18" cy="16" r="4.8" fill="#FFFFFF"/>' +
          '</svg>' +
        '</div>';
      }

      map.on('click', function (e) {
        if (!isPickerMode) return;
        var lat = Number(e.latlng.lat.toFixed(6));
        var lng = Number(e.latlng.lng.toFixed(6));
        post({ type: 'PICK_LOCATION', latitude: lat, longitude: lng });
      });

      window.__isiecoAction = function (action) {
        if (!action || !action.type) return;
        if (action.type === 'ZOOM_IN') {
          map.zoomIn();
        } else if (action.type === 'ZOOM_OUT') {
          map.zoomOut();
        } else if (action.type === 'SET_VIEW' && action.latitude != null && action.longitude != null) {
          map.flyTo([action.latitude, action.longitude], action.zoom || map.getZoom(), { duration: 0.45 });
        } else if (action.type === 'FIT_ALL') {
          var bounds = [];
          markersLayer.eachLayer(function (l) {
            if (l.getLatLng) bounds.push(l.getLatLng());
          });
          if (pickerMarker) bounds.push(pickerMarker.getLatLng());
          if (bounds.length === 1) {
            map.flyTo(bounds[0], 15, { duration: 0.45 });
          } else if (bounds.length > 1) {
            map.flyToBounds(L.latLngBounds(bounds), { padding: [42, 42], maxZoom: 16, duration: 0.45 });
          }
        }
      };

      window.__isiecoApply = function (state) {
        isPickerMode = Boolean(state.pickerMode);

        markersLayer.clearLayers();
        var bounds = [];
        var list = Array.isArray(state.markers) ? state.markers : [];
        for (var i = 0; i < list.length; i++) {
          var item = list[i];
          var isSelected = state.selectedMarkerId === item.id;
          var color = TONE_HEX[item.tone || 'emerald'] || TONE_HEX.emerald;
          var icon = L.divIcon({
            className: '',
            html: pinSvg(color, isSelected),
            iconSize: [36, 44],
            iconAnchor: [18, 39]
          });
          var m = L.marker([item.latitude, item.longitude], {
            icon: icon,
            zIndexOffset: isSelected ? 900 : 100
          });
          (function (id) {
            m.on('click', function () {
              post({ type: 'SELECT_MARKER', id: id });
            });
          })(item.id);
          m.addTo(markersLayer);
          bounds.push([item.latitude, item.longitude]);
        }

        userLayer.clearLayers();
        if (state.userLocation) {
          var uLat = state.userLocation.latitude;
          var uLon = state.userLocation.longitude;
          if (state.radiusMeters) {
            L.circle([uLat, uLon], {
              radius: state.radiusMeters,
              color: '#115E46',
              weight: 1.5,
              opacity: 0.45,
              fillColor: '#10B981',
              fillOpacity: 0.08
            }).addTo(userLayer);
          }
          var uIcon = L.divIcon({
            className: '',
            html: '<div class="isieco-user-dot"></div>',
            iconSize: [18, 18],
            iconAnchor: [9, 9]
          });
          L.marker([uLat, uLon], { icon: uIcon, zIndexOffset: 500 }).addTo(userLayer);
        }

        if (state.pickerMode && state.pickedLocation) {
          var pLatLng = [state.pickedLocation.latitude, state.pickedLocation.longitude];
          var pIcon = L.divIcon({
            className: '',
            html: pinSvg('#115E46', true),
            iconSize: [36, 44],
            iconAnchor: [18, 39]
          });
          if (!pickerMarker) {
            pickerMarker = L.marker(pLatLng, { icon: pIcon, draggable: true, zIndexOffset: 1000 }).addTo(map);
            pickerMarker.on('dragend', function () {
              var pos = pickerMarker.getLatLng();
              post({
                type: 'PICK_LOCATION',
                latitude: Number(pos.lat.toFixed(6)),
                longitude: Number(pos.lng.toFixed(6))
              });
            });
          } else {
            pickerMarker.setLatLng(pLatLng);
            pickerMarker.setIcon(pIcon);
          }
        } else if (pickerMarker) {
          map.removeLayer(pickerMarker);
          pickerMarker = null;
        }

        var centerKey = state.center ? (state.center.latitude.toFixed(5) + ',' + state.center.longitude.toFixed(5) + ',' + (state.zoom || '')) : '';
        if (state.fitMarkers && bounds.length > 0 && !hasAutoFitted) {
          hasAutoFitted = true;
          if (bounds.length === 1) {
            map.setView(bounds[0], 15);
          } else {
            map.fitBounds(bounds, { padding: [42, 42], maxZoom: 16 });
          }
        } else if (state.center && centerKey !== lastCenterKey) {
          lastCenterKey = centerKey;
          map.flyTo([state.center.latitude, state.center.longitude], state.zoom || map.getZoom(), { duration: 0.45 });
        }
      };

      post({ type: 'READY' });
    })();
  </script>
</body>
</html>`;
}

export function InteractiveMap({
  center = DEFAULT_CENTER,
  zoom = 13,
  markers = [],
  selectedMarkerId = null,
  userLocation = null,
  radiusMeters,
  pickerMode = false,
  pickedLocation = null,
  fitMarkers = false,
  height = 280,
  showZoomControls = true,
  showFitButton = true,
  gpsLoading = false,
  onSelectMarker,
  onPickLocation,
  onRequestGps,
  accessibilityLabel = 'Carte interactive ISIECO',
}: InteractiveMapProps) {
  const webViewRef = useRef<WebView>(null);
  const [ready, setReady] = useState(false);

  const initialHtml = useMemo(
    () => buildMapHtml(center, zoom),
    // Keep HTML immutable after mount so prop updates happen smoothly via injectJavaScript
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!ready) return;
    const payload = {
      center,
      zoom,
      markers,
      selectedMarkerId,
      userLocation,
      radiusMeters,
      pickerMode,
      pickedLocation,
      fitMarkers,
    };
    webViewRef.current?.injectJavaScript(
      `window.__isiecoApply && window.__isiecoApply(${JSON.stringify(payload)}); true;`,
    );
  }, [
    ready,
    center,
    zoom,
    markers,
    selectedMarkerId,
    userLocation,
    radiusMeters,
    pickerMode,
    pickedLocation,
    fitMarkers,
  ]);

  function sendAction(action: Record<string, unknown>) {
    if (!ready) return;
    webViewRef.current?.injectJavaScript(
      `window.__isiecoAction && window.__isiecoAction(${JSON.stringify(action)}); true;`,
    );
  }

  function handleMessage(event: WebViewMessageEvent) {
    try {
      const parsed = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        id?: string;
        latitude?: number;
        longitude?: number;
      };
      if (parsed.type === 'READY') {
        setReady(true);
      } else if (parsed.type === 'SELECT_MARKER' && parsed.id) {
        tapHaptic();
        onSelectMarker?.(parsed.id);
      } else if (
        parsed.type === 'PICK_LOCATION' &&
        typeof parsed.latitude === 'number' &&
        typeof parsed.longitude === 'number'
      ) {
        tapHaptic();
        onPickLocation?.({ latitude: parsed.latitude, longitude: parsed.longitude });
      }
    } catch {
      // Ignore malformed messages
    }
  }

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={{
        height,
        width: '100%',
        overflow: 'hidden',
        borderRadius: 24,
        borderWidth: 1,
        borderColor: '#DCE5DE',
        backgroundColor: '#E7EEE9',
        position: 'relative',
      }}
    >
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: initialHtml }}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        overScrollMode="never"
        bounces={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        style={{ flex: 1, backgroundColor: '#E7EEE9' }}
      />

      {!ready ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            inset: 0,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#E7EEE9',
          }}
        >
          <ActivityIndicator color={COLORS.forest} size="small" />
          <Text style={{ marginTop: 8, fontSize: 11, fontWeight: '700', color: COLORS.ink500 }}>
            Chargement de la carte…
          </Text>
        </View>
      ) : null}

      {/* Floating top-left picker hint */}
      {pickerMode ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            borderRadius: 999,
            backgroundColor: 'rgba(10, 46, 35, 0.88)',
            paddingHorizontal: 12,
            paddingVertical: 6,
          }}
        >
          <AppIcon name="pin" size={13} color="#6EE7B7" />
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#FFFFFF' }}>
            Touchez la carte pour placer le repère
          </Text>
        </View>
      ) : null}

      {/* Floating right controls */}
      <View
        style={{
          position: 'absolute',
          top: 12,
          right: 12,
          gap: 8,
          alignItems: 'center',
        }}
      >
        {showZoomControls ? (
          <View
            style={{
              borderRadius: 14,
              backgroundColor: 'rgba(255,255,255,0.96)',
              borderWidth: 1,
              borderColor: '#E4EBE6',
              overflow: 'hidden',
              ...ELEVATED_SHADOW,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Zoom avant"
              onPress={() => {
                tapHaptic();
                sendAction({ type: 'ZOOM_IN' });
              }}
              style={{
                width: 38,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
                borderBottomWidth: 1,
                borderBottomColor: '#EBF0EC',
              }}
            >
              <Text
                style={{ fontSize: 18, fontWeight: '700', color: COLORS.ink900, lineHeight: 20 }}
              >
                +
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Zoom arrière"
              onPress={() => {
                tapHaptic();
                sendAction({ type: 'ZOOM_OUT' });
              }}
              style={{
                width: 38,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{ fontSize: 18, fontWeight: '700', color: COLORS.ink900, lineHeight: 20 }}
              >
                −
              </Text>
            </Pressable>
          </View>
        ) : null}

        {showFitButton && markers.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Recentrer sur les marqueurs"
            onPress={() => {
              tapHaptic();
              sendAction({ type: 'FIT_ALL' });
            }}
            style={{
              width: 38,
              height: 38,
              borderRadius: 14,
              backgroundColor: 'rgba(255,255,255,0.96)',
              borderWidth: 1,
              borderColor: '#E4EBE6',
              alignItems: 'center',
              justifyContent: 'center',
              ...ELEVATED_SHADOW,
            }}
          >
            <AppIcon name="maximize" size={16} color={COLORS.forest} />
          </Pressable>
        ) : null}

        {onRequestGps ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Centrer sur ma position GPS"
            disabled={gpsLoading}
            onPress={() => {
              tapHaptic();
              onRequestGps();
            }}
            style={{
              width: 38,
              height: 38,
              borderRadius: 14,
              backgroundColor: userLocation ? COLORS.forest : 'rgba(255,255,255,0.96)',
              borderWidth: 1,
              borderColor: userLocation ? COLORS.forest : '#E4EBE6',
              alignItems: 'center',
              justifyContent: 'center',
              ...ELEVATED_SHADOW,
            }}
          >
            {gpsLoading ? (
              <ActivityIndicator size="small" color={userLocation ? '#FFFFFF' : COLORS.forest} />
            ) : (
              <AppIcon
                name="crosshair"
                size={17}
                color={userLocation ? '#FFFFFF' : COLORS.forest}
              />
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
