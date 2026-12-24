import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { auth, db } from "../../firebase";

type Trip = {
  id: string;
  driverId: string;
  driverName?: string;
  busId?: string;
  busNumber?: string;
  busType?: string;
  childIds?: string[];
  stopsCount?: number;
  currentStopIndex?: number;
  status: string;
  assignedAt?: any;
  createdAt?: any;
  startedAt?: any;
  completedAt?: any;
  endedAt?: any;
};

type FilterType = "all" | "assigned" | "started" | "completed";

const COLORS = {
  blue: "#2864D9",
  navy: "#19345B",
  background: "#F3F6FC",
  white: "#FFFFFF",
  muted: "#7D8BA1",
  green: "#159B82",
  red: "#D9534F",
  orange: "#E69A22",
  border: "#E5EAF2",
};

function getDateValue(value: any): Date | null {
  if (!value) return null;

  if (typeof value.toDate === "function") {
    return value.toDate();
  }

  if (value instanceof Date) {
    return value;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateTime(trip: Trip) {
  const date =
    getDateValue(trip.startedAt) ||
    getDateValue(trip.assignedAt) ||
    getDateValue(trip.createdAt);

  if (!date) return "Date not available";

  const weekday = date.toLocaleDateString("en-IN", {
    weekday: "long",
  });

  const formattedDate = date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const formattedTime = date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  return `${weekday}, ${formattedDate} • ${formattedTime}`;
}

function getStatusLabel(status: string) {
  switch (status?.toLowerCase()) {
    case "assigned":
      return "Assigned";
    case "started":
      return "In Progress";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
    default:
      return status || "Unknown";
  }
}

function getStatusColor(status: string) {
  switch (status?.toLowerCase()) {
    case "started":
      return COLORS.green;
    case "completed":
      return COLORS.blue;
    case "cancelled":
      return COLORS.red;
    default:
      return COLORS.orange;
  }
}

function getStatusIcon(status: string): keyof typeof Ionicons.glyphMap {
  switch (status?.toLowerCase()) {
    case "started":
      return "navigate-circle";
    case "completed":
      return "checkmark-circle";
    case "cancelled":
      return "close-circle";
    default:
      return "time";
  }
}

export default function TripHistoryScreen() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterType>("all");
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);

  useEffect(() => {
    const user = auth.currentUser;

    if (!user) {
      setLoading(false);
      Alert.alert("Login Required", "Please login to view your trip history.", [
        {
          text: "OK",
          onPress: () => router.replace("/login"),
        },
      ]);
      return;
    }

    const tripsQuery = query(
      collection(db, "trips"),
      where("driverId", "==", user.uid),
    );

    const unsubscribe = onSnapshot(
      tripsQuery,
      (snapshot) => {
        const result = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<Trip, "id">),
        }));

        result.sort((a, b) => {
          const dateA =
            getDateValue(a.startedAt) ||
            getDateValue(a.assignedAt) ||
            getDateValue(a.createdAt);

          const dateB =
            getDateValue(b.startedAt) ||
            getDateValue(b.assignedAt) ||
            getDateValue(b.createdAt);

          return (dateB?.getTime() || 0) - (dateA?.getTime() || 0);
        });

        setTrips(result);
        setLoading(false);
        setRefreshing(false);
      },
      (error) => {
        console.log("Trip history error:", error);
        setLoading(false);
        setRefreshing(false);

        Alert.alert(
          "Unable to Load",
          "Trip history load nahi ho rahi. Firestore rules check karo.",
        );
      },
    );

    return () => unsubscribe();
  }, []);

  const filteredTrips = useMemo(() => {
    if (filter === "all") return trips;

    return trips.filter((trip) => trip.status?.toLowerCase() === filter);
  }, [trips, filter]);

  const stats = useMemo(() => {
    return {
      total: trips.length,
      assigned: trips.filter(
        (trip) => trip.status?.toLowerCase() === "assigned",
      ).length,
      started: trips.filter((trip) => trip.status?.toLowerCase() === "started")
        .length,
      completed: trips.filter(
        (trip) => trip.status?.toLowerCase() === "completed",
      ).length,
    };
  }, [trips]);

  const onRefresh = () => {
    setRefreshing(true);

    // Firestore onSnapshot automatically refreshes the list.
    // This state gives the user pull-to-refresh feedback.
    setTimeout(() => setRefreshing(false), 800);
  };

  const openTrip = (trip: Trip) => {
    setSelectedTrip(trip);
  };

  const openLiveTracking = (trip: Trip) => {
    if (trip.status?.toLowerCase() !== "started") {
      Alert.alert(
        "Trip Not Active",
        "Live tracking sirf started trip ke liye available hai.",
      );
      return;
    }

    setSelectedTrip(null);

    router.push({
      pathname: "/bus-tracking",
      params: { tripId: trip.id },
    });
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ActivityIndicator size="large" color={COLORS.blue} />
        <Text style={styles.loaderText}>Loading Trip History...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.blue]}
          />
        }
        contentContainerStyle={styles.scrollContent}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Ionicons name="arrow-back" size={24} color={COLORS.navy} />
          </TouchableOpacity>

          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Trip History</Text>
            <Text style={styles.headerSubtitle}>
              Your complete journey records
            </Text>
          </View>

          <View style={styles.headerIcon}>
            <Ionicons name="time-outline" size={23} color={COLORS.blue} />
          </View>
        </View>

        {/* SUMMARY */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.summaryLabel}>TOTAL TRIPS</Text>
              <Text style={styles.summaryNumber}>{stats.total}</Text>
            </View>

            <View style={styles.summaryIcon}>
              <Ionicons name="bus" size={29} color="#FFFFFF" />
            </View>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryStats}>
            <View style={styles.summaryStat}>
              <View
                style={[styles.statDot, { backgroundColor: COLORS.orange }]}
              />
              <Text style={styles.summaryStatText}>
                {stats.assigned} Assigned
              </Text>
            </View>

            <View style={styles.summaryStat}>
              <View style={[styles.statDot, { backgroundColor: "#FFFFFF" }]} />
              <Text style={styles.summaryStatText}>{stats.started} Active</Text>
            </View>

            <View style={styles.summaryStat}>
              <View style={[styles.statDot, { backgroundColor: "#8CE2C7" }]} />
              <Text style={styles.summaryStatText}>
                {stats.completed} Completed
              </Text>
            </View>
          </View>
        </View>

        {/* FILTERS */}
        <Text style={styles.sectionTitle}>All Journeys</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterContainer}
        >
          {(
            [
              { key: "all", label: "All Trips" },
              { key: "assigned", label: "Assigned" },
              { key: "started", label: "Active" },
              { key: "completed", label: "Completed" },
            ] as { key: FilterType; label: string }[]
          ).map((item) => (
            <TouchableOpacity
              key={item.key}
              style={[
                styles.filterButton,
                filter === item.key && styles.filterButtonActive,
              ]}
              onPress={() => setFilter(item.key)}
            >
              <Text
                style={[
                  styles.filterText,
                  filter === item.key && styles.filterTextActive,
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* TRIP LIST */}
        {filteredTrips.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="file-tray-outline" size={38} color="#9AA8BC" />
            </View>

            <Text style={styles.emptyTitle}>No Trips Found</Text>

            <Text style={styles.emptyDescription}>
              {filter === "all"
                ? "Your assigned trips will appear here."
                : `There are no ${filter} trips available.`}
            </Text>

            {filter !== "all" && (
              <TouchableOpacity
                style={styles.resetButton}
                onPress={() => setFilter("all")}
              >
                <Text style={styles.resetButtonText}>Show All Trips</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          filteredTrips.map((trip, index) => {
            const status = trip.status?.toLowerCase() || "unknown";
            const statusColor = getStatusColor(status);
            const stopCount = trip.stopsCount || 0;
            const progress = Math.min(trip.currentStopIndex || 0, stopCount);

            return (
              <TouchableOpacity
                key={trip.id}
                activeOpacity={0.85}
                style={styles.tripCard}
                onPress={() => openTrip(trip)}
              >
                <View style={styles.tripCardHeader}>
                  <View style={styles.tripIcon}>
                    <Ionicons name="bus" size={24} color={COLORS.blue} />
                  </View>

                  <View style={styles.tripMainInfo}>
                    <Text style={styles.busNumber}>
                      {trip.busNumber || "School Bus"}
                    </Text>

                    <Text style={styles.busType}>
                      {trip.busType || "School Transport"}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: `${statusColor}18` },
                    ]}
                  >
                    <Ionicons
                      name={getStatusIcon(status)}
                      size={13}
                      color={statusColor}
                    />
                    <Text style={[styles.statusText, { color: statusColor }]}>
                      {getStatusLabel(status)}
                    </Text>
                  </View>
                </View>

                <View style={styles.tripDivider} />

                <View style={styles.tripDateRow}>
                  <Ionicons
                    name="calendar-outline"
                    size={16}
                    color={COLORS.muted}
                  />
                  <Text style={styles.tripDate}>{formatDateTime(trip)}</Text>
                </View>

                <View style={styles.tripDetails}>
                  <View style={styles.detailItem}>
                    <Ionicons
                      name="location-outline"
                      size={17}
                      color={COLORS.blue}
                    />
                    <Text style={styles.detailText}>{stopCount} Stops</Text>
                  </View>

                  <View style={styles.detailItem}>
                    <Ionicons
                      name="people-outline"
                      size={17}
                      color={COLORS.blue}
                    />
                    <Text style={styles.detailText}>
                      {trip.childIds?.length || stopCount} Students
                    </Text>
                  </View>
                </View>

                {status === "started" && (
                  <View style={styles.progressSection}>
                    <View style={styles.progressHeader}>
                      <Text style={styles.progressLabel}>Trip Progress</Text>
                      <Text style={styles.progressValue}>
                        {progress}/{stopCount} stops
                      </Text>
                    </View>

                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          {
                            width: `${
                              stopCount ? (progress / stopCount) * 100 : 0
                            }%`,
                          },
                        ]}
                      />
                    </View>
                  </View>
                )}

                <View style={styles.cardFooter}>
                  <Text style={styles.viewDetails}>View Trip Details</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={17}
                    color={COLORS.blue}
                  />
                </View>
              </TouchableOpacity>
            );
          })
        )}

        <View style={styles.footer}>
          <Ionicons name="shield-checkmark" size={15} color="#9AA8BC" />
          <Text style={styles.footerText}>
            SafeRide • Safe journeys, peace of mind
          </Text>
        </View>
      </ScrollView>

      {/* TRIP DETAILS */}
      {selectedTrip && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Trip Details</Text>
                <Text style={styles.modalSubtitle}>
                  Complete journey information
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setSelectedTrip(null)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={23} color={COLORS.navy} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBus}>
              <View style={styles.modalBusIcon}>
                <Ionicons name="bus" size={28} color={COLORS.blue} />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.modalBusNumber}>
                  {selectedTrip.busNumber || "School Bus"}
                </Text>
                <Text style={styles.modalBusType}>
                  {selectedTrip.busType || "School Transport"}
                </Text>
              </View>
            </View>

            <View style={styles.modalInfoRow}>
              <Text style={styles.modalLabel}>Trip Status</Text>
              <Text
                style={[
                  styles.modalValue,
                  { color: getStatusColor(selectedTrip.status) },
                ]}
              >
                {getStatusLabel(selectedTrip.status)}
              </Text>
            </View>

            <View style={styles.modalInfoRow}>
              <Text style={styles.modalLabel}>Date & Time</Text>
              <Text style={styles.modalValue}>
                {formatDateTime(selectedTrip)}
              </Text>
            </View>

            <View style={styles.modalInfoRow}>
              <Text style={styles.modalLabel}>Total Stops</Text>
              <Text style={styles.modalValue}>
                {selectedTrip.stopsCount || 0}
              </Text>
            </View>

            <View style={styles.modalInfoRow}>
              <Text style={styles.modalLabel}>Students</Text>
              <Text style={styles.modalValue}>
                {selectedTrip.childIds?.length || 0}
              </Text>
            </View>

            {getDateValue(selectedTrip.completedAt) && (
              <View style={styles.modalInfoRow}>
                <Text style={styles.modalLabel}>Completed At</Text>
                <Text style={styles.modalValue}>
                  {getDateValue(selectedTrip.completedAt)?.toLocaleString(
                    "en-IN",
                  )}
                </Text>
              </View>
            )}

            {selectedTrip.status?.toLowerCase() === "started" && (
              <TouchableOpacity
                style={styles.trackButton}
                onPress={() => openLiveTracking(selectedTrip)}
              >
                <Ionicons name="navigate" size={19} color="#FFFFFF" />
                <Text style={styles.trackButtonText}>Open Live Tracking</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.closeModalButton}
              onPress={() => setSelectedTrip(null)}
            >
              <Text style={styles.closeModalText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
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
    backgroundColor: COLORS.background,
    justifyContent: "center",
    alignItems: "center",
  },
  loaderText: {
    color: COLORS.muted,
    marginTop: 12,
    fontWeight: "600",
  },
  scrollContent: {
    paddingBottom: 30,
  },
  header: {
    backgroundColor: COLORS.white,
    paddingTop: 55,
    paddingHorizontal: 20,
    paddingBottom: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F0F4FA",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: "900",
    color: COLORS.navy,
  },
  headerSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#E5EEFF",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryCard: {
    backgroundColor: COLORS.blue,
    marginHorizontal: 18,
    marginTop: 18,
    borderRadius: 19,
    padding: 19,
  },
  summaryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryLabel: {
    color: "#DCE8FF",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  summaryNumber: {
    color: "#FFFFFF",
    fontSize: 34,
    fontWeight: "900",
    marginTop: 5,
  },
  summaryIcon: {
    width: 53,
    height: 53,
    borderRadius: 16,
    backgroundColor: "#FFFFFF30",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryDivider: {
    height: 1,
    backgroundColor: "#FFFFFF40",
    marginVertical: 15,
  },
  summaryStats: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
  },
  summaryStat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
  },
  summaryStatText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: COLORS.navy,
    marginTop: 25,
    marginHorizontal: 20,
  },
  filterContainer: {
    paddingHorizontal: 18,
    paddingTop: 13,
    paddingBottom: 15,
    gap: 9,
  },
  filterButton: {
    paddingHorizontal: 17,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterButtonActive: {
    backgroundColor: COLORS.blue,
    borderColor: COLORS.blue,
  },
  filterText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "800",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  tripCard: {
    backgroundColor: COLORS.white,
    marginHorizontal: 18,
    marginBottom: 13,
    padding: 15,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tripCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  tripIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: "#E5EEFF",
    alignItems: "center",
    justifyContent: "center",
  },
  tripMainInfo: {
    flex: 1,
  },
  busNumber: {
    fontSize: 15,
    fontWeight: "900",
    color: COLORS.navy,
  },
  busType: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 4,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 10,
  },
  statusText: {
    fontSize: 9,
    fontWeight: "900",
  },
  tripDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 13,
  },
  tripDateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tripDate: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "600",
    flex: 1,
  },
  tripDetails: {
    flexDirection: "row",
    gap: 22,
    marginTop: 14,
  },
  detailItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  detailText: {
    color: COLORS.navy,
    fontSize: 11,
    fontWeight: "700",
  },
  progressSection: {
    marginTop: 15,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 7,
  },
  progressLabel: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: "700",
  },
  progressValue: {
    color: COLORS.blue,
    fontSize: 10,
    fontWeight: "900",
  },
  progressTrack: {
    height: 6,
    backgroundColor: "#E7ECF4",
    borderRadius: 5,
    overflow: "hidden",
  },
  progressFill: {
    height: 6,
    backgroundColor: COLORS.green,
    borderRadius: 5,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 5,
    marginTop: 14,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  viewDetails: {
    color: COLORS.blue,
    fontSize: 11,
    fontWeight: "900",
  },
  emptyCard: {
    marginHorizontal: 18,
    backgroundColor: COLORS.white,
    borderRadius: 17,
    padding: 30,
    alignItems: "center",
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#F0F4FA",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    color: COLORS.navy,
    fontSize: 17,
    fontWeight: "900",
    marginTop: 15,
  },
  emptyDescription: {
    color: COLORS.muted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 7,
    lineHeight: 19,
  },
  resetButton: {
    marginTop: 15,
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: "#E5EEFF",
    borderRadius: 10,
  },
  resetButtonText: {
    color: COLORS.blue,
    fontSize: 11,
    fontWeight: "900",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    marginTop: 22,
  },
  footerText: {
    color: "#9AA8BC",
    fontSize: 10,
    fontWeight: "600",
  },
  modalOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#00000080",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
  },
  modalTitle: {
    color: COLORS.navy,
    fontSize: 20,
    fontWeight: "900",
  },
  modalSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "#F0F4FA",
    alignItems: "center",
    justifyContent: "center",
  },
  modalBus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 13,
    backgroundColor: "#F3F6FC",
    borderRadius: 13,
    marginBottom: 15,
  },
  modalBusIcon: {
    width: 48,
    height: 48,
    borderRadius: 13,
    backgroundColor: "#E5EEFF",
    alignItems: "center",
    justifyContent: "center",
  },
  modalBusNumber: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: "900",
  },
  modalBusType: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },
  modalInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  modalLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "600",
    flex: 1,
  },
  modalValue: {
    color: COLORS.navy,
    fontSize: 11,
    fontWeight: "900",
    flex: 1.5,
    textAlign: "right",
  },
  trackButton: {
    backgroundColor: COLORS.blue,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 14,
    borderRadius: 12,
    marginTop: 18,
  },
  trackButtonText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 12,
  },
  closeModalButton: {
    alignItems: "center",
    padding: 13,
    marginTop: 8,
  },
  closeModalText: {
    color: COLORS.muted,
    fontWeight: "800",
    fontSize: 12,
  },
});
