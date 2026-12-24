import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import { router } from "expo-router";
import * as TaskManager from "expo-task-manager";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { auth, db } from "../../firebase";

const LOCATION_TASK = "SAFERIDE_DRIVER_LOCATION_TASK";
const TRACKING_INFO_KEY = "saferide_driver_tracking_info";

type TrackingInfo = {
  tripId: string;
  driverId: string;
  busNumber: string;
};

type DriverProfile = {
  name?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  role?: string;
  isActive?: boolean;
  status?: string;
};

type Bus = {
  id: string;
  driverId: string;
  busNumber: string;
  busType?: string;
  capacity?: string | number;
  registrationNumber?: string;
};

type Trip = {
  id: string;
  driverId: string;
  status: string;
  busNumber?: string;
  driverName?: string;
  parentId?: string;
  startedAt?: any;
  completedAt?: any;
  createdAt?: any;
  assignedAt?: any;
};

const C = {
  bg: "#F3F6FC",
  white: "#FFFFFF",
  navy: "#19345B",
  blue: "#2864D9",
  blueLight: "#E5EEFF",
  text: "#172D4D",
  muted: "#7D8BA1",
  green: "#159B82",
  greenLight: "#DDF8EE",
  orange: "#E69A22",
  orangeLight: "#FFF2D0",
  red: "#D94350",
  redLight: "#FDE8EA",
  border: "#E5EAF2",
};

const ACTIVE = "started";
const COMPLETED = "completed";
const ASSIGNED_STATUSES = ["assigned", "scheduled", "pending"];

