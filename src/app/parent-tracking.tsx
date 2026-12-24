import { Ionicons } from "@expo/vector-icons";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View
} from "react-native";
import { WebView } from "react-native-webview";
import { auth, db } from "../../firebase";

type Trip = {
  id: string;
  driverId?: string;
  busNumber?: string;
  status?: string;
  startedAt?: any;
};

type ParentStop = {
  id: string;
  tripId: string;
  parentId?: string;
  childId?: string;
  childName?: string;
  stopName?: string;
  pickupAddress?: string;
  order?: number;
  status?: string;
  attendanceStatus?: string;
};

type BusLocation = {
  latitude: number;
  longitude: number;
  heading?: number;
  speed?: number;
  updatedAt?: any;
};

const MAP_HTML = `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
  <style>
    html, body, #map {
      height: 100%;
      width: 100%;
      margin: 0;
      padding: 0;
      background: #e8edf5;
    }
    .leaflet-control-attribution {
      font-size: 10px !important;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    function startMap() {
      if (!window.L) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage("MAP_ERROR");
        }
        return;
      }

      const map = L.map("map").setView([18.5204, 73.8567], 13);

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      const busIcon = L.divIcon({
        className: "",
        html:
          '<div style="' +
            'width:52px;height:52px;display:flex;' +
            'align-items:center;justify-content:center;' +
            'background:white;border:2px solid #1769ff;' +
            'border-radius:50%;box-shadow:0 3px 8px #888;' +
          '">' +
            '<svg width="42" height="42" viewBox="0 0 64 64" ' +
            'xmlns="http://www.w3.org/2000/svg">' +
              '<rect x="9" y="9" width="46" height="43" rx="8" ' +
                'fill="#1976D2" stroke="#0D47A1" stroke-width="2"/>' +
              '<rect x="15" y="15" width="34" height="15" rx="3" ' +
                'fill="#DDF4FF"/>' +
              '<path d="M32 15 V30 M15 23 H49" ' +
                'stroke="#1976D2" stroke-width="2"/>' +
              '<rect x="14" y="34" width="36" height="8" rx="2" ' +
                'fill="#FFD54F"/>' +
              '<rect x="14" y="44" width="36" height="4" ' +
                'fill="#FFFFFF"/>' +
              '<circle cx="20" cy="51" r="6" fill="#263238"/>' +
              '<circle cx="44" cy="51" r="6" fill="#263238"/>' +
              '<circle cx="20" cy="51" r="2.5" fill="#CFD8DC"/>' +
              '<circle cx="44" cy="51" r="2.5" fill="#CFD8DC"/>' +
            '</svg>' +
          '</div>',
        iconSize: [56, 56],
        iconAnchor: [28, 28]
      });

      let marker = null;

      window.updateBus = function(lat, lng) {
        lat = Number(lat);
        lng = Number(lng);

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const point = [lat, lng];

        if (!marker) {
          marker = L.marker(point, { icon: busIcon }).addTo(map);
          marker.bindPopup("School Bus - Live Location");
        } else {
          marker.setLatLng(point);
        }

        map.setView(point, 16);
      };

      map.whenReady(function() {
        setTimeout(function() {
          map.invalidateSize();

          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage("MAP_READY");
          }
        }, 400);
      });
    }

    window.addEventListener("load", startMap);
  </script>
</body>
</html>
`;

