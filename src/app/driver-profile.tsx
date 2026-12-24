import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged, User } from "firebase/auth";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { auth, db } from "../../firebase";

type Driver = {
  name?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  role?: string;
};

type Bus = {
  id: string;
  busNumber?: string;
  busType?: string;
  capacity?: string;
  registrationNumber?: string;
};

type Trip = {
  id: string;
  parentId?: string;
  status: string;
  busNumber?: string;
  routeName?: string;
  startedAt?: any;
  completedAt?: any;
};

const COLORS = {
  background: "#F3F6FC",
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
  purple: "#8856D8",
  purpleLight: "#F0E8FF",
  border: "#E5EAF2",
  red: "#D94350",
};

function formatDate(ts: any) {
  const date = ts?.toDate?.();

  if (!date) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusColor(status: string) {
  switch (status?.toLowerCase()) {
    case "started":
      return COLORS.green;
    case "completed":
      return COLORS.blue;
    default:
      return COLORS.orange;
  }
}

export default function DriverProfile() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authChecked, setAuthChecked] = useState(false);

  const [driver, setDriver] = useState<Driver>({});
  const [bus, setBus] = useState<Bus | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [studentCount, setStudentCount] = useState(0);
  const [loading, setLoading] = useState(true);

  // AUTH LISTENER
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthChecked(true);

      if (!currentUser) {
        router.replace("/login");
      }
    });

    return unsubscribe;
  }, []);

  // DRIVER PROFILE, BUS AND TRIPS
  useEffect(() => {
    if (!user) return;

    const uid = user.uid;
    const unsubscribers: (() => void)[] = [];

    unsubscribers.push(
      onSnapshot(
        doc(db, "users", uid),
        (snapshot) => {
          if (!snapshot.exists()) {
            setDriver({});
            return;
          }

          const data = snapshot.data() as Driver;

          if (data.role && data.role !== "driver") {
            Alert.alert("Access Denied", "This page is only for drivers.");
            router.replace("/login");
            return;
          }

          setDriver(data);
        },
        (error) => console.log("Driver profile error:", error.message),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, "buses"), where("driverId", "==", uid)),
        (snapshot) => {
          if (snapshot.empty) {
            setBus(null);
            return;
          }

          const item = snapshot.docs[0];
          const data = item.data();

          setBus({
            id: item.id,
            busNumber: data.busNumber || "",
            busType: data.busType || "",
            capacity: data.capacity || "",
            registrationNumber: data.registrationNumber || "",
          });
        },
        (error) => console.log("Bus error:", error.message),
      ),
    );

    unsubscribers.push(
      onSnapshot(
        query(collection(db, "trips"), where("driverId", "==", uid)),
        (snapshot) => {
          const list: Trip[] = snapshot.docs.map((item) => {
            const data = item.data();

            return {
              id: item.id,
              parentId: data.parentId || "",
              status: data.status || "assigned",
              busNumber: data.busNumber || "",
              routeName: data.routeName || "",
              startedAt: data.startedAt,
              completedAt: data.completedAt,
            };
          });

          list.sort((a, b) => {
            const aTime = a.startedAt?.toMillis?.() || 0;
            const bTime = b.startedAt?.toMillis?.() || 0;
            return bTime - aTime;
          });

          setTrips(list);
          setLoading(false);
        },
        (error) => {
          console.log("Trips error:", error.message);
          setLoading(false);
        },
      ),
    );

    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [user?.uid]);

  // COUNT UNIQUE STUDENTS LINKED TO TRIP PARENTS
  useEffect(() => {
    let cancelled = false;

    async function loadStudents() {
      const parentIds = [
        ...new Set(
          trips
            .map((trip) => trip.parentId)
            .filter((id): id is string => Boolean(id)),
        ),
      ];

      if (parentIds.length === 0) {
        setStudentCount(0);
        return;
      }

      try {
        const allChildren = new Set<string>();

        for (const parentId of parentIds) {
          const { getDocs } = await import("firebase/firestore");

          const result = await getDocs(
            query(
              collection(db, "children"),
              where("parentId", "==", parentId),
            ),
          );

          result.docs.forEach((child) => {
            allChildren.add(child.id);
          });
        }

        if (!cancelled) {
          setStudentCount(allChildren.size);
        }
      } catch (error) {
        console.log("Student count error:", error);
      }
    }

    loadStudents();

    return () => {
      cancelled = true;
    };
  }, [trips]);

  const driverName = driver.name || driver.fullName || "Driver";

  const activeTrips = trips.filter((trip) => trip.status === "started").length;

  const completedTrips = trips.filter(
    (trip) => trip.status === "completed",
  ).length;

  const assignedTrips = trips.filter((trip) =>
    ["assigned", "scheduled", "pending"].includes(trip.status),
  ).length;

  if (loading || !authChecked) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={COLORS.blue} />
        <Text style={styles.loaderText}>Loading Driver Profile...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.navy} />

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={23} color="#FFFFFF" />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Driver Profile</Text>

          <View style={{ width: 40 }} />
        </View>

        {/* PROFILE CARD */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={42} color={COLORS.blue} />
          </View>

          <Text style={styles.driverName}>{driverName}</Text>

          <Text style={styles.driverRole}>School Transport Driver</Text>

          <View style={styles.verifiedBadge}>
            <Ionicons name="shield-checkmark" size={15} color={COLORS.green} />
            <Text style={styles.verifiedText}>Driver Account</Text>
          </View>
        </View>

        {/* TRIP STATISTICS */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Trip Statistics</Text>
          <Text style={styles.sectionSubtitle}>Your transport activity</Text>

          <View style={styles.statsGrid}>
            <View style={styles.statCard}>
              <View
                style={[styles.statIcon, { backgroundColor: COLORS.blueLight }]}
              >
                <Ionicons name="navigate" size={22} color={COLORS.blue} />
              </View>
              <Text style={styles.statNumber}>{trips.length}</Text>
              <Text style={styles.statLabel}>Total Trips</Text>
            </View>

            <View style={styles.statCard}>
              <View
                style={[
                  styles.statIcon,
                  { backgroundColor: COLORS.greenLight },
                ]}
              >
                <Ionicons
                  name="radio-button-on"
                  size={22}
                  color={COLORS.green}
                />
              </View>
              <Text style={styles.statNumber}>{activeTrips}</Text>
              <Text style={styles.statLabel}>Active Trips</Text>
            </View>

            <View style={styles.statCard}>
              <View
                style={[
                  styles.statIcon,
                  { backgroundColor: COLORS.orangeLight },
                ]}
              >
                <Ionicons
                  name="checkmark-done-circle"
                  size={22}
                  color={COLORS.orange}
                />
              </View>
              <Text style={styles.statNumber}>{completedTrips}</Text>
              <Text style={styles.statLabel}>Completed</Text>
            </View>

            <View style={styles.statCard}>
              <View
                style={[
                  styles.statIcon,
                  { backgroundColor: COLORS.purpleLight },
                ]}
              >
                <Ionicons name="calendar" size={22} color={COLORS.purple} />
              </View>
              <Text style={styles.statNumber}>{assignedTrips}</Text>
              <Text style={styles.statLabel}>Assigned Trips</Text>
            </View>
          </View>
        </View>

        {/* DRIVER INFORMATION */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Personal Information</Text>

          <View style={styles.infoCard}>
            <InfoRow
              icon="person-outline"
              label="Full Name"
              value={driverName}
            />

            <InfoRow
              icon="mail-outline"
              label="Email Address"
              value={driver.email || user?.email || "Not available"}
            />

            <InfoRow
              icon="call-outline"
              label="Phone Number"
              value={driver.phone || "Not added"}
            />

            <InfoRow
              icon="shield-checkmark-outline"
              label="Account Role"
              value={driver.role || "driver"}
              last
            />
          </View>
        </View>

        {/* STUDENT INFORMATION */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Assigned Students</Text>
          <Text style={styles.sectionSubtitle}>
            Students linked to parents in your trips
          </Text>

          <View style={styles.studentCard}>
            <View style={styles.studentIcon}>
              <Ionicons name="people" size={27} color={COLORS.purple} />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.studentNumber}>{studentCount}</Text>
              <Text style={styles.studentLabel}>Assigned Students</Text>
            </View>
          </View>
        </View>

        {/* BUS INFORMATION */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Bus Information</Text>

          <View style={styles.infoCard}>
            {bus ? (
              <>
                <InfoRow
                  icon="bus-outline"
                  label="Bus Number"
                  value={bus.busNumber || "Not available"}
                />

                <InfoRow
                  icon="car-outline"
                  label="Bus Type"
                  value={bus.busType || "Not added"}
                />

                <InfoRow
                  icon="people-outline"
                  label="Bus Capacity"
                  value={bus.capacity || "Not added"}
                />

                <InfoRow
                  icon="document-text-outline"
                  label="Registration Number"
                  value={bus.registrationNumber || "Not added"}
                  last
                />
              </>
            ) : (
              <View style={styles.emptyBox}>
                <Ionicons name="bus-outline" size={35} color={COLORS.muted} />
                <Text style={styles.emptyTitle}>No Bus Assigned</Text>
                <Text style={styles.emptyText}>
                  Your bus information will appear here once assigned.
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* TRIP HISTORY */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Trip History</Text>
          <Text style={styles.sectionSubtitle}>
            Your recent trips and activities
          </Text>

          {trips.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="time-outline" size={35} color={COLORS.muted} />
              <Text style={styles.emptyTitle}>No Trips Found</Text>
              <Text style={styles.emptyText}>
                Your assigned and completed trips will appear here.
              </Text>
            </View>
          ) : (
            trips.map((trip) => (
              <View key={trip.id} style={styles.tripCard}>
                <View style={styles.tripTop}>
                  <View style={styles.tripIcon}>
                    <Ionicons name="bus" size={22} color={COLORS.blue} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.tripTitle}>
                      {trip.routeName || "School Transport Trip"}
                    </Text>
                    <Text style={styles.tripBus}>
                      Bus: {trip.busNumber || bus?.busNumber || "—"}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: getStatusColor(trip.status) + "20" },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: getStatusColor(trip.status) },
                      ]}
                    >
                      {trip.status}
                    </Text>
                  </View>
                </View>

                <View style={styles.tripDate}>
                  <Ionicons
                    name="time-outline"
                    size={15}
                    color={COLORS.muted}
                  />
                  <Text style={styles.tripDateText}>
                    Started: {formatDate(trip.startedAt)}
                  </Text>
                </View>

                {trip.completedAt && (
                  <View style={styles.tripDate}>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={15}
                      color={COLORS.green}
                    />
                    <Text style={styles.tripDateText}>
                      Completed: {formatDate(trip.completedAt)}
                    </Text>
                  </View>
                )}
              </View>
            ))
          )}
        </View>

        {/* BACK BUTTON */}
        <TouchableOpacity
          style={styles.backHomeButton}
          onPress={() => router.back()}
        >
          <Ionicons name="home-outline" size={20} color="#FFFFFF" />
          <Text style={styles.backHomeText}>Back to Dashboard</Text>
        </TouchableOpacity>

        <View style={{ height: 35 }} />
      </ScrollView>
    </View>
  );
}

