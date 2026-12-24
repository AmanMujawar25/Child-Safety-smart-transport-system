import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    RefreshControl,
    SafeAreaView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { auth, db } from "../../firebase";

type Trip = {
  id: string;
  driverId?: string;
  driverName?: string;
  busNumber?: string;
  status?: string;
  childIds?: string[];
  stopsCount?: number;
  assignedAt?: any;
  startedAt?: any;
  completedAt?: any;
  createdAt?: any;
  [key: string]: any;
};

const C = {
  primary: "#246BFD",
  dark: "#172B4D",
  background: "#F4F7FC",
  white: "#FFFFFF",
  text: "#243247",
  muted: "#8290A5",
  border: "#E8EDF5",
  green: "#16A36A",
  orange: "#E99A25",
  red: "#E34D59",
  lightBlue: "#EAF1FF",
  lightGreen: "#E8F8F0",
  lightOrange: "#FFF5E5",
  lightRed: "#FFF0F0",
};

type Filter = "all" | "assigned" | "started" | "completed" | "cancelled";

function formatDate(value: any) {
  if (!value) return "Date unavailable";

  try {
    const date = value?.toDate ? value.toDate() : new Date(value);
    if (Number.isNaN(date.getTime())) return "Date unavailable";

    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Date unavailable";
  }
}