export default function ParentTrackingScreen() {
  const webViewRef = useRef<WebView>(null);

  const [trip, setTrip] = useState<Trip | null>(null);
  const [parentStops, setParentStops] = useState<ParentStop[]>([]);
  const [location, setLocation] = useState<BusLocation | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const user = auth.currentUser;

    if (!user) {
      setError("Please log in to your parent account.");
      setLoading(false);
      return;
    }

    let tripUnsubscribers: Record<string, () => void> = {};
    let locationUnsubscribe: (() => void) | undefined;
    let activeTripId: string | null = null;
    let stopRecords: ParentStop[] = [];
    const tripCache = new Map<string, Trip>();
    const loadedTripIds = new Set<string>();

    const stopLocationListener = () => {
      locationUnsubscribe?.();
      locationUnsubscribe = undefined;
      activeTripId = null;
      setLocation(null);
    };

    const updateSelectedTrip = () => {
      const allLoaded = [...tripCache.keys()].every((id) =>
        loadedTripIds.has(id),
      );

      if (!allLoaded) return;

      const activeTrip = [...tripCache.values()].find(
        (item) => item.status === "started",
      );

      if (!activeTrip) {
        stopLocationListener();
        setTrip(null);
        setError(
          tripCache.size === 0
            ? "No trip is assigned to your parent account."
            : "No active trip found. The driver must start the trip first.",
        );
        setLoading(false);
        return;
      }

      setTrip(activeTrip);
      setError("");
      setLoading(false);

      if (activeTripId === activeTrip.id) return;

      stopLocationListener();
      activeTripId = activeTrip.id;

      locationUnsubscribe = onSnapshot(
        doc(db, "live_locations", activeTrip.id),
        (locationSnapshot) => {
          if (!locationSnapshot.exists()) {
            setLocation(null);
            setError("Waiting for the driver to share GPS location.");
            return;
          }

          const data = locationSnapshot.data();

          if (
            typeof data.latitude !== "number" ||
            typeof data.longitude !== "number"
          ) {
            setLocation(null);
            setError("The driver's GPS coordinates are invalid.");
            return;
          }

          setLocation({
            latitude: data.latitude,
            longitude: data.longitude,
            heading: data.heading || 0,
            speed: data.speed || 0,
            updatedAt: data.updatedAt,
          });

          setError("");
        },
        (e) => {
          console.error("Parent location listener error:", e.code, e.message);

          setError(
            e.code === "permission-denied"
              ? "Access denied. Check parent access to this trip's live location."
              : "Unable to receive bus location. Check your internet connection.",
          );
        },
      );
    };

    // Find the parent's own assigned stops.
    const parentStopsQuery = query(
      collection(db, "trip_stops"),
      where("parentId", "==", user.uid),
    );

    const stopParentStops = onSnapshot(
      parentStopsQuery,
      (snapshot) => {
        stopRecords = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as ParentStop[];

        stopRecords.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

        setParentStops(stopRecords);

        const tripIds = [
          ...new Set(
            stopRecords
              .map((item) => item.tripId)
              .filter((id): id is string => Boolean(id)),
          ),
        ];

        // Remove listeners for trips no longer linked to this parent.
        Object.keys(tripUnsubscribers).forEach((id) => {
          if (!tripIds.includes(id)) {
            tripUnsubscribers[id]();
            delete tripUnsubscribers[id];
            tripCache.delete(id);
            loadedTripIds.delete(id);
          }
        });

        if (tripIds.length === 0) {
          Object.values(tripUnsubscribers).forEach((unsubscribe) =>
            unsubscribe(),
          );
          tripUnsubscribers = {};
          tripCache.clear();
          loadedTripIds.clear();
          stopLocationListener();
          setTrip(null);
          setLoading(false);
          setError("No trip is assigned to your parent account.");
          return;
        }

        // Listen to each trip connected to this parent's stops.
        tripIds.forEach((id) => {
          if (tripUnsubscribers[id]) return;

          tripUnsubscribers[id] = onSnapshot(
            doc(db, "trips", id),
            (tripSnapshot) => {
              loadedTripIds.add(id);

              if (tripSnapshot.exists()) {
                tripCache.set(id, {
                  id: tripSnapshot.id,
                  ...tripSnapshot.data(),
                } as Trip);
              } else {
                tripCache.delete(id);
              }

              updateSelectedTrip();
            },
            (e) => {
              console.error("Parent trip listener error:", e.code, e.message);
              loadedTripIds.add(id);
              tripCache.delete(id);
              setError(
                e.code === "permission-denied"
                  ? "Access denied. Check the parent's trip permissions."
                  : "Unable to load assigned trip.",
              );
              setLoading(false);
            },
          );
        });
      },
      (e) => {
        console.error("Parent stops listener error:", e.code, e.message);

        setError(
          e.code === "permission-denied"
            ? "Access denied. Allow this parent to read their assigned trip stops."
            : "Unable to load your assigned stops.",
        );
        setLoading(false);
      },
    );

    return () => {
      stopParentStops();
      Object.values(tripUnsubscribers).forEach((unsubscribe) => unsubscribe());
      locationUnsubscribe?.();
    };
  }, []);

  // Update the map whenever Firestore sends new coordinates.
  useEffect(() => {
    if (!mapReady || !location) return;

    const script =
      "if (window.updateBus) {" +
      "window.updateBus(" +
      location.latitude +
      "," +
      location.longitude +
      ");" +
      "}" +
      "true;";

    webViewRef.current?.injectJavaScript(script);
  }, [location, mapReady]);

  const ownChildNames = [
    ...new Set(
      parentStops
        .map((item) => item.childName)
        .filter((name): name is string => Boolean(name)),
    ),
  ];

  const completedStops = parentStops.filter(
    (item) => item.status === "completed",
  ).length;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Live School Bus Tracking</Text>
        <Text style={styles.subtitle}>Follow your child's school journey</Text>
      </View>

      <View style={styles.statusCard}>
        <View
          style={[
            styles.statusDot,
            { backgroundColor: location ? "#159B82" : "#E69A22" },
          ]}
        />
        <Text style={styles.status}>
          {loading
            ? "Finding your assigned bus..."
            : location
              ? "Bus location is live"
              : error || "Waiting for driver GPS"}
        </Text>
      </View>

      {trip?.busNumber ? (
        <View style={styles.busCard}>
          <View style={styles.busIcon}>
            <Ionicons name="bus" size={25} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.busLabel}>ASSIGNED SCHOOL BUS</Text>
            <Text style={styles.busNumber}>{trip.busNumber}</Text>
          </View>
          <View style={styles.tripStatus}>
            <Text style={styles.tripStatusText}>ON TRIP</Text>
          </View>
        </View>
      ) : null}

      {ownChildNames.length > 0 && (
        <View style={styles.childrenCard}>
          <Text style={styles.cardTitle}>Your Child / Children</Text>
          <Text style={styles.childrenNames}>{ownChildNames.join(", ")}</Text>
          <Text style={styles.progressText}>
            {completedStops}/{parentStops.length} assigned pickup stops
            completed
          </Text>
        </View>
      )}

      <View style={styles.mapContainer}>
        <WebView
          ref={webViewRef}
          source={{ html: MAP_HTML }}
          style={styles.map}
          originWhitelist={["*"]}
          javaScriptEnabled
          domStorageEnabled
          onMessage={(event) => {
            const message = event.nativeEvent.data;

            if (message === "MAP_READY") {
              setMapReady(true);
            }

            if (message === "MAP_ERROR") {
              setError(
                "Map library failed to load. Check your internet connection.",
              );
            }
          }}
          onError={(event) => {
            console.error("Map WebView error:", event.nativeEvent);
            setError("Map failed to load. Check your internet connection.");
          }}
        />

        {!mapReady && (
          <View pointerEvents="none" style={styles.overlay}>
            <ActivityIndicator size="large" color="#176B55" />
            <Text style={styles.overlayText}>Loading map...</Text>
          </View>
        )}
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.detailsTitle}>
          {location ? "Latest Bus Coordinates" : "Bus Location"}
        </Text>

        <Text style={styles.details}>
          {location
            ? `Latitude: ${location.latitude.toFixed(6)}\nLongitude: ${location.longitude.toFixed(6)}`
            : error || "Waiting for the driver to share location."}
        </Text>
      </View>

      {parentStops.length > 0 && (
        <View style={styles.stopSummary}>
          <Ionicons name="list-outline" size={18} color="#176B55" />
          <Text style={styles.stopSummaryText}>
            Your assigned trip has {parentStops.length} pickup stop
            {parentStops.length === 1 ? "" : "s"}.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F7FA",
    padding: 18,
    paddingTop: 55,
  },
  header: {
    marginBottom: 15,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: "#123047",
  },
  subtitle: {
    color: "#73839B",
    fontSize: 12,
    marginTop: 5,
  },
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 9,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 6,
  },
  status: {
    fontSize: 12,
    color: "#176B55",
    fontWeight: "700",
    flex: 1,
  },
  busCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 13,
    marginBottom: 12,
    gap: 12,
  },
  busIcon: {
    width: 45,
    height: 45,
    borderRadius: 13,
    backgroundColor: "#1769D2",
    alignItems: "center",
    justifyContent: "center",
  },
  busLabel: {
    color: "#73839B",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  busNumber: {
    fontSize: 17,
    color: "#123047",
    fontWeight: "900",
    marginTop: 3,
  },
  tripStatus: {
    backgroundColor: "#DDF8EE",
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  tripStatusText: {
    color: "#087F5B",
    fontSize: 9,
    fontWeight: "900",
  },
  childrenCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: {
    color: "#123047",
    fontSize: 13,
    fontWeight: "800",
  },
  childrenNames: {
    color: "#176B55",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 6,
  },
  progressText: {
    color: "#73839B",
    fontSize: 10,
    marginTop: 6,
  },
  mapContainer: {
    flex: 1,
    minHeight: 220,
    overflow: "hidden",
    borderRadius: 16,
    backgroundColor: "#E4EBEF",
  },
  map: {
    flex: 1,
    backgroundColor: "#E4EBEF",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#E4EBEF",
  },
  overlayText: {
    marginTop: 8,
    color: "#123047",
    fontWeight: "600",
  },
  infoCard: {
    padding: 14,
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },
  detailsTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#123047",
  },
  details: {
    fontSize: 13,
    lineHeight: 22,
    color: "#344054",
    marginTop: 8,
  },
  stopSummary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 11,
    marginBottom: 5,
  },
  stopSummaryText: {
    color: "#536782",
    fontSize: 11,
    fontWeight: "600",
  },
});