// REUSABLE INFORMATION ROW
function InfoRow({
  icon,
  label,
  value,
  last = false,
}: {
  icon: any;
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.infoRow, !last && styles.infoBorder]}>
      <View style={styles.infoIcon}>
        <Ionicons name={icon} size={20} color={COLORS.blue} />
      </View>

      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  loader: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.background,
  },

  loaderText: {
    marginTop: 12,
    color: COLORS.muted,
    fontSize: 14,
  },

  header: {
    backgroundColor: COLORS.navy,
    paddingTop: 48,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },

  headerTitle: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "700",
  },

  profileCard: {
    backgroundColor: COLORS.white,
    marginHorizontal: 18,
    marginTop: 20,
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
    elevation: 3,
  },

  avatar: {
    width: 85,
    height: 85,
    borderRadius: 45,
    backgroundColor: COLORS.blueLight,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },

  driverName: {
    color: COLORS.navy,
    fontSize: 22,
    fontWeight: "800",
  },

  driverRole: {
    color: COLORS.muted,
    fontSize: 14,
    marginTop: 5,
  },

  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.greenLight,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    marginTop: 13,
    gap: 6,
  },

  verifiedText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: "700",
  },

  section: {
    marginHorizontal: 18,
    marginTop: 25,
  },

  sectionTitle: {
    color: COLORS.navy,
    fontSize: 18,
    fontWeight: "800",
  },

  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 5,
    marginBottom: 13,
  },

  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },

  statCard: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: COLORS.white,
    padding: 15,
    borderRadius: 15,
    elevation: 2,
  },

  statIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  statNumber: {
    color: COLORS.navy,
    fontSize: 25,
    fontWeight: "800",
    marginTop: 12,
  },

  statLabel: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 3,
  },

  infoCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    paddingHorizontal: 15,
    elevation: 2,
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    gap: 13,
  },

  infoBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  infoIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.blueLight,
    alignItems: "center",
    justifyContent: "center",
  },

  infoLabel: {
    color: COLORS.muted,
    fontSize: 12,
  },

  infoValue: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 4,
  },

  studentCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
    elevation: 2,
  },

  studentIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: COLORS.purpleLight,
    alignItems: "center",
    justifyContent: "center",
  },

  studentNumber: {
    color: COLORS.navy,
    fontSize: 26,
    fontWeight: "800",
  },

  studentLabel: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 3,
  },

  emptyBox: {
    alignItems: "center",
    padding: 25,
  },

  emptyTitle: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 10,
  },

  emptyText: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },

  tripCard: {
    backgroundColor: COLORS.white,
    padding: 16,
    borderRadius: 15,
    marginBottom: 12,
    elevation: 2,
  },

  tripTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },

  tripIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.blueLight,
    alignItems: "center",
    justifyContent: "center",
  },

  tripTitle: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: "800",
  },

  tripBus: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
  },

  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },

  statusText: {
    fontSize: 11,
    fontWeight: "800",
    textTransform: "capitalize",
  },

  tripDate: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 13,
  },

  tripDateText: {
    color: COLORS.muted,
    fontSize: 12,
  },

  backHomeButton: {
    marginHorizontal: 18,
    marginTop: 25,
    backgroundColor: COLORS.blue,
    padding: 16,
    borderRadius: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },

  backHomeText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