export default function AdminReports() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let unsubscribeTrips: (() => void) | undefined;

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
          Alert.alert("Access denied", "Only admins can access reports.");
          router.replace("/login");
          return;
        }

        unsubscribeTrips = onSnapshot(
          collection(db, "trips"),
          (snapshot) => {
            const list = snapshot.docs.map((item) => ({
              id: item.id,
              ...item.data(),
            })) as Trip[];

            list.sort((a, b) => {
              const aTime =
                a.createdAt?.toMillis?.() || a.assignedAt?.toMillis?.() || 0;
              const bTime =
                b.createdAt?.toMillis?.() || b.assignedAt?.toMillis?.() || 0;

              return bTime - aTime;
            });

            setTrips(list);
            setLoading(false);
            setRefreshing(false);
          },
          (error) => {
            console.log("Trip reports listener error:", error);
            setLoading(false);
            setRefreshing(false);

            Alert.alert(
              "Reports Error",
              "Unable to load trip reports. Please check Firestore permissions.",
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
      unsubscribeTrips?.();
    };
  }, []);

  const normalizedStatus = (trip: Trip) =>
    String(trip.status || "").toLowerCase();

  const totalTrips = trips.length;

  const assignedTrips = trips.filter((trip) =>
    ["assigned", "scheduled", "pending"].includes(normalizedStatus(trip)),
  ).length;

  const activeTrips = trips.filter(
    (trip) => normalizedStatus(trip) === "started",
  ).length;

  const completedTrips = trips.filter(
    (trip) => normalizedStatus(trip) === "completed",
  ).length;

  const cancelledTrips = trips.filter(
    (trip) => normalizedStatus(trip) === "cancelled",
  ).length;

  const driverSummary = useMemo(() => {
    const map: Record<
      string,
      { name: string; total: number; completed: number; active: number }
    > = {};

    trips.forEach((trip) => {
      const key = trip.driverId || trip.driverName || "unassigned";

      if (!map[key]) {
        map[key] = {
          name: trip.driverName || "Driver not assigned",
          total: 0,
          completed: 0,
          active: 0,
        };
      }

      map[key].total += 1;

      if (normalizedStatus(trip) === "completed") {
        map[key].completed += 1;
      }

      if (normalizedStatus(trip) === "started") {
        map[key].active += 1;
      }
    });

    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [trips]);

  const filteredTrips = useMemo(() => {
    if (filter === "all") return trips;

    return trips.filter((trip) => {
      const status = normalizedStatus(trip);

      if (filter === "assigned") {
        return ["assigned", "scheduled", "pending"].includes(status);
      }

      return status === filter;
    });
  }, [trips, filter]);

  const refresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 700);
  };

  const getStatusStyle = (status?: string) => {
    const value = String(status || "").toLowerCase();

    if (value === "completed") {
      return {
        backgroundColor: C.lightGreen,
        color: C.green,
      };
    }

    if (value === "started") {
      return {
        backgroundColor: C.lightBlue,
        color: C.primary,
      };
    }

    if (value === "cancelled") {
      return {
        backgroundColor: C.lightRed,
        color: C.red,
      };
    }

    return {
      backgroundColor: C.lightOrange,
      color: C.orange,
    };
  };

  const renderTrip = ({ item }: { item: Trip }) => {
    const statusStyle = getStatusStyle(item.status);

    return (
      <View style={styles.tripCard}>
        <View style={styles.tripTop}>
          <View style={styles.tripIcon}>
            <Ionicons name="navigate" size={20} color={C.primary} />
          </View>

          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.tripBus}>
              {item.busNumber || "Bus not specified"}
            </Text>
            <Text style={styles.tripDriver}>
              {item.driverName || "Driver not specified"}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              { backgroundColor: statusStyle.backgroundColor },
            ]}
          >
            <Text style={[styles.statusText, { color: statusStyle.color }]}>
              {item.status || "Unknown"}
            </Text>
          </View>
        </View>

        <View style={styles.tripDivider} />

        <View style={styles.tripDetailsRow}>
          <View style={styles.tripDetail}>
            <Ionicons name="people-outline" size={16} color={C.muted} />
            <Text style={styles.tripDetailText}>
              {Array.isArray(item.childIds)
                ? item.childIds.length
                : (item.stopsCount ?? 0)}{" "}
              Children
            </Text>
          </View>

          <View style={styles.tripDetail}>
            <Ionicons name="calendar-outline" size={16} color={C.muted} />
            <Text style={styles.tripDetailText}>
              {formatDate(item.createdAt || item.assignedAt)}
            </Text>
          </View>
        </View>

        {item.completedAt && (
          <View style={styles.completedRow}>
            <Ionicons
              name="checkmark-circle-outline"
              size={15}
              color={C.green}
            />
            <Text style={styles.completedText}>
              Completed: {formatDate(item.completedAt)}
            </Text>
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={C.white} />
        <ActivityIndicator size="large" color={C.primary} />
        <Text style={styles.loadingText}>Generating reports...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={22} color={C.dark} />
        </TouchableOpacity>

        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.headerTitle}>Admin Reports</Text>
          <Text style={styles.headerSubtitle}>SafeRide School Transport</Text>
        </View>

        <View style={styles.headerIcon}>
          <Ionicons name="stats-chart" size={21} color={C.primary} />
        </View>
      </View>

      <FlatList
        data={filteredTrips}
        keyExtractor={(item) => item.id}
        renderItem={renderTrip}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={C.primary}
          />
        }
        ListHeaderComponent={
          <>
            <View style={styles.welcome}>
              <Text style={styles.welcomeTitle}>Transport Reports</Text>
              <Text style={styles.welcomeSubtitle}>
                Overview of school transport trip activity.
              </Text>
            </View>

            {/* Main stats */}
            <View style={styles.totalCard}>
              <View style={styles.totalIcon}>
                <Ionicons name="analytics" size={26} color={C.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.totalLabel}>Total Trips</Text>
                <Text style={styles.totalNumber}>{totalTrips}</Text>
              </View>
              <View style={styles.liveTag}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>Live data</Text>
              </View>
            </View>

            {/* Status stats */}
            <View style={styles.statsGrid}>
              <View style={styles.statCard}>
                <View style={styles.statHeading}>
                  <View style={styles.orangeIcon}>
                    <Ionicons name="time" size={18} color={C.orange} />
                  </View>
                  <Text style={styles.statLabel}>Assigned</Text>
                </View>
                <Text style={styles.statNumber}>{assignedTrips}</Text>
              </View>

              <View style={styles.statCard}>
                <View style={styles.statHeading}>
                  <View style={styles.blueIcon}>
                    <Ionicons name="navigate" size={18} color={C.primary} />
                  </View>
                  <Text style={styles.statLabel}>Active</Text>
                </View>
                <Text style={styles.statNumber}>{activeTrips}</Text>
              </View>

              <View style={styles.statCard}>
                <View style={styles.statHeading}>
                  <View style={styles.greenIcon}>
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={C.green}
                    />
                  </View>
                  <Text style={styles.statLabel}>Completed</Text>
                </View>
                <Text style={styles.statNumber}>{completedTrips}</Text>
              </View>

              <View style={styles.statCard}>
                <View style={styles.statHeading}>
                  <View style={styles.redIcon}>
                    <Ionicons name="close-circle" size={18} color={C.red} />
                  </View>
                  <Text style={styles.statLabel}>Cancelled</Text>
                </View>
                <Text style={styles.statNumber}>{cancelledTrips}</Text>
              </View>
            </View>

            {/* Driver summary */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Driver Performance</Text>
              <Text style={styles.resultCount}>
                {driverSummary.length} drivers
              </Text>
            </View>

            {driverSummary.length === 0 ? (
              <View style={styles.smallEmpty}>
                <Text style={styles.smallEmptyText}>
                  No driver trip records available.
                </Text>
              </View>
            ) : (
              driverSummary.map((driver, index) => (
                <View key={`${driver.name}-${index}`} style={styles.driverCard}>
                  <View style={styles.driverAvatar}>
                    <Ionicons name="person" size={19} color={C.primary} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.driverSummaryName}>{driver.name}</Text>
                    <Text style={styles.driverSummarySub}>
                      {driver.total} total trips
                    </Text>
                  </View>

                  <View style={styles.driverNumbers}>
                    <Text style={styles.driverCompleted}>
                      {driver.completed} Done
                    </Text>
                    <Text style={styles.driverActive}>
                      {driver.active} Active
                    </Text>
                  </View>
                </View>
              ))
            )}

            {/* Trip history */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Trip Records</Text>
              <Text style={styles.resultCount}>
                {filteredTrips.length} records
              </Text>
            </View>

            <View style={styles.filterRow}>
              {(
                [
                  ["all", "All"],
                  ["assigned", "Assigned"],
                  ["started", "Active"],
                  ["completed", "Completed"],
                  ["cancelled", "Cancelled"],
                ] as [Filter, string][]
              ).map(([value, label]) => (
                <TouchableOpacity
                  key={value}
                  style={[
                    styles.filterButton,
                    filter === value && styles.activeFilter,
                  ]}
                  onPress={() => setFilter(value)}
                >
                  <Text
                    style={[
                      styles.filterText,
                      filter === value && styles.activeFilterText,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="document-text-outline"
                size={38}
                color={C.primary}
              />
            </View>
            <Text style={styles.emptyTitle}>No trip records found</Text>
            <Text style={styles.emptySubtitle}>
              Trip records matching this filter will appear here.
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
    backgroundColor: C.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.white,
  },
  loadingText: {
    marginTop: 12,
    color: C.muted,
    fontSize: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.white,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.background,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: C.dark,
  },
  headerSubtitle: {
    fontSize: 11,
    color: C.muted,
    marginTop: 3,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.lightBlue,
    justifyContent: "center",
    alignItems: "center",
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 35,
  },
  welcome: {
    marginTop: 23,
    marginBottom: 17,
  },
  welcomeTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: C.dark,
  },
  welcomeSubtitle: {
    fontSize: 13,
    color: C.muted,
    marginTop: 5,
  },
  totalCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 17,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 14,
  },
  totalIcon: {
    width: 49,
    height: 49,
    borderRadius: 13,
    backgroundColor: C.lightBlue,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 13,
  },
  totalLabel: {
    color: C.muted,
    fontSize: 12,
  },
  totalNumber: {
    fontSize: 26,
    fontWeight: "800",
    color: C.dark,
    marginTop: 3,
  },
  liveTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.lightGreen,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: C.green,
    marginRight: 5,
  },
  liveText: {
    fontSize: 10,
    fontWeight: "800",
    color: C.green,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 11,
  },
  statCard: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: C.white,
    borderRadius: 13,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
  },
  statHeading: {
    flexDirection: "row",
    alignItems: "center",
  },
  orangeIcon: {
    width: 31,
    height: 31,
    borderRadius: 9,
    backgroundColor: C.lightOrange,
    alignItems: "center",
    justifyContent: "center",
  },
  blueIcon: {
    width: 31,
    height: 31,
    borderRadius: 9,
    backgroundColor: C.lightBlue,
    alignItems: "center",
    justifyContent: "center",
  },
  greenIcon: {
    width: 31,
    height: 31,
    borderRadius: 9,
    backgroundColor: C.lightGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  redIcon: {
    width: 31,
    height: 31,
    borderRadius: 9,
    backgroundColor: C.lightRed,
    alignItems: "center",
    justifyContent: "center",
  },
  statLabel: {
    fontSize: 12,
    color: C.muted,
    fontWeight: "600",
    marginLeft: 8,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: "800",
    color: C.dark,
    marginTop: 10,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 24,
    marginBottom: 13,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: C.dark,
  },
  resultCount: {
    fontSize: 11,
    color: C.muted,
  },
  driverCard: {
    backgroundColor: C.white,
    borderRadius: 13,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  driverAvatar: {
    width: 39,
    height: 39,
    borderRadius: 11,
    backgroundColor: C.lightBlue,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  driverSummaryName: {
    fontSize: 13,
    color: C.dark,
    fontWeight: "800",
  },
  driverSummarySub: {
    fontSize: 11,
    color: C.muted,
    marginTop: 4,
  },
  driverNumbers: {
    alignItems: "flex-end",
  },
  driverCompleted: {
    color: C.green,
    fontSize: 10,
    fontWeight: "700",
  },
  driverActive: {
    color: C.primary,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 5,
  },
  smallEmpty: {
    backgroundColor: C.white,
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
  },
  smallEmptyText: {
    color: C.muted,
    fontSize: 12,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    marginBottom: 13,
  },
  filterButton: {
    paddingHorizontal: 11,
    paddingVertical: 9,
    backgroundColor: C.white,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.border,
  },
  activeFilter: {
    backgroundColor: C.primary,
    borderColor: C.primary,
  },
  filterText: {
    fontSize: 10,
    fontWeight: "700",
    color: C.muted,
  },
  activeFilterText: {
    color: C.white,
  },
  tripCard: {
    backgroundColor: C.white,
    borderRadius: 14,
    padding: 14,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: C.border,
  },
  tripTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  tripIcon: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: C.lightBlue,
    justifyContent: "center",
    alignItems: "center",
  },
  tripBus: {
    fontSize: 13,
    fontWeight: "800",
    color: C.dark,
  },
  tripDriver: {
    fontSize: 11,
    color: C.muted,
    marginTop: 4,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "800",
    textTransform: "capitalize",
  },
  tripDivider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 12,
  },
  tripDetailsRow: {
    gap: 9,
  },
  tripDetail: {
    flexDirection: "row",
    alignItems: "center",
  },
  tripDetailText: {
    fontSize: 11,
    color: C.text,
    marginLeft: 7,
  },
  completedRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },
  completedText: {
    fontSize: 10,
    color: C.green,
    marginLeft: 6,
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 38,
  },
  emptyIcon: {
    width: 75,
    height: 75,
    borderRadius: 20,
    backgroundColor: C.lightBlue,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: C.dark,
    marginTop: 15,
  },
  emptySubtitle: {
    fontSize: 12,
    color: C.muted,
    textAlign: "center",
    marginTop: 7,
  },
});
