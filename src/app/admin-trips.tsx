import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";

import {
    ActivityIndicator,
    Alert,
    SafeAreaView,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { auth, db } from "../../firebase";

const C = {
  primary: "#2563EB",
  dark: "#142B4A",
  background: "#F3F6FC",
  white: "#FFFFFF",
  muted: "#8290A5",
  border: "#E8EDF5",
  green: "#16A36A",
  orange: "#E99A24",
  red: "#E54848",
  purple: "#805AD5",
  text: "#263B59",
};

type TripStatus =
  | "all"
  | "started"
  | "assigned"
  | "scheduled"
  | "pending"
  | "completed";

type Trip = {
  id: string;
  driverId?: string;
  driverName?: string;
  busId?: string;
  busNumber?: string;
  busType?: string;
  childIds?: string[];
  parentIds?: string[];
  parentId?: string;
  stopsCount?: number;
  currentStopIndex?: number;
  status?: string;
  assignedBy?: string;
  assignedAt?: any;
  createdAt?: any;
  startedAt?: any;
  completedAt?: any;
  endedAt?: any;
};

type IconName = keyof typeof Ionicons.glyphMap;

const FILTERS: {
  label: string;
  value: TripStatus;
}[] = [
  { label: "All", value: "all" },
  { label: "Active", value: "started" },
  { label: "Assigned", value: "assigned" },
  { label: "Scheduled", value: "scheduled" },
  { label: "Pending", value: "pending" },
  { label: "Completed", value: "completed" },
];

function getDateValue(value: any): number {
  if (!value) return 0;

  if (typeof value.toMillis === "function") {
    return value.toMillis();
  }

  if (typeof value.toDate === "function") {
    return value.toDate().getTime();
  }

  if (value instanceof Date) {
    return value.getTime();
  }

  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  return 0;
}

function formatDate(value: any): string {
  const timestamp = getDateValue(value);

  if (!timestamp) return "Date not available";

  return new Date(timestamp).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusColor(status: string) {
  switch (status.toLowerCase()) {
    case "started":
      return C.green;

    case "assigned":
    case "scheduled":
      return C.orange;

    case "pending":
      return C.purple;

    case "completed":
      return C.primary;

    default:
      return C.muted;
  }
}

function getStatusBackground(status: string) {
  switch (status.toLowerCase()) {
    case "started":
      return "#E4F8EF";

    case "assigned":
    case "scheduled":
      return "#FFF3DE";

    case "pending":
      return "#F0EAFE";

    case "completed":
      return "#E8F1FF";

    default:
      return "#EEF2F7";
  }
}

function getStatusIcon(status: string): IconName {
  switch (status.toLowerCase()) {
    case "started":
      return "navigate";

    case "assigned":
      return "calendar";

    case "scheduled":
      return "time";

    case "pending":
      return "hourglass";

    case "completed":
      return "checkmark-circle";

    default:
      return "help-circle";
  }
}

export default function AdminTrips() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<TripStatus>("all");

  const [adminVerified, setAdminVerified] = useState(false);

  // ADMIN AUTHENTICATION + REAL-TIME TRIPS
  useEffect(() => {
    let mounted = true;
    let unsubscribeTrips: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace("/login");
        if (mounted) setLoading(false);
        return;
      }

      try {
        const adminSnapshot = await getDoc(doc(db, "users", user.uid));

        if (!mounted) return;

        const role = adminSnapshot.exists()
          ? String(adminSnapshot.data().role || "").toLowerCase()
          : "";

        if (role !== "admin") {
          Alert.alert(
            "Access Denied",
            "Only administrators can access Trip Management.",
          );

          router.replace("/login");
          setLoading(false);
          return;
        }

        setAdminVerified(true);

        unsubscribeTrips = onSnapshot(
          collection(db, "trips"),
          (snapshot) => {
            if (!mounted) return;

            const tripList: Trip[] = snapshot.docs.map(
              (tripDoc) =>
                ({
                  id: tripDoc.id,
                  ...tripDoc.data(),
                }) as Trip,
            );

            tripList.sort((a, b) => {
              const dateA = getDateValue(
                a.startedAt || a.assignedAt || a.createdAt,
              );

              const dateB = getDateValue(
                b.startedAt || b.assignedAt || b.createdAt,
              );

              return dateB - dateA;
            });

            setTrips(tripList);
            setLoading(false);
          },
          (error) => {
            console.log("Trips listener error:", error);

            if (mounted) {
              setLoading(false);

              Alert.alert(
                "Loading Error",
                error.message ||
                  "Unable to load trips. Check Firestore permissions.",
              );
            }
          },
        );
      } catch (error: any) {
        console.log("Admin verification error:", error);

        if (mounted) {
          setLoading(false);

          Alert.alert(
            "Error",
            error.message || "Unable to verify administrator.",
          );

          router.replace("/login");
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribeAuth();
      unsubscribeTrips?.();
    };
  }, []);

  // TRIP COUNTS
  const counts = useMemo(() => {
    return {
      all: trips.length,

      started: trips.filter(
        (trip) => String(trip.status || "").toLowerCase() === "started",
      ).length,

      assigned: trips.filter(
        (trip) => String(trip.status || "").toLowerCase() === "assigned",
      ).length,

      scheduled: trips.filter(
        (trip) => String(trip.status || "").toLowerCase() === "scheduled",
      ).length,

      pending: trips.filter(
        (trip) => String(trip.status || "").toLowerCase() === "pending",
      ).length,

      completed: trips.filter(
        (trip) => String(trip.status || "").toLowerCase() === "completed",
      ).length,
    };
  }, [trips]);

  // FILTER + SEARCH
  const filteredTrips = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    return trips.filter((trip) => {
      const status = String(trip.status || "").toLowerCase();

      const matchesFilter =
        selectedFilter === "all" || status === selectedFilter;

      const matchesSearch =
        !searchText ||
        String(trip.busNumber || "")
          .toLowerCase()
          .includes(searchText) ||
        String(trip.driverName || "")
          .toLowerCase()
          .includes(searchText) ||
        String(trip.busType || "")
          .toLowerCase()
          .includes(searchText) ||
        trip.id.toLowerCase().includes(searchText);

      return matchesFilter && matchesSearch;
    });
  }, [trips, search, selectedFilter]);

  // TRIP DETAILS
  const showTripDetails = (trip: Trip) => {
    const status = String(trip.status || "unknown").toUpperCase();

    Alert.alert(
      "Trip Details",
      `Bus Number: ${trip.busNumber || "Not assigned"}\n\n` +
        `Bus Type: ${trip.busType || "Not available"}\n\n` +
        `Driver: ${trip.driverName || "Not assigned"}\n\n` +
        `Children: ${trip.childIds?.length ?? 0}\n\n` +
        `Stops: ${trip.stopsCount ?? 0}\n\n` +
        `Status: ${status}\n\n` +
        `Assigned At: ${formatDate(trip.assignedAt || trip.createdAt)}\n\n` +
        `Started At: ${formatDate(trip.startedAt)}\n\n` +
        `Completed At: ${formatDate(trip.completedAt || trip.endedAt)}\n\n` +
        `Trip ID: ${trip.id}`,
      [{ text: "Close", style: "cancel" }],
    );
  };

  // STATUS FILTER BUTTON
  const FilterButton = ({
    label,
    value,
    count,
  }: {
    label: string;
    value: TripStatus;
    count: number;
  }) => {
    const active = selectedFilter === value;

    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setSelectedFilter(value)}
        style={[styles.filterButton, active && styles.filterButtonActive]}
      >
        <Text style={[styles.filterText, active && styles.filterTextActive]}>
          {label}
        </Text>

        <View style={[styles.filterCount, active && styles.filterCountActive]}>
          <Text
            style={[
              styles.filterCountText,
              active && styles.filterCountTextActive,
            ]}
          >
            {count}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  // TRIP CARD
  const TripCard = ({ trip }: { trip: Trip }) => {
    const status = String(trip.status || "unknown").toLowerCase();

    const statusColor = getStatusColor(status);
    const statusBackground = getStatusBackground(status);

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.tripCard}
        onPress={() => showTripDetails(trip)}
      >
        {/* CARD HEADER */}
        <View style={styles.tripCardHeader}>
          <View style={styles.busInfo}>
            <View style={styles.busIcon}>
              <Ionicons name="bus" size={23} color={C.primary} />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.busNumber}>
                {trip.busNumber || "Bus not assigned"}
              </Text>

              <Text style={styles.busType}>
                {trip.busType || "School Transport"}
              </Text>
            </View>
          </View>

          <View
            style={[styles.statusBadge, { backgroundColor: statusBackground }]}
          >
            <View
              style={[styles.statusDot, { backgroundColor: statusColor }]}
            />

            <Text style={[styles.statusBadgeText, { color: statusColor }]}>
              {status.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.cardDivider} />

        {/* DRIVER DETAILS */}
        <View style={styles.tripInfoRow}>
          <View style={styles.infoLeft}>
            <Ionicons name="person-circle-outline" size={19} color={C.muted} />

            <Text style={styles.infoLabel}>Driver</Text>
          </View>

          <Text style={styles.infoValue} numberOfLines={1}>
            {trip.driverName || "Not assigned"}
          </Text>
        </View>

        {/* CHILDREN */}
        <View style={styles.tripInfoRow}>
          <View style={styles.infoLeft}>
            <Ionicons name="people-outline" size={19} color={C.muted} />

            <Text style={styles.infoLabel}>Children</Text>
          </View>

          <Text style={styles.infoValue}>{trip.childIds?.length ?? 0}</Text>
        </View>

        {/* STOPS */}
        <View style={styles.tripInfoRow}>
          <View style={styles.infoLeft}>
            <Ionicons name="location-outline" size={19} color={C.muted} />

            <Text style={styles.infoLabel}>Total Stops</Text>
          </View>

          <Text style={styles.infoValue}>{trip.stopsCount ?? 0}</Text>
        </View>

        {/* DATE */}
        <View style={styles.tripInfoRow}>
          <View style={styles.infoLeft}>
            <Ionicons name="calendar-outline" size={19} color={C.muted} />

            <Text style={styles.infoLabel}>Trip Date</Text>
          </View>

          <Text style={styles.infoDate}>
            {formatDate(trip.startedAt || trip.assignedAt || trip.createdAt)}
          </Text>
        </View>

        <View style={styles.cardFooter}>
          <Text style={styles.tripId} numberOfLines={1}>
            ID: {trip.id}
          </Text>

          <View style={styles.detailsLink}>
            <Text style={styles.detailsText}>View Details</Text>

            <Ionicons name="chevron-forward" size={15} color={C.primary} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // LOADING SCREEN
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={C.primary} />

        <Text style={styles.loadingText}>Loading Trip Management...</Text>
      </View>
    );
  }

  if (!adminVerified) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={C.primary} />

        <Text style={styles.loadingText}>Verifying administrator...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={C.background} barStyle="dark-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.replace("/admin-dashboard")}
          >
            <Ionicons name="arrow-back" size={22} color={C.dark} />
          </TouchableOpacity>

          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>Trip Management</Text>

            <Text style={styles.headerSubtitle}>
              Manage and monitor all school trips
            </Text>
          </View>

          <View style={styles.headerIcon}>
            <Ionicons name="map" size={22} color={C.primary} />
          </View>
        </View>

        {/* SUMMARY CARD */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.summaryLabel}>TOTAL TRIPS</Text>

              <Text style={styles.summaryNumber}>{counts.all}</Text>

              <Text style={styles.summaryDescription}>
                Trips registered in the system
              </Text>
            </View>

            <View style={styles.summaryIcon}>
              <Ionicons name="bus" size={36} color="#FFFFFF" />
            </View>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryStats}>
            <View style={styles.summaryStatItem}>
              <Text style={styles.summaryStatValue}>{counts.started}</Text>

              <Text style={styles.summaryStatLabel}>Active</Text>
            </View>

            <View style={styles.summaryVerticalDivider} />

            <View style={styles.summaryStatItem}>
              <Text style={styles.summaryStatValue}>
                {counts.assigned + counts.scheduled}
              </Text>

              <Text style={styles.summaryStatLabel}>Assigned</Text>
            </View>

            <View style={styles.summaryVerticalDivider} />

            <View style={styles.summaryStatItem}>
              <Text style={styles.summaryStatValue}>{counts.completed}</Text>

              <Text style={styles.summaryStatLabel}>Completed</Text>
            </View>
          </View>
        </View>

        {/* ASSIGN NEW TRIP */}
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.assignButton}
          onPress={() => router.push("/admin-trip-assignment")}
        >
          <View style={styles.assignIcon}>
            <Ionicons name="add" size={23} color="#FFFFFF" />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.assignTitle}>Assign New Trip</Text>

            <Text style={styles.assignSubtitle}>
              Select driver, bus and children
            </Text>
          </View>

          <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
        </TouchableOpacity>

        {/* SEARCH */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>All Trips</Text>

            <Text style={styles.sectionSubtitle}>
              Search and filter your trips
            </Text>
          </View>

          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />

            <Text style={styles.liveText}>LIVE</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search" size={20} color={C.muted} />

          <TextInput
            style={styles.searchInput}
            placeholder="Search bus, driver or trip ID..."
            placeholderTextColor={C.muted}
            value={search}
            onChangeText={setSearch}
            autoCapitalize="none"
          />

          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Ionicons name="close-circle" size={20} color={C.muted} />
            </TouchableOpacity>
          )}
        </View>

        {/* FILTERS */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersContainer}
        >
          {FILTERS.map((filter) => (
            <FilterButton
              key={filter.value}
              label={filter.label}
              value={filter.value}
              count={counts[filter.value]}
            />
          ))}
        </ScrollView>

        {/* RESULTS COUNT */}
        <View style={styles.resultsHeader}>
          <Text style={styles.resultsTitle}>
            {selectedFilter === "all"
              ? "All Trips"
              : `${
                  FILTERS.find((f) => f.value === selectedFilter)?.label
                } Trips`}
          </Text>

          <Text style={styles.resultsCount}>
            {filteredTrips.length} results
          </Text>
        </View>

        {/* TRIP LIST */}
        {filteredTrips.length > 0 ? (
          <View style={styles.tripList}>
            {filteredTrips.map((trip) => (
              <TripCard key={trip.id} trip={trip} />
            ))}
          </View>
        ) : (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Ionicons name="bus-outline" size={39} color={C.muted} />
            </View>

            <Text style={styles.emptyTitle}>No Trips Found</Text>

            <Text style={styles.emptyDescription}>
              {search.trim()
                ? "Try another bus number, driver name or trip ID."
                : "There are no trips available in this category."}
            </Text>

            {search.length > 0 && (
              <TouchableOpacity
                style={styles.clearButton}
                onPress={() => setSearch("")}
              >
                <Text style={styles.clearButtonText}>Clear Search</Text>
              </TouchableOpacity>
            )}

            {trips.length === 0 && (
              <TouchableOpacity
                style={styles.createFirstButton}
                onPress={() => router.push("/admin-trip-assignment")}
              >
                <Ionicons name="add" size={19} color="#FFFFFF" />

                <Text style={styles.createFirstText}>Create First Trip</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* FOOTER */}
        <View style={styles.footer}>
          <Text style={styles.footerTitle}>SafeRide School Transport</Text>

          <Text style={styles.footerSubtitle}>
            Trip Management System © 2026
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },

  scrollContent: {
    paddingHorizontal: 17,
    paddingTop: 12,
    paddingBottom: 30,
  },

  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.background,
  },

  loadingText: {
    marginTop: 12,
    color: C.muted,
    fontSize: 13,
    fontWeight: "600",
  },

  // HEADER
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    gap: 12,
  },

  backButton: {
    width: 43,
    height: 43,
    backgroundColor: C.white,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border,
  },

  headerTitleContainer: {
    flex: 1,
  },

  headerTitle: {
    color: C.dark,
    fontSize: 19,
    fontWeight: "900",
  },

  headerSubtitle: {
    color: C.muted,
    fontSize: 10,
    marginTop: 4,
  },

  headerIcon: {
    width: 43,
    height: 43,
    borderRadius: 12,
    backgroundColor: "#E8F1FF",
    justifyContent: "center",
    alignItems: "center",
  },

  // SUMMARY
  summaryCard: {
    backgroundColor: "#1F5BCB",
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
  },

  summaryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  summaryLabel: {
    color: "#DCE9FF",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
  },

  summaryNumber: {
    color: "#FFFFFF",
    fontSize: 36,
    fontWeight: "900",
    marginTop: 5,
  },

  summaryDescription: {
    color: "#DCE9FF",
    fontSize: 11,
    marginTop: 3,
  },

  summaryIcon: {
    width: 65,
    height: 65,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.16)",
    justifyContent: "center",
    alignItems: "center",
  },

  summaryDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.22)",
    marginVertical: 17,
  },

  summaryStats: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
  },

  summaryStatItem: {
    flex: 1,
    alignItems: "center",
  },

  summaryStatValue: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
  },

  summaryStatLabel: {
    color: "#DCE9FF",
    fontSize: 10,
    marginTop: 4,
    fontWeight: "600",
  },

  summaryVerticalDivider: {
    width: 1,
    height: 30,
    backgroundColor: "rgba(255,255,255,0.25)",
  },

  // ASSIGN BUTTON
  assignButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.green,
    padding: 14,
    borderRadius: 13,
    gap: 12,
    marginBottom: 25,
  },

  assignIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.18)",
    justifyContent: "center",
    alignItems: "center",
  },

  assignTitle: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },

  assignSubtitle: {
    color: "#E1FFF0",
    fontSize: 10,
    marginTop: 4,
  },

  // SECTION
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 13,
  },

  sectionTitle: {
    color: C.dark,
    fontSize: 17,
    fontWeight: "900",
  },

  sectionSubtitle: {
    color: C.muted,
    fontSize: 11,
    marginTop: 4,
  },

  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E4F8EF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    gap: 5,
  },

  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: C.green,
  },

  liveText: {
    fontSize: 9,
    color: C.green,
    fontWeight: "900",
  },

  // SEARCH
  searchBox: {
    height: 49,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.white,
    borderRadius: 11,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: C.border,
    gap: 10,
    marginBottom: 15,
  },

  searchInput: {
    flex: 1,
    color: C.dark,
    fontSize: 12,
    paddingVertical: 0,
  },

  // FILTERS
  filtersContainer: {
    gap: 8,
    paddingBottom: 16,
  },

  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 7,
  },

  filterButtonActive: {
    backgroundColor: C.primary,
    borderColor: C.primary,
  },

  filterText: {
    color: C.text,
    fontSize: 11,
    fontWeight: "700",
  },

  filterTextActive: {
    color: "#FFFFFF",
  },

  filterCount: {
    minWidth: 19,
    height: 19,
    paddingHorizontal: 4,
    borderRadius: 6,
    backgroundColor: "#EEF2F7",
    justifyContent: "center",
    alignItems: "center",
  },

  filterCountActive: {
    backgroundColor: "rgba(255,255,255,0.2)",
  },

  filterCountText: {
    fontSize: 9,
    fontWeight: "900",
    color: C.text,
  },

  filterCountTextActive: {
    color: "#FFFFFF",
  },

  // RESULTS
  resultsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },

  resultsTitle: {
    fontSize: 14,
    color: C.dark,
    fontWeight: "900",
  },

  resultsCount: {
    fontSize: 10,
    color: C.muted,
    fontWeight: "700",
  },

  // TRIP CARD
  tripList: {
    gap: 13,
  },

  tripCard: {
    backgroundColor: C.white,
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: C.border,
    elevation: 1,
  },

  tripCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },

  busInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  busIcon: {
    width: 43,
    height: 43,
    borderRadius: 11,
    backgroundColor: "#E8F1FF",
    justifyContent: "center",
    alignItems: "center",
  },

  busNumber: {
    fontSize: 14,
    fontWeight: "900",
    color: C.dark,
  },

  busType: {
    color: C.muted,
    fontSize: 10,
    marginTop: 4,
  },

  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 7,
    gap: 5,
  },

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 4,
  },

  statusBadgeText: {
    fontSize: 8,
    fontWeight: "900",
  },

  cardDivider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 14,
  },

  tripInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 7,
    gap: 10,
  },

  infoLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  infoLabel: {
    color: C.muted,
    fontSize: 11,
    fontWeight: "600",
  },

  infoValue: {
    color: C.dark,
    fontSize: 11,
    fontWeight: "800",
    maxWidth: "55%",
    textAlign: "right",
  },

  infoDate: {
    color: C.dark,
    fontSize: 10,
    fontWeight: "700",
    textAlign: "right",
    flexShrink: 1,
  },

  cardFooter: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    marginTop: 9,
    paddingTop: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },

  tripId: {
    color: C.muted,
    fontSize: 9,
    flex: 1,
  },

  detailsLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },

  detailsText: {
    color: C.primary,
    fontSize: 10,
    fontWeight: "900",
  },

  // EMPTY STATE
  emptyContainer: {
    backgroundColor: C.white,
    borderRadius: 14,
    padding: 27,
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border,
    marginTop: 5,
  },

  emptyIcon: {
    width: 75,
    height: 75,
    borderRadius: 38,
    backgroundColor: "#EEF2F7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 15,
  },

  emptyTitle: {
    fontSize: 16,
    color: C.dark,
    fontWeight: "900",
  },

  emptyDescription: {
    color: C.muted,
    fontSize: 11,
    textAlign: "center",
    lineHeight: 18,
    marginTop: 7,
  },

  clearButton: {
    marginTop: 15,
    paddingHorizontal: 17,
    paddingVertical: 10,
    backgroundColor: "#E8F1FF",
    borderRadius: 8,
  },

  clearButtonText: {
    color: C.primary,
    fontSize: 11,
    fontWeight: "800",
  },

  createFirstButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: C.green,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 9,
    marginTop: 17,
  },

  createFirstText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },

  // FOOTER
  footer: {
    alignItems: "center",
    marginTop: 25,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },

  footerTitle: {
    color: C.dark,
    fontSize: 11,
    fontWeight: "900",
  },

  footerSubtitle: {
    color: C.muted,
    fontSize: 10,
    marginTop: 5,
  },
});
