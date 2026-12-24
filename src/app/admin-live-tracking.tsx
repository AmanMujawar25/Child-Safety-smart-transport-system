import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    SafeAreaView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { WebView } from "react-native-webview";
import { auth, db } from "../../firebase";

type LiveBus = {
  id: string;
  tripId?: string;
  driverId?: string;
  busNumber?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
  active?: boolean;
  updatedAt?: any;
};

const COLORS = {
  primary: "#246BFD",
  dark: "#172B4D",
  background: "#F4F7FC",
  white: "#FFFFFF",
  text: "#243247",
  muted: "#8290A5",
  border: "#E8EDF5",
  green: "#16A36A",
  red: "#E34D59",
  orange: "#E99A25",
  lightBlue: "#EAF1FF",
  lightGreen: "#E8F8F0",
  lightRed: "#FFF0F0",
};

const MAP_HTML = `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
  <link
    rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
  />
  <style>
    * { margin: 0; padding: 0; }
    html, body, #map { width: 100%; height: 100%; }
    .bus-marker {
      width: 38px;
      height: 38px;
      background: #246BFD;
      border: 3px solid white;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-size: 19px;
      box-shadow: 0 2px 9px rgba(0,0,0,.3);
    }
    .leaflet-popup-content-wrapper {
      border-radius: 10px;
    }
    .popup-title {
      font-weight: bold;
      font-size: 14px;
      color: #172B4D;
    }
    .popup-sub {
      font-size: 12px;
      color: #8290A5;
      margin-top: 4px;
    }
  </style>
</head>
<body>
  <div id="map"></div>

  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const map = L.map('map').setView([18.5204, 73.8567], 12);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    const markers = {};

    function createIcon() {
      return L.divIcon({
        className: '',
        html: '<div class="bus-marker">🚌</div>',
        iconSize: [38, 38],
        iconAnchor: [19, 19]
      });
    }

    window.updateBuses = function(buses) {
      const activeIds = [];

      buses.forEach(function(bus) {
        const lat = Number(bus.latitude);
        const lng = Number(bus.longitude);

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;

        activeIds.push(bus.id);

        const popup =
          '<div class="popup-title">' +
          (bus.busNumber || 'School Bus') +
          '</div>' +
          '<div class="popup-sub">' +
          (bus.driverName || 'Driver information unavailable') +
          '</div>';

        if (markers[bus.id]) {
          markers[bus.id].setLatLng([lat, lng]);
          markers[bus.id].setPopupContent(popup);
        } else {
          markers[bus.id] = L.marker([lat, lng], {
            icon: createIcon()
          }).addTo(map).bindPopup(popup);

          markers[bus.id].on('click', function() {
            window.ReactNativeWebView.postMessage(bus.id);
          });
        }
      });

      Object.keys(markers).forEach(function(id) {
        if (!activeIds.includes(id)) {
          map.removeLayer(markers[id]);
          delete markers[id];
        }
      });

      if (activeIds.length > 0) {
        const points = activeIds.map(function(id) {
          return markers[id].getLatLng();
        });

        if (points.length === 1) {
          map.setView(points[0], 15);
        } else {
          map.fitBounds(L.latLngBounds(points), { padding: [35, 35] });
        }
      }
    };

    window.focusBus = function(id) {
      if (markers[id]) {
        map.flyTo(markers[id].getLatLng(), 16);
        markers[id].openPopup();
      }
    };

    window.ReactNativeWebView = window.ReactNativeWebView || {};
  </script>
</body>
</html>
`;

function formatUpdatedAt(value: any) {
  if (!value) return "Time unavailable";

  try {
    const date = value?.toDate ? value.toDate() : new Date(value);

    if (Number.isNaN(date.getTime())) return "Time unavailable";

    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Time unavailable";
  }
}