async function readTrackingInfo(): Promise<TrackingInfo | null> {
  try {
    const raw = await AsyncStorage.getItem(TRACKING_INFO_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Background GPS task
TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data) return;

  const locations = (data as { locations?: Location.LocationObject[] })
    .locations;
  const location = locations?.[0];

  if (!location) return;

  try {
    const info = await readTrackingInfo();
    if (!info) return;

    await setDoc(
      doc(db, "live_locations", info.tripId),
      {
        tripId: info.tripId,
        driverId: info.driverId,
        busNumber: info.busNumber,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy ?? null,
        heading: location.coords.heading ?? null,
        speed: location.coords.speed ?? null,
        active: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (e) {
    console.log("Background GPS upload failed:", e);
  }
});

function dateText(value: any) {
  const date = value?.toDate?.();

  if (!date) return "Not available";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function durationText(start: any, end: any) {
  const startMs = start?.toMillis?.();
  const endMs = end?.toMillis?.();

  if (!startMs || !endMs || endMs < startMs) return "—";

  const minutes = Math.floor((endMs - startMs) / 60000);
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;

  return hours ? `${hours}h ${remaining}m` : `${remaining} min`;
}

export default function DriverDashboard() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);

  const [profile, setProfile] = useState<DriverProfile>({});
  const [bus, setBus] = useState<Bus | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [profileModal, setProfileModal] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const scrollRef = useRef<ScrollView>(null);
  const historyY = useRef(0);
  const busY = useRef(0);
  const foregroundWatcher = useRef<Location.LocationSubscription | null>(null);
  const resumeAttempted = useRef<string | null>(null);
  const actionLock = useRef(false);

  const driverName = profile.name || profile.fullName || "Driver";

  const activeTrips = trips.filter((t) => t.status === ACTIVE);
  const activeTrip = activeTrips.length === 1 ? activeTrips[0] : null;
  const hasMultipleActiveTrips = activeTrips.length > 1;

  const assignedTrips = trips.filter((t) =>
    ASSIGNED_STATUSES.includes(t.status),
  );

  const completedTrips = trips.filter((t) => t.status === COMPLETED);

  // -------------------------------------------------------
  // AUTHENTICATION
  // -------------------------------------------------------
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setLoading(false);
        router.replace("/login");
      }
    });

    return unsubscribe;
  }, []);

  // -------------------------------------------------------
  // DRIVER PROFILE, ASSIGNED BUS AND TRIPS
  // -------------------------------------------------------
  useEffect(() => {
    if (!user) return;

    setLoading(true);
    setProfileReady(false);

    const unsubscribers: (() => void)[] = [];

    const profileUnsub = onSnapshot(
      doc(db, "users", user.uid),
      (snapshot) => {
        if (!snapshot.exists()) {
          Alert.alert(
            "Driver Profile Missing",
            "Your driver profile was not found. Please contact the administrator.",
          );
          signOut(auth);
          router.replace("/login");
          return;
        }

        const data = snapshot.data() as DriverProfile;
        const role = String(data.role || "").toLowerCase();
        const accountStatus = String(data.status || "").toLowerCase();

        if (role !== "driver") {
          Alert.alert(
            "Access Denied",
            "This dashboard is only available to driver accounts.",
          );
          signOut(auth);
          router.replace("/login");
          return;
        }

        if (
          data.isActive === false ||
          accountStatus === "disabled" ||
          accountStatus === "inactive"
        ) {
          Alert.alert(
            "Account Inactive",
            "Your driver account is inactive. Please contact the administrator.",
          );
          signOut(auth);
          router.replace("/login");
          return;
        }

        setProfile(data);
        setName(data.name || data.fullName || "");
        setPhone(data.phone || "");
        setProfileReady(true);
      },
      (error) => {
        console.log("Driver profile listener:", error.code, error.message);
        setLoading(false);

        Alert.alert(
          "Profile Error",
          "Unable to load your driver profile. Please check the Firestore security rules.",
        );
      },
    );

    unsubscribers.push(profileUnsub);

    // Drivers can only view buses assigned to their account.
    const busUnsub = onSnapshot(
      query(collection(db, "buses"), where("driverId", "==", user.uid)),
      (snapshot) => {
        const assignedBuses = snapshot.docs.map((item) => {
          const data = item.data();

          return {
            id: item.id,
            driverId: data.driverId || "",
            busNumber: data.busNumber || "",
            busType: data.busType || "",
            capacity: data.capacity ?? "",
            registrationNumber: data.registrationNumber || "",
          } as Bus;
        });

        if (assignedBuses.length > 1) {
          console.warn(
            "Multiple buses assigned to one driver. Please ask the administrator to correct the assignment.",
          );
        }

        setBus(assignedBuses[0] || null);
      },
      (error) => {
        console.log("Assigned bus listener:", error.code, error.message);
      },
    );

    unsubscribers.push(busUnsub);

    // Drivers can only view trips assigned to their account.
    const tripsUnsub = onSnapshot(
      query(collection(db, "trips"), where("driverId", "==", user.uid)),
      (snapshot) => {
        const list: Trip[] = snapshot.docs.map((item) => {
          const data = item.data();

          return {
            id: item.id,
            driverId: data.driverId || "",
            status: String(data.status || "assigned").toLowerCase(),
            busNumber: data.busNumber || "",
            driverName: data.driverName || "",
            parentId: data.parentId || "",
            startedAt: data.startedAt,
            completedAt: data.completedAt,
            createdAt: data.createdAt,
            assignedAt: data.assignedAt,
          };
        });

        list.sort((a, b) => {
          const aTime =
            a.startedAt?.toMillis?.() ||
            a.assignedAt?.toMillis?.() ||
            a.createdAt?.toMillis?.() ||
            0;

          const bTime =
            b.startedAt?.toMillis?.() ||
            b.assignedAt?.toMillis?.() ||
            b.createdAt?.toMillis?.() ||
            0;

          return bTime - aTime;
        });

        setTrips(list);
        setLoading(false);
      },
      (error) => {
        console.log("Driver trips listener:", error.code, error.message);
        setLoading(false);

        Alert.alert(
          "Trips Load Error",
          "Unable to load assigned trips. Please check whether drivers have permission to read their own trips.",
        );
      },
    );

    unsubscribers.push(tripsUnsub);

    const timeout = setTimeout(() => setLoading(false), 8000);

    return () => {
      clearTimeout(timeout);
      unsubscribers.forEach((unsubscribe) => unsubscribe());

      foregroundWatcher.current?.remove();
      foregroundWatcher.current = null;
    };
  }, [user?.uid]);

  // -------------------------------------------------------
  // PROFILE NAVIGATION
  // -------------------------------------------------------
  function openDriverProfile() {
    router.push("/profile" as any);
  }

  // -------------------------------------------------------
  // LOCATION HELPERS
  // -------------------------------------------------------
  const saveTrackingInfo = useCallback(
    async (tripId: string, busNumber: string) => {
      if (!user) throw new Error("Driver login is required.");

      const info: TrackingInfo = {
        tripId,
        driverId: user.uid,
        busNumber,
      };

      await AsyncStorage.setItem(TRACKING_INFO_KEY, JSON.stringify(info));
    },
    [user?.uid],
  );

  const uploadLocation = useCallback(
    async (location: Location.LocationObject, tripId: string) => {
      if (!user) throw new Error("Driver login is required.");

      const savedInfo = await readTrackingInfo();

      await setDoc(
        doc(db, "live_locations", tripId),
        {
          tripId,
          driverId: user.uid,
          busNumber: bus?.busNumber || savedInfo?.busNumber || "",
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          accuracy: location.coords.accuracy ?? null,
          heading: location.coords.heading ?? null,
          speed: location.coords.speed ?? null,
          active: true,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    },
    [user?.uid, bus?.busNumber],
  );

  async function requestLocationPermissions(showAlert = true) {
    const foreground = await Location.requestForegroundPermissionsAsync();

    if (foreground.status !== "granted") {
      if (showAlert) {
        Alert.alert(
          "Location Permission Required",
          "Location permission is required to start the trip.",
        );
      }

      return false;
    }

    const background = await Location.requestBackgroundPermissionsAsync();

    if (background.status !== "granted" && showAlert) {
      Alert.alert(
        "Background Permission",
        "Background location permission was not granted. GPS updates may stop when the app is minimized. Please select Allow all the time in your Android app settings.",
      );
    }

    return true;
  }

  async function startGps(tripId: string, silent = false) {
    if (!user) return false;

    const permissionGranted = await requestLocationPermissions(!silent);

    if (!permissionGranted) return false;

    try {
      await saveTrackingInfo(tripId, bus?.busNumber || "");

      const currentLocation = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      await uploadLocation(currentLocation, tripId);

      foregroundWatcher.current?.remove();
      foregroundWatcher.current = null;

      const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(
        LOCATION_TASK,
      ).catch(() => false);

      if (!alreadyRunning) {
        await Location.startLocationUpdatesAsync(LOCATION_TASK, {
          accuracy: Location.Accuracy.High,
          timeInterval: 5000,
          distanceInterval: 5,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: "SafeRide - Trip Active",
            notificationBody:
              "Your live bus location is being shared with parents.",
            notificationColor: C.blue,
          },
        });
      }

      foregroundWatcher.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 5000,
          distanceInterval: 5,
        },
        async (location) => {
          try {
            await uploadLocation(location, tripId);
          } catch (error) {
            console.log("Foreground location upload failed:", error);
          }
        },
      );

      setTracking(true);
      return true;
    } catch (error: any) {
      console.log("GPS start error:", error);

      if (!silent) {
        Alert.alert(
          "GPS Error",
          error?.message ||
            "GPS could not be started. Please check your location settings.",
        );
      }

      return false;
    }
  }

  async function stopGps(tripId?: string) {
    try {
      foregroundWatcher.current?.remove();
      foregroundWatcher.current = null;

      const running = await Location.hasStartedLocationUpdatesAsync(
        LOCATION_TASK,
      ).catch(() => false);

      if (running) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK);
      }

      if (tripId) {
        await setDoc(
          doc(db, "live_locations", tripId),
          {
            active: false,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }

      await AsyncStorage.removeItem(TRACKING_INFO_KEY);
    } catch (error) {
      console.log("GPS stop error:", error);
    } finally {
      setTracking(false);
    }
  }

  // -------------------------------------------------------
  // RESTORE ACTIVE TRIP AFTER LOGIN
  // -------------------------------------------------------
  useEffect(() => {
    if (!user || !profileReady || loading) return;

    if (hasMultipleActiveTrips) {
      setTracking(false);

      Alert.alert(
        "Multiple Active Trips",
        "Multiple active trips are assigned to your account. Please contact the administrator. GPS has not been resumed for safety.",
      );

      return;
    }

    if (!activeTrip?.id) {
      resumeAttempted.current = null;
      return;
    }

    if (resumeAttempted.current === activeTrip.id) return;

    resumeAttempted.current = activeTrip.id;

    startGps(activeTrip.id, true).then((success) => {
      setTracking(success);
    });
  }, [
    user?.uid,
    profileReady,
    loading,
    activeTrip?.id,
    hasMultipleActiveTrips,
  ]);

  // -------------------------------------------------------
  // PROFILE UPDATE
  // -------------------------------------------------------
  async function saveProfile() {
    if (!user) return;

    const cleanName = name.trim();
    const cleanPhone = phone.replace(/\D/g, "");

    if (!cleanName) {
      Alert.alert("Name Required", "Please enter your full name.");
      return;
    }

    if (cleanPhone.length < 10 || cleanPhone.length > 15) {
      Alert.alert("Invalid Phone", "Please enter a valid phone number.");
      return;
    }

    try {
      setSaving(true);

      await updateDoc(doc(db, "users", user.uid), {
        name: cleanName,
        phone: cleanPhone,
        updatedAt: serverTimestamp(),
      });

      setProfileModal(false);

      Alert.alert("Success", "Your profile has been updated successfully.");
    } catch (error: any) {
      Alert.alert(
        "Profile Update Failed",
        error?.message || "Unable to update your profile.",
      );
    } finally {
      setSaving(false);
    }
  }

  // -------------------------------------------------------
  // START ADMIN-ASSIGNED TRIP
  // -------------------------------------------------------
  async function startTrip() {
    if (!user || actionLock.current) return;

    if (hasMultipleActiveTrips) {
      Alert.alert(
        "Admin Action Required",
        "Multiple active trips are assigned to your account. Please contact the administrator.",
      );
      return;
    }

    if (activeTrip) {
      Alert.alert("Trip Already Active", "You already have an active trip.");
      return;
    }

    if (!bus) {
      Alert.alert(
        "Bus Not Assigned",
        "No bus has been assigned to you. Please contact the administrator.",
      );
      return;
    }

    if (assignedTrips.length === 0) {
      Alert.alert(
        "No Assigned Trip",
        "The administrator has not assigned a trip to you yet.",
      );
      return;
    }

    if (assignedTrips.length > 1) {
      Alert.alert(
        "Multiple Assigned Trips",
        "Multiple pending trips are assigned to your account. Please confirm with the administrator which trip should be started.",
      );
      return;
    }

    const trip = assignedTrips[0];

    Alert.alert(
      "Start Assigned Trip",
      `Bus: ${bus.busNumber}\nTrip: ${trip.id}\n\nAre you sure you want to start this trip?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Start Trip",
          onPress: async () => {
            if (actionLock.current) return;

            actionLock.current = true;
            setSaving(true);

            try {
              const permissionGranted = await requestLocationPermissions();

              if (!permissionGranted) return;

              await updateDoc(doc(db, "trips", trip.id), {
                status: ACTIVE,
                busNumber: bus.busNumber,
                driverName,
                startedAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });

              const gpsStarted = await startGps(trip.id);

              if (!gpsStarted) {
                await updateDoc(doc(db, "trips", trip.id), {
                  status: "assigned",
                  startedAt: null,
                  updatedAt: serverTimestamp(),
                });

                await AsyncStorage.removeItem(TRACKING_INFO_KEY);

                Alert.alert(
                  "Trip Not Started",
                  "GPS could not be started, so the trip status was reverted to Assigned.",
                );

                return;
              }

              Alert.alert(
                "Trip Started",
                "Your trip has started successfully. Open the tracking screen to manage stops and attendance.",
                [
                  {
                    text: "Open Trip",
                    onPress: () =>
                      router.push({
                        pathname: "/bus-tracking",
                        params: { tripId: trip.id },
                      } as any),
                  },
                  { text: "Later" },
                ],
              );
            } catch (error: any) {
              console.log("Start trip error:", error);

              Alert.alert(
                "Start Trip Failed",
                error?.message ||
                  "Unable to start the trip. Please contact the administrator.",
              );
            } finally {
              setSaving(false);
              actionLock.current = false;
            }
          },
        },
      ],
    );
  }

  // -------------------------------------------------------
  // OPEN ACTIVE TRIP
  // -------------------------------------------------------
  function openActiveTrip() {
    if (!activeTrip) return;

    router.push({
      pathname: "/bus-tracking",
      params: { tripId: activeTrip.id },
    } as any);
  }

  // -------------------------------------------------------
  // COMPLETE TRIP
  // -------------------------------------------------------
  async function endTrip() {
    if (!user || !activeTrip || actionLock.current) return;

    Alert.alert(
      "Complete Trip",
      "Before completing the trip, make sure all assigned stops and attendance records are complete.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Verify & End",
          style: "destructive",
          onPress: async () => {
            if (actionLock.current) return;

            actionLock.current = true;
            setSaving(true);

            try {
              const stopsQuery = query(
                collection(db, "trip_stops"),
                where("tripId", "==", activeTrip.id),
                where("driverId", "==", user.uid),
              );

              const stopsSnapshot = await getDocs(stopsQuery);

              if (stopsSnapshot.empty) {
                Alert.alert(
                  "Stops Not Found",
                  "No stops were found for this trip. Please ask the administrator to verify the trip assignment and trip_stops records.",
                );

                return;
              }

              const incompleteStops = stopsSnapshot.docs.filter((item) => {
                const stop = item.data();

                const stopStatus = String(stop.status || "").toLowerCase();

                const attendance = String(
                  stop.attendanceStatus || "",
                ).toLowerCase();

                return (
                  stopStatus !== "completed" ||
                  !["present", "absent"].includes(attendance)
                );
              });

              if (incompleteStops.length > 0) {
                Alert.alert(
                  "Attendance Pending",
                  `${incompleteStops.length} stop(s) are not completed yet. Mark attendance as Present or Absent and complete every stop.`,
                );

                return;
              }

              await updateDoc(doc(db, "trips", activeTrip.id), {
                status: COMPLETED,
                completedAt: serverTimestamp(),
                endedAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });

              await stopGps(activeTrip.id);
              resumeAttempted.current = null;

              Alert.alert(
                "Trip Completed",
                "Your trip has been completed successfully. GPS sharing has been stopped.",
              );
            } catch (error: any) {
              console.log("End trip error:", error);

              Alert.alert(
                "Unable to End Trip",
                error?.message ||
                  "The trip could not be completed. Please check Firestore rules and trip stops.",
              );
            } finally {
              setSaving(false);
              actionLock.current = false;
            }
          },
        },
      ],
    );
  }

  // -------------------------------------------------------
  // LOGOUT
  // -------------------------------------------------------
  function handleLogout() {
    if (activeTrips.length > 0) {
      Alert.alert(
        "Active Trip",
        "You cannot log out while a trip is active. Complete the trip first to ensure uninterrupted live tracking and passenger safety.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Open Active Trip",
            onPress: () => {
              if (activeTrip) {
                openActiveTrip();
              } else {
                Alert.alert(
                  "Admin Action Required",
                  "Multiple active trips were found. Please contact the administrator.",
                );
              }
            },
          },
        ],
      );

      return;
    }

    Alert.alert("Logout", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          try {
            await stopGps();
            await signOut(auth);
            router.replace("/login");
          } catch (error: any) {
            Alert.alert("Logout Error", error?.message || "Unable to log out.");
          }
        },
      },
    ]);
  }

  // -------------------------------------------------------
  // SCROLL HELPERS
  // -------------------------------------------------------
  function scrollToHistory() {
    scrollRef.current?.scrollTo({
      y: Math.max(historyY.current - 10, 0),
      animated: true,
    });
  }

  function scrollToBus() {
    scrollRef.current?.scrollTo({
      y: Math.max(busY.current - 10, 0),
      animated: true,
    });
  }

  function tripStatusLabel(status: string) {
    if (status === ACTIVE) return "Currently active";
    if (status === COMPLETED) return "Trip completed";
    if (ASSIGNED_STATUSES.includes(status)) return "Assigned by admin";

    return status;
  }

  // -------------------------------------------------------
  // LOADING
  // -------------------------------------------------------
  if (!authReady || loading || !profileReady) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={C.blue} />
        <Text style={styles.mutedText}>Loading Driver Dashboard...</Text>
      </View>
    );
  }

  // -------------------------------------------------------
  // DASHBOARD UI
  // -------------------------------------------------------
  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <Ionicons name="shield-checkmark" size={27} color="#FFFFFF" />
            </View>

            <View>
              <Text style={styles.brandName}>SafeRide</Text>
              <Text style={styles.brandSub}>DRIVER TRANSPORT</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => setProfileModal(true)}
          >
            <Ionicons name="settings-outline" size={22} color={C.navy} />
          </TouchableOpacity>
        </View>

        {/* WELCOME */}
        <Text style={styles.welcome}>Hello, {driverName.split(" ")[0]} 👋</Text>

        <Text style={styles.subtitle}>
          Your assigned trips and bus details.
        </Text>

        {/* DRIVER ACCOUNT - OPENS PROFILE SCREEN */}
        <TouchableOpacity
          style={styles.profileCard}
          activeOpacity={0.85}
          onPress={() => router.push("/driver-profile")}
        >
          <View style={styles.avatar}>
            <Ionicons name="person" size={28} color={C.blue} />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>DRIVER ACCOUNT</Text>
            <Text style={styles.profileName}>{driverName}</Text>
            <Text style={styles.mutedText} numberOfLines={1}>
              {profile.email || user?.email || "Email not available"}
            </Text>
          </View>

          <Ionicons name="chevron-forward" size={22} color={C.muted} />
        </TouchableOpacity>

        {/* ACTIVE TRIP HERO */}
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.livePill}>
              <View
                style={[
                  styles.liveDot,
                  tracking && { backgroundColor: "#57F2B2" },
                ]}
              />

              <Text style={styles.liveText}>
                {activeTrip
                  ? tracking
                    ? "GPS LIVE"
                    : "TRIP ACTIVE"
                  : "SAFERIDE"}
              </Text>
            </View>

            <Ionicons name="navigate-circle" size={43} color="#FFFFFF" />
          </View>

          <Text style={styles.heroTitle}>
            {hasMultipleActiveTrips
              ? "Multiple active trips"
              : activeTrip
                ? "Your journey is live."
                : "Ready for a safe journey?"}
          </Text>

          <Text style={styles.heroDescription}>
            {hasMultipleActiveTrips
              ? "Please contact the administrator to correct your trip assignments."
              : activeTrip
                ? "Your trip is active. Open the trip to manage stops and attendance."
                : assignedTrips.length
                  ? "The administrator has assigned a trip to you. Verify your bus and GPS before starting."
                  : "Your assigned trips will appear here once the administrator assigns them."}
          </Text>

          {activeTrip ? (
            <>
              <View style={styles.activeInfo}>
                <Text style={styles.activeInfoLabel}>ACTIVE BUS</Text>

                <Text style={styles.activeInfoValue}>
                  {activeTrip.busNumber ||
                    bus?.busNumber ||
                    "Bus not specified"}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.primaryLightButton}
                onPress={openActiveTrip}
                disabled={saving}
              >
                <Ionicons name="map-outline" size={19} color={C.blue} />
                <Text style={styles.primaryLightText}>Open Active Trip</Text>
              </TouchableOpacity>

              {!tracking && (
                <TouchableOpacity
                  style={styles.resumeButton}
                  onPress={() => startGps(activeTrip.id)}
                >
                  <Ionicons name="refresh" size={17} color="#FFFFFF" />
                  <Text style={styles.resumeText}>Resume GPS Sharing</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.endButton}
                onPress={endTrip}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name="stop-circle-outline"
                      size={19}
                      color="#FFFFFF"
                    />
                    <Text style={styles.endButtonText}>Verify & End Trip</Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          ) : hasMultipleActiveTrips ? (
            <View style={styles.warningBox}>
              <Ionicons name="warning-outline" size={19} color="#FFFFFF" />

              <Text style={styles.warningText}>
                Trip actions are disabled. Administrator correction is required.
              </Text>
            </View>
          ) : assignedTrips.length === 1 ? (
            <TouchableOpacity
              style={styles.primaryLightButton}
              onPress={startTrip}
              disabled={saving || !bus}
            >
              {saving ? (
                <ActivityIndicator color={C.blue} />
              ) : (
                <>
                  <Ionicons
                    name="play-circle-outline"
                    size={20}
                    color={C.blue}
                  />

                  <Text style={styles.primaryLightText}>
                    {bus ? "Start Assigned Trip" : "Bus Not Assigned"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          ) : (
            <View style={styles.warningBox}>
              <Ionicons
                name="information-circle-outline"
                size={19}
                color="#FFFFFF"
              />

              <Text style={styles.warningText}>
                No single pending trip is available. Please check with the
                administrator.
              </Text>
            </View>
          )}
        </View>

        {/* STATS */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Trip Overview</Text>
            <Text style={styles.sectionSub}>Your journey summary</Text>
          </View>

          <Ionicons name="stats-chart-outline" size={23} color={C.blue} />
        </View>

        <View style={styles.statsRow}>
          <TouchableOpacity style={styles.statCard} onPress={scrollToBus}>
            <View style={[styles.statIcon, { backgroundColor: C.blueLight }]}>
              <Ionicons name="bus" size={21} color={C.blue} />
            </View>

            <Text style={styles.statNumber}>{bus ? "1" : "0"}</Text>
            <Text style={styles.statLabel}>Assigned Bus</Text>
          </TouchableOpacity>

          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: C.greenLight }]}>
              <Ionicons name="navigate" size={21} color={C.green} />
            </View>

            <Text style={styles.statNumber}>{activeTrips.length}</Text>
            <Text style={styles.statLabel}>Active Trips</Text>
          </View>

          <TouchableOpacity style={styles.statCard} onPress={scrollToHistory}>
            <View style={[styles.statIcon, { backgroundColor: C.orangeLight }]}>
              <Ionicons name="checkmark-done" size={21} color={C.orange} />
            </View>

            <Text style={styles.statNumber}>{completedTrips.length}</Text>
            <Text style={styles.statLabel}>Completed</Text>
          </TouchableOpacity>
        </View>

        {/* ASSIGNED BUS */}
        <View
          style={styles.sectionHeader}
          onLayout={(event) => {
            busY.current = event.nativeEvent.layout.y;
          }}
        >
          <View>
            <Text style={styles.sectionTitle}>My Assigned Bus</Text>
            <Text style={styles.sectionSub}>Vehicle assigned by admin</Text>
          </View>

          <Ionicons name="bus-outline" size={23} color={C.blue} />
        </View>

        <View style={styles.whiteCard}>
          {bus ? (
            <>
              <View style={styles.busTop}>
                <View style={styles.busIcon}>
                  <Ionicons name="bus" size={29} color={C.blue} />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.busNumber}>{bus.busNumber}</Text>
                  <Text style={styles.mutedText}>
                    {bus.busType || "School Transport"}
                  </Text>
                </View>

                <View style={styles.assignedBadge}>
                  <Text style={styles.assignedBadgeText}>ASSIGNED</Text>
                </View>
              </View>

              <View style={styles.detailsRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>CAPACITY</Text>
                  <Text style={styles.detailValue}>
                    {bus.capacity || "Not specified"}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>REGISTRATION</Text>
                  <Text style={styles.detailValue}>
                    {bus.registrationNumber || "Not specified"}
                  </Text>
                </View>
              </View>

              <Text style={styles.adminNote}>
                <Ionicons name="lock-closed" size={12} color={C.muted} /> Bus
                details are managed by the administrator.
              </Text>
            </>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="bus-outline" size={38} color={C.muted} />

              <Text style={styles.busNumber}>No Bus Assigned</Text>

              <Text style={styles.mutedText}>
                Please contact the administrator to get a bus assigned.
              </Text>
            </View>
          )}
        </View>

        {/* ASSIGNED TRIPS */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Assigned Trips</Text>
            <Text style={styles.sectionSub}>
              Trips created by the administrator
            </Text>
          </View>

          <Text style={styles.countText}>{assignedTrips.length}</Text>
        </View>

        {assignedTrips.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="calendar-outline" size={32} color={C.muted} />

            <Text style={styles.emptyTitle}>No Pending Assignment</Text>

            <Text style={styles.mutedText}>
              Your assigned trips will appear here.
            </Text>
          </View>
        ) : (
          assignedTrips.map((trip) => (
            <View key={trip.id} style={styles.tripCard}>
              <View style={styles.tripCardTop}>
                <View style={styles.busIconSmall}>
                  <Ionicons name="bus" size={22} color={C.blue} />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.tripTitle}>
                    {trip.busNumber || bus?.busNumber || "Assigned School Bus"}
                  </Text>

                  <Text style={styles.mutedText}>
                    Assigned: {dateText(trip.assignedAt || trip.createdAt)}
                  </Text>
                </View>

                <View style={styles.pendingBadge}>
                  <Text style={styles.pendingBadgeText}>
                    {trip.status.toUpperCase()}
                  </Text>
                </View>
              </View>

              <Text style={styles.tripId}>Trip ID: {trip.id}</Text>

              {assignedTrips.length === 1 && bus && (
                <TouchableOpacity
                  style={styles.startSmallButton}
                  onPress={startTrip}
                  disabled={saving}
                >
                  <Ionicons name="play" size={16} color="#FFFFFF" />
                  <Text style={styles.startSmallText}>Start This Trip</Text>
                </TouchableOpacity>
              )}
            </View>
          ))
        )}

        {/* QUICK ACCESS */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Quick Access</Text>
            <Text style={styles.sectionSub}>Driver tools</Text>
          </View>
        </View>

        <View style={styles.quickGrid}>
          <TouchableOpacity style={styles.quickCard} onPress={scrollToBus}>
            <Ionicons name="bus-outline" size={25} color={C.blue} />
            <Text style={styles.quickTitle}>My Bus</Text>
            <Text style={styles.quickSub}>View assigned bus</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push("/trip-history")}
          >
            <Ionicons name="time-outline" size={25} color={C.orange} />
            <Text style={styles.quickTitle}>Trip History</Text>
            <Text style={styles.quickSub}>View past trips</Text>
          </TouchableOpacity>

          {/* MY PROFILE - OPENS PROFILE SCREEN */}
          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push("/driver-profile")}
          >
            <Ionicons name="person-circle-outline" size={25} color={C.green} />

            <Text style={styles.quickTitle}>My Profile</Text>
            <Text style={styles.quickSub}>View and update your details</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push("/bus-tracking")}
          >
            <Ionicons name="navigate-outline" size={25} color={C.blue} />
            <Text style={styles.quickTitle}>Live Tracking</Text>

            <Text style={styles.quickSub}>
              {activeTrip ? "Open active trip" : "Start assigned trip"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* TRIP HISTORY */}
        <View
          style={styles.sectionHeader}
          onLayout={(event) => {
            historyY.current = event.nativeEvent.layout.y;
          }}
        >
          <View>
            <Text style={styles.sectionTitle}>Recent Trips</Text>
            <Text style={styles.sectionSub}>Latest trip activity</Text>
          </View>

          <Text style={styles.countText}>{trips.length}</Text>
        </View>

        {trips.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="time-outline" size={34} color={C.muted} />

            <Text style={styles.emptyTitle}>No Trip History</Text>

            <Text style={styles.mutedText}>
              Your administrator-assigned trips will appear here.
            </Text>
          </View>
        ) : (
          trips.slice(0, 5).map((trip) => (
            <TouchableOpacity
              key={trip.id}
              style={styles.historyCard}
              onPress={() => setSelectedTrip(trip)}
              activeOpacity={0.85}
            >
              <View style={styles.busIconSmall}>
                <Ionicons name="bus" size={21} color={C.blue} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.tripTitle}>
                  {trip.busNumber || bus?.busNumber || "School Bus"}
                </Text>

                <Text style={styles.mutedText}>
                  {tripStatusLabel(trip.status)}
                </Text>

                <Text style={styles.historyDate}>
                  {dateText(
                    trip.startedAt || trip.assignedAt || trip.createdAt,
                  )}
                </Text>
              </View>

              <View
                style={[
                  styles.statusBadge,
                  trip.status === ACTIVE && styles.statusActive,
                  trip.status === COMPLETED && styles.statusCompleted,
                ]}
              >
                <Text
                  style={[
                    styles.statusBadgeText,
                    trip.status === ACTIVE && { color: C.green },
                    trip.status === COMPLETED && { color: C.muted },
                  ]}
                >
                  {trip.status.toUpperCase()}
                </Text>
              </View>
            </TouchableOpacity>
          ))
        )}

        {/* SAFETY NOTE */}
        <View style={styles.safetyCard}>
          <Ionicons name="shield-checkmark" size={30} color={C.blue} />

          <View style={{ flex: 1 }}>
            <Text style={styles.safetyTitle}>Safety Comes First!</Text>

            <Text style={styles.mutedText}>
              Drive carefully. Stop the vehicle safely before using the app or
              marking attendance.
            </Text>
          </View>
        </View>

        {/* LOGOUT */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={21} color="#FFFFFF" />
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        <Text style={styles.footer}>
          SafeRide • Safe journeys, peace of mind
        </Text>
      </ScrollView>

      {/* PROFILE EDIT MODAL */}
      <Modal
        visible={profileModal}
        transparent
        animationType="slide"
        onRequestClose={() => setProfileModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Driver Profile</Text>

                <Text style={styles.mutedText}>
                  Update your contact information
                </Text>
              </View>

              <TouchableOpacity onPress={() => setProfileModal(false)}>
                <Ionicons name="close-circle" size={27} color={C.muted} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Full Name</Text>

            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Enter full name"
              placeholderTextColor={C.muted}
            />

            <Text style={styles.inputLabel}>Phone Number</Text>

            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={15}
              placeholder="Enter phone number"
              placeholderTextColor={C.muted}
            />

            <Text style={styles.inputLabel}>Email</Text>

            <TextInput
              style={[styles.input, styles.disabledInput]}
              value={profile.email || user?.email || ""}
              editable={false}
            />

            <TouchableOpacity
              style={styles.saveButton}
              onPress={saveProfile}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveButtonText}>Save Profile</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* TRIP DETAIL MODAL */}
      <Modal
        visible={!!selectedTrip}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedTrip(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Trip Details</Text>

                <Text style={styles.mutedText}>
                  {selectedTrip ? tripStatusLabel(selectedTrip.status) : ""}
                </Text>
              </View>

              <TouchableOpacity onPress={() => setSelectedTrip(null)}>
                <Ionicons name="close-circle" size={27} color={C.muted} />
              </TouchableOpacity>
            </View>

            {selectedTrip && (
              <>
                <Detail label="Trip ID" value={selectedTrip.id} />

                <Detail
                  label="Bus Number"
                  value={selectedTrip.busNumber || bus?.busNumber || "—"}
                />

                <Detail
                  label="Driver"
                  value={selectedTrip.driverName || driverName}
                />

                <Detail
                  label="Status"
                  value={selectedTrip.status.toUpperCase()}
                />

                <Detail
                  label="Assigned At"
                  value={dateText(
                    selectedTrip.assignedAt || selectedTrip.createdAt,
                  )}
                />

                <Detail
                  label="Started At"
                  value={dateText(selectedTrip.startedAt)}
                />

                <Detail
                  label="Completed At"
                  value={dateText(selectedTrip.completedAt)}
                />

                <Detail
                  label="Duration"
                  value={durationText(
                    selectedTrip.startedAt,
                    selectedTrip.completedAt,
                  )}
                />

                {selectedTrip.status === ACTIVE && (
                  <TouchableOpacity
                    style={styles.saveButton}
                    onPress={() => {
                      setSelectedTrip(null);
                      openActiveTrip();
                    }}
                  >
                    <Text style={styles.saveButtonText}>Open Active Trip</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

// -------------------------------------------------------
// REUSABLE DETAIL ROW
// -------------------------------------------------------
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailLine}>
      <Text style={styles.detailLineLabel}>{label}</Text>

      <Text style={styles.detailLineValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

// -------------------------------------------------------
// STYLES
// -------------------------------------------------------
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.bg,
  },

  content: {
    paddingTop: 55,
    paddingHorizontal: 20,
    paddingBottom: 35,
  },

  loader: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.bg,
  },

  mutedText: {
    color: C.muted,
    fontSize: 12,
    lineHeight: 19,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 30,
  },

  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },

  logo: {
    width: 55,
    height: 55,
    borderRadius: 16,
    backgroundColor: C.green,
    alignItems: "center",
    justifyContent: "center",
  },

  brandName: {
    fontSize: 24,
    fontWeight: "900",
    color: C.navy,
  },

  brandSub: {
    color: C.muted,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 2,
    marginTop: 3,
  },

  headerButton: {
    width: 45,
    height: 45,
    borderRadius: 23,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },

  welcome: {
    fontSize: 28,
    fontWeight: "900",
    color: C.navy,
  },

  subtitle: {
    color: C.muted,
    fontSize: 14,
    marginTop: 7,
    marginBottom: 22,
  },

  profileCard: {
    backgroundColor: C.white,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    marginBottom: 25,
  },

  avatar: {
    width: 60,
    height: 60,
    borderRadius: 19,
    backgroundColor: C.blueLight,
    alignItems: "center",
    justifyContent: "center",
  },

  eyebrow: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.4,
    color: C.muted,
    marginBottom: 5,
  },

  profileName: {
    fontSize: 16,
    fontWeight: "900",
    color: C.navy,
    marginBottom: 4,
  },

  hero: {
    backgroundColor: "#2255C9",
    borderRadius: 27,
    padding: 22,
    marginBottom: 30,
  },

  heroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 22,
  },

  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255,255,255,0.17)",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 20,
  },

  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 5,
    backgroundColor: "#FFFFFF",
  },

  liveText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
  },

  heroTitle: {
    color: "#FFFFFF",
    fontSize: 26,
    fontWeight: "900",
    lineHeight: 34,
  },

  heroDescription: {
    color: "#E1EBFF",
    fontSize: 13,
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 20,
  },

  activeInfo: {
    padding: 13,
    backgroundColor: "rgba(255,255,255,0.13)",
    borderRadius: 13,
    marginBottom: 12,
  },

  activeInfoLabel: {
    color: "#DCE7FF",
    fontSize: 9,
    fontWeight: "900",
  },

  activeInfoValue: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "900",
    marginTop: 4,
  },

  primaryLightButton: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    minHeight: 50,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 15,
    marginTop: 4,
  },

  primaryLightText: {
    color: C.blue,
    fontSize: 14,
    fontWeight: "900",
  },

  resumeButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    padding: 12,
    marginTop: 10,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.18)",
  },

  resumeText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 12,
  },

  endButton: {
    backgroundColor: C.red,
    minHeight: 49,
    borderRadius: 13,
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  endButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },

  warningBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    padding: 12,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.18)",
  },

  warningText: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 5,
    marginBottom: 15,
  },

  sectionTitle: {
    color: C.navy,
    fontSize: 20,
    fontWeight: "900",
  },

  sectionSub: {
    color: C.muted,
    fontSize: 12,
    marginTop: 5,
  },

  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 28,
  },

  statCard: {
    flex: 1,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 19,
    padding: 12,
  },

  statIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },

  statNumber: {
    fontSize: 23,
    fontWeight: "900",
    color: C.navy,
  },

  statLabel: {
    fontSize: 10,
    color: C.muted,
    fontWeight: "700",
    marginTop: 3,
  },

  whiteCard: {
    backgroundColor: C.white,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    padding: 17,
    marginBottom: 25,
  },

  busTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 17,
  },

  busIcon: {
    width: 58,
    height: 58,
    borderRadius: 17,
    backgroundColor: C.blueLight,
    alignItems: "center",
    justifyContent: "center",
  },

  busNumber: {
    fontSize: 17,
    color: C.navy,
    fontWeight: "900",
    marginBottom: 4,
  },

  assignedBadge: {
    backgroundColor: C.greenLight,
    borderRadius: 15,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },

  assignedBadgeText: {
    color: C.green,
    fontSize: 9,
    fontWeight: "900",
  },

  detailsRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 14,
  },

  detailLabel: {
    fontSize: 9,
    color: C.muted,
    fontWeight: "900",
    marginBottom: 6,
  },

  detailValue: {
    color: C.navy,
    fontSize: 12,
    fontWeight: "800",
  },

  adminNote: {
    color: C.muted,
    fontSize: 10,
    marginTop: 15,
  },

  emptyState: {
    alignItems: "center",
    padding: 15,
    gap: 8,
  },

  countText: {
    color: C.blue,
    fontSize: 13,
    fontWeight: "900",
  },

  emptyCard: {
    alignItems: "center",
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 20,
    padding: 25,
    marginBottom: 18,
    gap: 7,
  },

  emptyTitle: {
    color: C.navy,
    fontWeight: "900",
    fontSize: 15,
  },

  tripCard: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 19,
    padding: 15,
    marginBottom: 11,
  },

  tripCardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  busIconSmall: {
    width: 45,
    height: 45,
    borderRadius: 14,
    backgroundColor: C.blueLight,
    alignItems: "center",
    justifyContent: "center",
  },

  tripTitle: {
    color: C.navy,
    fontSize: 14,
    fontWeight: "900",
    marginBottom: 4,
  },

  pendingBadge: {
    backgroundColor: C.orangeLight,
    padding: 7,
    borderRadius: 13,
  },

  pendingBadgeText: {
    color: C.orange,
    fontSize: 8,
    fontWeight: "900",
  },

  tripId: {
    color: C.muted,
    fontSize: 10,
    marginTop: 12,
  },

  startSmallButton: {
    backgroundColor: C.blue,
    borderRadius: 12,
    padding: 11,
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },

  startSmallText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },

  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 11,
    marginBottom: 27,
  },

  quickCard: {
    width: "48.5%",
    minHeight: 125,
    padding: 15,
    borderRadius: 18,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
  },

  quickTitle: {
    color: C.navy,
    fontWeight: "900",
    fontSize: 13,
    marginTop: 10,
  },

  quickSub: {
    color: C.muted,
    fontSize: 10,
    marginTop: 4,
  },

  historyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    padding: 13,
    marginBottom: 10,
  },

  historyDate: {
    color: C.muted,
    fontSize: 10,
    marginTop: 3,
  },

  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 13,
    backgroundColor: C.orangeLight,
  },

  statusActive: {
    backgroundColor: C.greenLight,
  },

  statusCompleted: {
    backgroundColor: "#EEF1F6",
  },

  statusBadgeText: {
    color: C.orange,
    fontSize: 8,
    fontWeight: "900",
  },

  safetyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 19,
    padding: 16,
    marginTop: 15,
    marginBottom: 22,
  },

  safetyTitle: {
    color: C.navy,
    fontSize: 14,
    fontWeight: "900",
    marginBottom: 4,
  },

  logoutButton: {
    height: 55,
    borderRadius: 16,
    backgroundColor: C.navy,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },

  logoutText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
  },

  footer: {
    textAlign: "center",
    color: "#9AA7B9",
    fontSize: 11,
    marginTop: 22,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(17,35,65,0.5)",
    justifyContent: "flex-end",
  },

  modalCard: {
    backgroundColor: C.white,
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 32,
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 15,
  },

  modalTitle: {
    color: C.navy,
    fontSize: 21,
    fontWeight: "900",
    marginBottom: 4,
  },

  inputLabel: {
    color: C.navy,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 13,
    marginBottom: 7,
  },

  input: {
    height: 49,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#FAFBFE",
    paddingHorizontal: 13,
    color: C.navy,
    fontSize: 13,
  },

  disabledInput: {
    backgroundColor: "#EEF1F6",
    color: C.muted,
  },

  saveButton: {
    height: 51,
    borderRadius: 13,
    backgroundColor: C.blue,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },

  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
  },

  detailLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  detailLineLabel: {
    color: C.muted,
    fontSize: 12,
    fontWeight: "700",
    flex: 0.8,
  },

  detailLineValue: {
    color: C.navy,
    fontSize: 12,
    fontWeight: "900",
    flex: 1.2,
    textAlign: "right",
  },
});
