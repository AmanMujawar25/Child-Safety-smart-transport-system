import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import {
    addDoc,
    collection,
    doc,
    getDoc,
    onSnapshot,
    orderBy,
    query,
    runTransaction,
    serverTimestamp,
    where,
} from "firebase/firestore";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { WebView } from "react-native-webview";
import { auth, db } from "../../firebase";

type Stop = {
  id: string;
  tripId: string;
  driverId: string;
  parentId?: string;
  childId?: string;
  childName?: string;
  stopName?: string;
  pickupAddress?: string;
  schoolName?: string;
  latitude?: number;
  longitude?: number;
  lat?: number;
  lng?: number;
  order: number;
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

const BLUE = "#2864D9";

const MAP_HTML = `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>
html,body,#map{height:100%;width:100%;margin:0;padding:0}
.bus{background:#2864D9;color:#fff;border:3px solid white;border-radius:50%;width:42px;height:42px;display:flex;align-items:center;justify-content:center;font:bold 12px Arial;box-shadow:0 2px 8px #777}
.stop{background:#E69A22;color:#fff;border:2px solid white;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font:bold 12px Arial}
.done{background:#159B82}
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
let map,busMarker,stopMarkers=[],routeLine;

function init(){
 if(!window.L){
  if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage('MAP_ERROR');
  return;
 }

 map=L.map('map').setView([18.5204,73.8567],13);

 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
  maxZoom:19,
  attribution:'&copy; OpenStreetMap contributors'
 }).addTo(map);

 window.setMapData=function(data){
  try{
   if(busMarker)map.removeLayer(busMarker);
   stopMarkers.forEach(m=>map.removeLayer(m));
   if(routeLine)map.removeLayer(routeLine);

   let pts=[];

   if(data.location){
    let p=[data.location.latitude,data.location.longitude];
    pts.push(p);

    let icon=L.divIcon({
     className:'',
     html:'<div class="bus">BUS</div>',
     iconSize:[42,42],
     iconAnchor:[21,21]
    });

    busMarker=L.marker(p,{icon})
     .addTo(map)
     .bindPopup('Live bus location');
   }

   data.stops.forEach((s,i)=>{
    let lat=typeof s.latitude==='number'?s.latitude:s.lat;
    let lng=typeof s.longitude==='number'?s.longitude:s.lng;

    if(typeof lat!=='number'||typeof lng!=='number')return;

    let p=[lat,lng];
    pts.push(p);

    let done=s.status==='completed';

    let icon=L.divIcon({
     className:'',
     html:'<div class="stop '+(done?'done':'')+'">'+(done?'✓':(i+1))+'</div>',
     iconSize:[30,30],
     iconAnchor:[15,15]
    });

    stopMarkers.push(
     L.marker(p,{icon})
      .addTo(map)
      .bindPopup((s.childName||'Student')+' - '+(s.stopName||s.pickupAddress||'Stop'))
    );
   });

   if(pts.length>1){
    routeLine=L.polyline(pts,{
     color:'#2864D9',
     weight:4,
     opacity:.8
    }).addTo(map);
   }

   if(pts.length){
    map.fitBounds(pts,{padding:[30,30],maxZoom:15});
   }
  }catch(e){}
 };

 if(window.ReactNativeWebView){
  window.ReactNativeWebView.postMessage('MAP_READY');
 }
}

if(document.readyState==='loading'){
 document.addEventListener('DOMContentLoaded',init);
}else{
 init();
}
})();
</script>
</body>
</html>`;

export default function BusTrackingScreen() {
  const { tripId: rawTripId } = useLocalSearchParams<{
    tripId?: string | string[];
  }>();

  const tripId = Array.isArray(rawTripId) ? rawTripId[0] : rawTripId;

  const webViewRef = useRef<WebView>(null);

  const [stops, setStops] = useState<Stop[]>([]);
  const [location, setLocation] = useState<BusLocation | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingStopId, setSavingStopId] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [screenError, setScreenError] = useState("");
  const [sendingAlert, setSendingAlert] = useState(false);

  useEffect(() => {
    const user = auth.currentUser;

    if (!tripId) {
      setScreenError(
        "Trip ID is missing. Please open tracking from your assigned trip.",
      );
      setLoading(false);
      return;
    }

    if (!user) {
      setScreenError("Driver login session not found. Please log in again.");
      setLoading(false);
      return;
    }

    // IMPORTANT:
    // Firestore Rules require the driverId filter.
    // Both tripId and driverId are required for this query.
    const stopsQuery = query(
      collection(db, "trip_stops"),
      where("tripId", "==", tripId),
      where("driverId", "==", user.uid),
      orderBy("order", "asc"),
    );

    const stopUnsub = onSnapshot(
      stopsQuery,
      (snap) => {
        const rows = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Stop, "id">),
        }));

        rows.sort((a, b) => (a.order || 0) - (b.order || 0));

        setStops(rows);
        setLoading(false);
        setScreenError("");
      },
      (error) => {
        console.error("Trip stops listener:", error.code, error.message);

        setScreenError(
          error.code === "permission-denied"
            ? "Firestore permission denied. Check the driver's assigned trip and Firestore rules."
            : error.code === "failed-precondition"
              ? "Firestore index required. Check the index link in the error."
              : "Unable to load trip stops.",
        );

        setLoading(false);
      },
    );

    const locationUnsub = onSnapshot(
      doc(db, "live_locations", tripId),
      (snap) => {
        if (!snap.exists()) {
          setLocation(null);
          return;
        }

        const data = snap.data();

        if (
          typeof data.latitude === "number" &&
          typeof data.longitude === "number"
        ) {
          setLocation({
            latitude: data.latitude,
            longitude: data.longitude,
            heading: data.heading,
            speed: data.speed,
            updatedAt: data.updatedAt,
          });
        }
      },
      (error) => {
        console.error("Live location listener:", error.code, error.message);
      },
    );

    return () => {
      stopUnsub();
      locationUnsub();
    };
  }, [tripId]);

  const mapPayload = useMemo(
    () => JSON.stringify({ location, stops }),
    [location, stops],
  );

  useEffect(() => {
    if (!mapReady) return;

    webViewRef.current?.injectJavaScript(
      `if(window.setMapData){window.setMapData(${mapPayload});} true;`,
    );
  }, [mapPayload, mapReady]);

  const currentStop = stops.find((stop) => stop.status !== "completed");

  const completedCount = stops.filter(
    (stop) => stop.status === "completed",
  ).length;

  const markAttendance = useCallback(
    async (stop: Stop, attendance: "present" | "absent") => {
      const user = auth.currentUser;

      if (!user || !tripId) {
        Alert.alert("Login required", "Please log in again.");
        return;
      }

      if (savingStopId) return;

      setSavingStopId(stop.id);

      try {
        await runTransaction(db, async (transaction) => {
          const tripRef = doc(db, "trips", tripId);
          const stopRef = doc(db, "trip_stops", stop.id);

          const tripSnap = await transaction.get(tripRef);
          const stopSnap = await transaction.get(stopRef);

          if (!tripSnap.exists()) {
            throw new Error("Trip not found.");
          }

          if (!stopSnap.exists()) {
            throw new Error("Stop not found.");
          }

          const trip = tripSnap.data();
          const current = stopSnap.data();

          if (trip.driverId !== user.uid) {
            throw new Error(
              "This trip is not assigned to your driver account.",
            );
          }

          if (trip.status !== "started") {
            throw new Error("Start the trip before marking attendance.");
          }

          if (current.driverId !== user.uid) {
            throw new Error(
              "This stop is not assigned to your driver account.",
            );
          }

          if (current.status === "completed") {
            throw new Error("Attendance for this stop is already completed.");
          }

          const earlierStops = stops.filter((item) => item.order < stop.order);

          for (const earlier of earlierStops) {
            const earlierSnap = await transaction.get(
              doc(db, "trip_stops", earlier.id),
            );

            if (
              !earlierSnap.exists() ||
              earlierSnap.data().status !== "completed"
            ) {
              throw new Error("Complete the previous pickup stop first.");
            }
          }

          transaction.update(stopRef, {
            status: "completed",
            attendanceStatus: attendance,
            attendanceAt: serverTimestamp(),
            attendanceBy: user.uid,
          });

          transaction.update(tripRef, {
            currentStopIndex:
              Math.max(0, Number(trip.currentStopIndex || 0)) + 1,
            updatedAt: serverTimestamp(),
          });
        });

        Alert.alert(
          "Attendance saved",
          `${stop.childName || "Student"} marked ${attendance.toUpperCase()}.`,
        );
      } catch (error: any) {
        console.error("Attendance update error:", error);

        Alert.alert(
          "Unable to save attendance",
          error?.message || "Please try again.",
        );
      } finally {
        setSavingStopId(null);
      }
    },
    [savingStopId, stops, tripId],
  );

  const sendEmergencyAlert = useCallback(async () => {
    const user = auth.currentUser;
    if (!user || !tripId) {
      Alert.alert(
        "Login required",
        "Please log in again and reopen the active trip.",
      );
      return;
    }
    if (sendingAlert) return;

    Alert.alert(
      "Send Emergency Alert?",
      "This will immediately create an emergency alert for the parents assigned to this trip. Use this only for a real emergency.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "SEND SOS",
          style: "destructive",
          onPress: async () => {
            setSendingAlert(true);
            try {
              const tripRef = doc(db, "trips", tripId);
              const tripSnap = await getDoc(tripRef);
              if (!tripSnap.exists())
                throw new Error("Trip record was not found.");

              const trip = tripSnap.data();
              if (trip.driverId !== user.uid)
                throw new Error(
                  "This trip is not assigned to your driver account.",
                );
              if (trip.status !== "started")
                throw new Error(
                  "Emergency alerts can only be sent while the trip is active.",
                );

              const parentIds = Array.isArray(trip.parentIds)
                ? [
                    ...new Set(
                      trip.parentIds.filter(
                        (value: unknown) =>
                          typeof value === "string" && value.length > 0,
                      ),
                    ),
                  ]
                : [];
              if (parentIds.length === 0) {
                throw new Error(
                  "No parent accounts are linked to this trip. Ask the administrator to check the trip assignment.",
                );
              }

              await addDoc(collection(db, "safety_alerts"), {
                tripId,
                driverId: user.uid,
                driverName: trip.driverName || "Driver",
                busNumber: trip.busNumber || "",
                parentIds,
                type: "emergency",
                title: "Emergency Alert",
                message:
                  "The driver has reported an emergency during the trip. Please contact the school immediately.",
                status: "open",
                latitude: location?.latitude ?? null,
                longitude: location?.longitude ?? null,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });

              Alert.alert(
                "Alert Sent",
                "Emergency alert has been shared with the parents assigned to this trip.",
              );
            } catch (error: any) {
              console.error("Emergency alert create error:", error);
              Alert.alert(
                "Unable to Send Alert",
                error?.message ||
                  "Please try again or contact the school directly.",
              );
            } finally {
              setSendingAlert(false);
            }
          },
        },
      ],
    );
  }, [tripId, sendingAlert, location?.latitude, location?.longitude]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={BLUE} />
        <Text style={styles.muted}>Loading trip tracking...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={23} color="#19345B" />
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Live Bus Tracking</Text>
          <Text style={styles.subtitle}>SafeRide Driver</Text>
        </View>

        <View style={styles.liveBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>LIVE</Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.sosButton, sendingAlert && { opacity: 0.65 }]}
        onPress={sendEmergencyAlert}
        disabled={sendingAlert}
        activeOpacity={0.85}
      >
        {sendingAlert ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Ionicons name="alert-circle" size={21} color="#FFFFFF" />
        )}
        <Text style={styles.sosButtonText}>
          {sendingAlert ? "SENDING ALERT..." : "SOS  ·  SEND EMERGENCY ALERT"}
        </Text>
      </TouchableOpacity>

      {screenError ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle" size={18} color="#B42318" />
          <Text style={styles.errorText}>{screenError}</Text>
        </View>
      ) : null}

      <View style={styles.mapContainer}>
        <WebView
          ref={webViewRef}
          source={{ html: MAP_HTML }}
          style={styles.map}
          originWhitelist={["*"]}
          javaScriptEnabled
          domStorageEnabled
          onMessage={(event) => {
            if (event.nativeEvent.data === "MAP_READY") {
              setMapReady(true);
            }

            if (event.nativeEvent.data === "MAP_ERROR") {
              setMapError(true);
            }
          }}
          onError={() => setMapError(true)}
        />

        {!mapReady && (
          <View pointerEvents="none" style={styles.mapOverlay}>
            <ActivityIndicator size="large" color={BLUE} />
            <Text style={styles.muted}>
              {mapError
                ? "Map could not load. Check internet."
                : "Loading OpenStreetMap..."}
            </Text>
          </View>
        )}

        <View style={styles.mapInfo}>
          <Ionicons name="navigate" size={16} color={BLUE} />
          <Text style={styles.mapInfoText}>
            {location
              ? `GPS: ${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`
              : "Waiting for driver GPS location"}
          </Text>
        </View>
      </View>

      <View style={styles.panel}>
        <View style={styles.panelHeading}>
          <Text style={styles.sectionTitle}>Pickup Attendance</Text>
          <Text style={styles.progress}>
            {completedCount}/{stops.length} completed
          </Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${
                  stops.length ? (completedCount / stops.length) * 100 : 0
                }%`,
              },
            ]}
          />
        </View>

        {currentStop ? (
          <View style={styles.nextCard}>
            <Text style={styles.nextLabel}>CURRENT PICKUP</Text>

            <Text style={styles.nextName}>
              {currentStop.stopName ||
                currentStop.pickupAddress ||
                "Pickup stop"}
            </Text>

            <Text style={styles.studentName}>
              {currentStop.childName || "Student"}
            </Text>

            <Text style={styles.instruction}>
              Mark attendance to unlock the next stop.
            </Text>

            <View style={styles.actionRow}>
              <TouchableOpacity
                disabled={!!savingStopId}
                style={[styles.actionButton, styles.presentButton]}
                onPress={() => markAttendance(currentStop, "present")}
              >
                {savingStopId === currentStop.id ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={19} color="#fff" />
                    <Text style={styles.actionText}>Present</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                disabled={!!savingStopId}
                style={[styles.actionButton, styles.absentButton]}
                onPress={() => markAttendance(currentStop, "absent")}
              >
                <Ionicons name="close-circle" size={19} color="#fff" />
                <Text style={styles.actionText}>Absent</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.allDone}>
            <Ionicons name="checkmark-done-circle" size={34} color="#159B82" />
            <Text style={styles.allDoneText}>All pickup stops completed</Text>
            <Text style={styles.muted}>
              You can now end the trip from Driver Dashboard.
            </Text>
          </View>
        )}

        <Text style={styles.listTitle}>All Stops</Text>

        <ScrollView
          style={styles.stopList}
          showsVerticalScrollIndicator={false}
        >
          {stops.map((stop, index) => {
            const done = stop.status === "completed";
            const active = currentStop?.id === stop.id;

            return (
              <View
                key={stop.id}
                style={[styles.stopRow, active && styles.activeStop]}
              >
                <View style={[styles.stopNumber, done && styles.doneNumber]}>
                  <Text
                    style={[styles.stopNumberText, done && { color: "#fff" }]}
                  >
                    {done ? "✓" : index + 1}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.stopName}>
                    {stop.stopName || stop.pickupAddress || `Stop ${index + 1}`}
                  </Text>

                  <Text style={styles.studentName}>
                    {stop.childName || "Student"}
                  </Text>
                </View>

                <Text style={[styles.stopStatus, done && styles.doneText]}>
                  {done
                    ? (stop.attendanceStatus || "done").toUpperCase()
                    : active
                      ? "CURRENT"
                      : "LOCKED"}
                </Text>
              </View>
            );
          })}

          {stops.length === 0 && (
            <Text style={styles.muted}>No stops assigned to this trip.</Text>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F6FC",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F3F6FC",
  },
  header: {
    paddingTop: 52,
    paddingHorizontal: 17,
    paddingBottom: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#fff",
  },
  backButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 19,
    fontWeight: "900",
    color: "#19345B",
  },
  subtitle: {
    fontSize: 12,
    color: "#7D8BA1",
    marginTop: 2,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#DDF8EE",
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 20,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 5,
    backgroundColor: "#159B82",
  },
  liveText: {
    color: "#159B82",
    fontSize: 11,
    fontWeight: "900",
  },
  sosButton: {
    marginHorizontal: 12,
    marginTop: 10,
    marginBottom: 2,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: "#D94350",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    elevation: 2,
  },
  sosButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  mapContainer: {
    height: 270,
    margin: 12,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#E7EDF5",
  },
  map: {
    flex: 1,
  },
  mapOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#EAF0F7",
  },
  mapInfo: {
    position: "absolute",
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: "#fff",
    padding: 10,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  mapInfoText: {
    color: "#19345B",
    fontSize: 11,
    fontWeight: "700",
    flex: 1,
  },
  panel: {
    flex: 1,
    backgroundColor: "#fff",
    borderTopLeftRadius: 23,
    borderTopRightRadius: 23,
    paddingHorizontal: 17,
    paddingTop: 15,
  },
  panelHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#19345B",
  },
  progress: {
    color: BLUE,
    fontWeight: "800",
    fontSize: 12,
  },
  progressTrack: {
    height: 6,
    borderRadius: 5,
    backgroundColor: "#E7EDF5",
    marginTop: 10,
    overflow: "hidden",
  },
  progressFill: {
    height: 6,
    backgroundColor: "#159B82",
    borderRadius: 5,
  },
  nextCard: {
    backgroundColor: "#EAF1FF",
    padding: 13,
    borderRadius: 15,
    marginTop: 12,
  },
  nextLabel: {
    color: BLUE,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  nextName: {
    color: "#19345B",
    fontSize: 16,
    fontWeight: "900",
    marginTop: 4,
  },
  studentName: {
    color: "#718096",
    fontSize: 11,
    marginTop: 3,
  },
  instruction: {
    color: "#52647D",
    fontSize: 10,
    marginTop: 7,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 11,
  },
  actionButton: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 11,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
  },
  presentButton: {
    backgroundColor: "#159B82",
  },
  absentButton: {
    backgroundColor: "#D94848",
  },
  actionText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "900",
  },
  allDone: {
    alignItems: "center",
    backgroundColor: "#EAF8F2",
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
    gap: 4,
  },
  allDoneText: {
    color: "#13795B",
    fontWeight: "900",
    fontSize: 15,
  },
  listTitle: {
    color: "#19345B",
    fontWeight: "900",
    fontSize: 14,
    marginTop: 13,
    marginBottom: 4,
  },
  stopList: {
    flex: 1,
  },
  stopRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EDF0F5",
    gap: 10,
  },
  activeStop: {
    backgroundColor: "#F3F7FF",
  },
  stopNumber: {
    width: 29,
    height: 29,
    borderRadius: 16,
    backgroundColor: "#FFF0D2",
    alignItems: "center",
    justifyContent: "center",
  },
  doneNumber: {
    backgroundColor: "#159B82",
  },
  stopNumberText: {
    color: "#19345B",
    fontSize: 11,
    fontWeight: "900",
  },
  stopName: {
    color: "#19345B",
    fontWeight: "800",
    fontSize: 12,
  },
  stopStatus: {
    color: "#D18A16",
    fontSize: 9,
    fontWeight: "900",
  },
  doneText: {
    color: "#159B82",
  },
  muted: {
    color: "#718096",
    fontSize: 12,
  },
  errorBox: {
    marginHorizontal: 12,
    marginTop: 8,
    padding: 10,
    backgroundColor: "#FEE4E2",
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  errorText: {
    color: "#B42318",
    fontSize: 11,
    flex: 1,
  },
});