export default function AdminLiveTracking() {
  const [locations, setLocations] = useState<LiveBus[]>([]);
  const [drivers, setDrivers] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const webViewRef = useRef<WebView>(null);

  useEffect(() => {
    let unsubscribeLocations: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace("/login");
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, "users", user.uid));

        if (
          !adminSnap.exists() ||
          String(adminSnap.data().role || "").toLowerCase() !== "admin"
        ) {
          Alert.alert("Access denied", "Only admins can access this page.");
          router.replace("/login");
          return;
        }

        unsubscribeLocations = onSnapshot(
          collection(db, "live_locations"),
          (snapshot) => {
            const list = snapshot.docs.map((item) => ({
              id: item.id,
              ...item.data(),
            })) as LiveBus[];

            list.sort((a, b) => {
              const aTime = a.updatedAt?.toMillis?.() || 0;
              const bTime = b.updatedAt?.toMillis?.() || 0;
              return bTime - aTime;
            });

            setLocations(list);
            setLoading(false);

            const driverIds = [
              ...new Set(
                list
                  .map((bus) => bus.driverId)
                  .filter((id): id is string => Boolean(id)),
              ),
            ];

            driverIds.forEach(async (driverId) => {
              try {
                const driverSnap = await getDoc(doc(db, "users", driverId));

                if (driverSnap.exists()) {
                  setDrivers((prev) => ({
                    ...prev,
                    [driverId]: driverSnap.data(),
                  }));
                }
              } catch (error) {
                console.log("Driver information error:", error);
              }
            });
          },
          (error) => {
            console.log("Live location listener error:", error);
            setLoading(false);
            Alert.alert(
              "Live Tracking Error",
              "Unable to read live locations. Please check Firestore permissions.",
            );
          },
        );
      } catch (error) {
        console.log("Admin verification error:", error);
        setLoading(false);
        Alert.alert("Error", "Unable to verify admin account.");
      }
    });

    return () => {
      unsubscribeAuth();
      unsubscribeLocations?.();
    };
  }, []);

  const getDriverName = (bus: LiveBus) => {
    if (!bus.driverId) return "Driver not available";

    const driver = drivers[bus.driverId];

    return (
      driver?.name || driver?.displayName || "Driver information unavailable"
    );
  };

  const activeLocations = useMemo(
    () =>
      locations.filter(
        (bus) =>
          bus.active === true &&
          typeof bus.latitude === "number" &&
          typeof bus.longitude === "number",
      ),
    [locations],
  );

  const inactiveCount = locations.filter((bus) => bus.active !== true).length;

  const selectedBus = locations.find((bus) => bus.id === selectedId);

  const mapBuses = useMemo(
    () =>
      activeLocations.map((bus) => ({
        id: bus.id,
        busNumber: bus.busNumber || "School Bus",
        driverName: getDriverName(bus),
        latitude: bus.latitude,
        longitude: bus.longitude,
      })),
    [activeLocations, drivers],
  );

  useEffect(() => {
    if (!mapReady) return;

    const payload = JSON.stringify(mapBuses).replace(/</g, "\\u003c");

    webViewRef.current?.injectJavaScript(`
      if (window.updateBuses) {
        window.updateBuses(${payload});
      }
      true;
    `);
  }, [mapBuses, mapReady]);

  useEffect(() => {
    if (!mapReady || !selectedId) return;

    const safeId = JSON.stringify(selectedId);

    webViewRef.current?.injectJavaScript(`
      if (window.focusBus) {
        window.focusBus(${safeId});
      }
      true;
    `);
  }, [selectedId, mapReady]);

  const renderBus = ({ item }: { item: LiveBus }) => {
    const isActive = item.active === true;
    const isSelected = selectedId === item.id;

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setSelectedId(item.id)}
        style={[styles.busCard, isSelected && styles.selectedBusCard]}
      >
        <View style={styles.busCardTop}>
          <View style={styles.busIcon}>
            <Ionicons name="bus" size={23} color={COLORS.primary} />
          </View>

          <View style={{ flex: 1, marginLeft: 11 }}>
            <Text style={styles.busNumber}>
              {item.busNumber || "School Bus"}
            </Text>
            <Text style={styles.driverName}>{getDriverName(item)}</Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              isActive ? styles.activeBadge : styles.inactiveBadge,
            ]}
          >
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: isActive ? COLORS.green : COLORS.red,
                },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: isActive ? COLORS.green : COLORS.red },
              ]}
            >
              {isActive ? "Active" : "Inactive"}
            </Text>
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={16} color={COLORS.muted} />
          <Text style={styles.locationText}>
            {typeof item.latitude === "number" &&
            typeof item.longitude === "number"
              ? `${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}`
              : "Location unavailable"}
          </Text>
        </View>

        <View style={styles.locationRow}>
          <Ionicons name="time-outline" size={16} color={COLORS.muted} />
          <Text style={styles.locationText}>
            Updated: {formatUpdatedAt(item.updatedAt)}
          </Text>
        </View>

        {isActive && (
          <View style={styles.viewMapRow}>
            <Text style={styles.viewMapText}>View on map</Text>
            <Ionicons name="arrow-forward" size={15} color={COLORS.primary} />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.white} />
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading live locations...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.white} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.dark} />
        </TouchableOpacity>

        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.headerTitle}>Live Bus Tracking</Text>
          <Text style={styles.headerSubtitle}>SafeRide School Transport</Text>
        </View>

        <View style={styles.headerIcon}>
          <Ionicons name="navigate" size={21} color={COLORS.primary} />
        </View>
      </View>

      <FlatList
        data={locations}
        keyExtractor={(item) => item.id}
        renderItem={renderBus}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <>
            <View style={styles.welcome}>
              <Text style={styles.welcomeTitle}>Transport Monitoring</Text>
              <Text style={styles.welcomeSubtitle}>
                Monitor buses sharing their location.
              </Text>
            </View>

            {/* Stats */}
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <View style={styles.statIconBlue}>
                  <Ionicons name="bus" size={21} color={COLORS.primary} />
                </View>
                <Text style={styles.statNumber}>{locations.length}</Text>
                <Text style={styles.statLabel}>Total Locations</Text>
              </View>

              <View style={styles.statCard}>
                <View style={styles.statIconGreen}>
                  <Ionicons name="radio" size={21} color={COLORS.green} />
                </View>
                <Text style={styles.statNumber}>{activeLocations.length}</Text>
                <Text style={styles.statLabel}>Active Buses</Text>
              </View>

              <View style={styles.statCard}>
                <View style={styles.statIconRed}>
                  <Ionicons name="pause-circle" size={21} color={COLORS.red} />
                </View>
                <Text style={styles.statNumber}>{inactiveCount}</Text>
                <Text style={styles.statLabel}>Inactive</Text>
              </View>
            </View>

            {/* Map */}
            <View style={styles.mapSectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Live Map</Text>
                <Text style={styles.sectionSubtitle}>
                  OpenStreetMap · Live location markers
                </Text>
              </View>

              <View style={styles.liveBadge}>
                <View style={styles.liveDot} />
                <Text style={styles.liveBadgeText}>LIVE</Text>
              </View>
            </View>

            <View style={styles.mapContainer}>
              <WebView
                ref={webViewRef}
                source={{ html: MAP_HTML }}
                originWhitelist={["*"]}
                javaScriptEnabled
                domStorageEnabled
                onLoadEnd={() => setMapReady(true)}
                onMessage={(event) => {
                  setSelectedId(event.nativeEvent.data);
                }}
                style={styles.map}
              />
            </View>

            {selectedBus && (
              <View style={styles.selectedInfo}>
                <View style={styles.selectedInfoIcon}>
                  <Ionicons name="bus" size={20} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedBusTitle}>
                    {selectedBus.busNumber || "School Bus"}
                  </Text>
                  <Text style={styles.selectedBusSubtitle}>
                    {getDriverName(selectedBus)}
                  </Text>
                  <Text style={styles.selectedBusSubtitle}>
                    {typeof selectedBus.latitude === "number" &&
                    typeof selectedBus.longitude === "number"
                      ? `${selectedBus.latitude.toFixed(5)}, ${selectedBus.longitude.toFixed(5)}`
                      : "Location unavailable"}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setSelectedId(null)}>
                  <Ionicons
                    name="close-circle"
                    size={22}
                    color={COLORS.muted}
                  />
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Bus Locations</Text>
              <Text style={styles.resultCount}>{locations.length} records</Text>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="location-outline"
                size={38}
                color={COLORS.primary}
              />
            </View>
            <Text style={styles.emptyTitle}>No live locations found</Text>
            <Text style={styles.emptySubtitle}>
              Bus locations will appear here when drivers start sharing their
              GPS location.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.white,
  },
  loadingText: {
    marginTop: 12,
    color: COLORS.muted,
    fontSize: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.white,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.dark,
  },
  headerSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.lightBlue,
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 35,
  },
  welcome: {
    marginTop: 22,
    marginBottom: 16,
  },
  welcomeTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.dark,
  },
  welcomeSubtitle: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 5,
  },
  statsRow: {
    flexDirection: "row",
    gap: 9,
    marginBottom: 23,
  },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.white,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 11,
  },
  statIconBlue: {
    width: 35,
    height: 35,
    borderRadius: 10,
    backgroundColor: COLORS.lightBlue,
    justifyContent: "center",
    alignItems: "center",
  },
  statIconGreen: {
    width: 35,
    height: 35,
    borderRadius: 10,
    backgroundColor: COLORS.lightGreen,
    justifyContent: "center",
    alignItems: "center",
  },
  statIconRed: {
    width: 35,
    height: 35,
    borderRadius: 10,
    backgroundColor: COLORS.lightRed,
    justifyContent: "center",
    alignItems: "center",
  },
  statNumber: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.dark,
    marginTop: 9,
  },
  statLabel: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 3,
  },
  mapSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.dark,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.lightGreen,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: COLORS.green,
    marginRight: 5,
  },
  liveBadgeText: {
    color: COLORS.green,
    fontWeight: "800",
    fontSize: 10,
  },
  mapContainer: {
    height: 270,
    backgroundColor: COLORS.white,
    borderRadius: 15,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  map: {
    flex: 1,
  },
  selectedInfo: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.white,
    padding: 13,
    borderRadius: 12,
    marginTop: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  selectedInfoIcon: {
    width: 39,
    height: 39,
    borderRadius: 10,
    backgroundColor: COLORS.lightBlue,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  selectedBusTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.dark,
  },
  selectedBusSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 24,
    marginBottom: 13,
  },
  resultCount: {
    fontSize: 12,
    color: COLORS.muted,
  },
  busCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  selectedBusCard: {
    borderColor: COLORS.primary,
    borderWidth: 1.5,
  },
  busCardTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  busIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.lightBlue,
    alignItems: "center",
    justifyContent: "center",
  },
  busNumber: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.dark,
  },
  driverName: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
  },
  activeBadge: {
    backgroundColor: COLORS.lightGreen,
  },
  inactiveBadge: {
    backgroundColor: COLORS.lightRed,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    marginRight: 5,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "800",
  },
  cardDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 12,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  locationText: {
    fontSize: 11,
    color: COLORS.text,
    marginLeft: 8,
    flex: 1,
  },
  viewMapRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 5,
  },
  viewMapText: {
    fontSize: 11,
    color: COLORS.primary,
    fontWeight: "800",
    marginRight: 5,
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 38,
  },
  emptyIcon: {
    width: 75,
    height: 75,
    borderRadius: 20,
    backgroundColor: COLORS.lightBlue,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.dark,
    marginTop: 15,
  },
  emptySubtitle: {
    fontSize: 12,
    color: COLORS.muted,
    textAlign: "center",
    marginTop: 7,
    lineHeight: 18,
  },
});
