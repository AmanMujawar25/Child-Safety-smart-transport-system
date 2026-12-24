import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    RefreshControl,
    SafeAreaView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { auth, db } from "../../firebase";

type Bus = {
  id: string;
  busNumber?: string;
  busType?: string;
  capacity?: number | string;
  registrationNumber?: string;
  driverId?: string;
  driverName?: string;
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
  lightBlue: "#EAF1FF",
  lightGreen: "#E8F8F0",
  lightOrange: "#FFF5E5",
};

export default function AdminBuses() {
  const [buses, setBuses] = useState<Bus[]>([]);
  const [drivers, setDrivers] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "assigned" | "unassigned">(
    "all",
  );
  const [selectedBus, setSelectedBus] = useState<Bus | null>(null);

  useEffect(() => {
    let unsubscribeBuses: (() => void) | undefined;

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

        unsubscribeBuses = onSnapshot(
          collection(db, "buses"),
          (snapshot) => {
            const list = snapshot.docs.map((item) => ({
              id: item.id,
              ...item.data(),
            })) as Bus[];

            list.sort((a, b) =>
              String(a.busNumber || "").localeCompare(
                String(b.busNumber || ""),
              ),
            );

            setBuses(list);
            setLoading(false);
            setRefreshing(false);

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
                console.log("Driver fetch error:", error);
              }
            });
          },
          (error) => {
            console.log("Bus listener error:", error);
            setLoading(false);
            setRefreshing(false);
            Alert.alert(
              "Error",
              "Unable to load buses. Please check Firestore permissions.",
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
      unsubscribeBuses?.();
    };
  }, []);

  const assignedCount = buses.filter((bus) => Boolean(bus.driverId)).length;
  const unassignedCount = buses.length - assignedCount;

  const filteredBuses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return buses.filter((bus) => {
      const isAssigned = Boolean(bus.driverId);

      if (filter === "assigned" && !isAssigned) return false;
      if (filter === "unassigned" && isAssigned) return false;

      if (!query) return true;

      const driver = bus.driverId ? drivers[bus.driverId] : {};

      const values = [
        bus.busNumber,
        bus.busType,
        bus.registrationNumber,
        bus.driverName,
        driver?.name,
        driver?.displayName,
      ];

      return values.some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      );
    });
  }, [buses, search, filter, drivers]);

  const getDriverName = (bus: Bus) => {
    if (!bus.driverId) return "Not assigned";

    const driver = drivers[bus.driverId];

    return (
      bus.driverName || driver?.name || driver?.displayName || "Driver assigned"
    );
  };

  const refresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 700);
  };

  const renderBus = ({ item }: { item: Bus }) => {
    const assigned = Boolean(item.driverId);

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.busCard}
        onPress={() => setSelectedBus(item)}
      >
        <View style={styles.busCardTop}>
          <View style={styles.busIcon}>
            <Ionicons name="bus" size={25} color={C.primary} />
          </View>

          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.busNumber}>
              {item.busNumber || "Bus number unavailable"}
            </Text>
            <Text style={styles.busType}>
              {item.busType || "Bus type not specified"}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              assigned ? styles.assignedBadge : styles.unassignedBadge,
            ]}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: assigned ? C.green : C.orange },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: assigned ? C.green : C.orange },
              ]}
            >
              {assigned ? "Assigned" : "Available"}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.busInfoRow}>
          <View style={styles.infoBlock}>
            <Ionicons name="people-outline" size={17} color={C.muted} />
            <Text style={styles.infoText}>
              Capacity: {item.capacity ?? "N/A"}
            </Text>
          </View>

          <View style={styles.infoBlock}>
            <Ionicons name="card-outline" size={17} color={C.muted} />
            <Text style={styles.infoText} numberOfLines={1}>
              {item.registrationNumber || "No registration"}
            </Text>
          </View>
        </View>

        <View style={styles.driverRow}>
          <View style={styles.driverIcon}>
            <Ionicons name="person-outline" size={16} color={C.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.driverLabel}>Assigned Driver</Text>
            <Text style={styles.driverName} numberOfLines={1}>
              {getDriverName(item)}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={19} color={C.primary} />
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={C.white} />
        <ActivityIndicator size="large" color={C.primary} />
        <Text style={styles.loadingText}>Loading buses...</Text>
      </SafeAreaView>
    );
  }

  const selectedDriver = selectedBus?.driverId
    ? drivers[selectedBus.driverId]
    : null;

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
          <Text style={styles.headerTitle}>Bus Management</Text>
          <Text style={styles.headerSubtitle}>SafeRide School Transport</Text>
        </View>

        <View style={styles.headerIcon}>
          <Ionicons name="bus" size={22} color={C.primary} />
        </View>
      </View>

      <FlatList
        data={filteredBuses}
        keyExtractor={(item) => item.id}
        renderItem={renderBus}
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
              <Text style={styles.welcomeTitle}>Fleet Overview</Text>
              <Text style={styles.welcomeSubtitle}>
                Monitor your school transport fleet.
              </Text>
            </View>

            {/* Total buses */}
            <View style={styles.totalCard}>
              <View style={styles.totalIcon}>
                <Ionicons name="bus" size={27} color={C.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.totalLabel}>Total Registered Buses</Text>
                <Text style={styles.totalNumber}>{buses.length}</Text>
              </View>
              <View style={styles.liveTag}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>Live</Text>
              </View>
            </View>

            {/* Assigned / Unassigned */}
            <View style={styles.statsRow}>
              <View style={styles.smallStatCard}>
                <View style={styles.smallStatTop}>
                  <Ionicons name="checkmark-circle" size={19} color={C.green} />
                  <Text style={styles.smallStatLabel}>Assigned</Text>
                </View>
                <Text style={styles.smallStatNumber}>{assignedCount}</Text>
              </View>

              <View style={styles.smallStatCard}>
                <View style={styles.smallStatTop}>
                  <Ionicons name="time" size={19} color={C.orange} />
                  <Text style={styles.smallStatLabel}>Available</Text>
                </View>
                <Text style={styles.smallStatNumber}>{unassignedCount}</Text>
              </View>
            </View>

            {/* Search */}
            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={20} color={C.muted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search bus number, type, driver..."
                placeholderTextColor={C.muted}
              />
              {search.length > 0 && (
                <TouchableOpacity onPress={() => setSearch("")}>
                  <Ionicons name="close-circle" size={19} color={C.muted} />
                </TouchableOpacity>
              )}
            </View>

            {/* Filters */}
            <View style={styles.filterRow}>
              {(
                [
                  ["all", "All Buses"],
                  ["assigned", "Assigned"],
                  ["unassigned", "Available"],
                ] as const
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

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Registered Fleet</Text>
              <Text style={styles.resultCount}>
                {filteredBuses.length} buses
              </Text>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Ionicons name="bus-outline" size={39} color={C.primary} />
            </View>
            <Text style={styles.emptyTitle}>
              {search || filter !== "all"
                ? "No matching buses"
                : "No buses registered"}
            </Text>
            <Text style={styles.emptySubtitle}>
              {search || filter !== "all"
                ? "Try changing your search or filter."
                : "Registered buses will appear here."}
            </Text>
          </View>
        }
      />

      {/* Bus details modal */}
      <Modal
        visible={!!selectedBus}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedBus(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Bus Details</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setSelectedBus(null)}
              >
                <Ionicons name="close" size={22} color={C.dark} />
              </TouchableOpacity>
            </View>

            {selectedBus && (
              <>
                <View style={styles.modalBusProfile}>
                  <View style={styles.modalBusIcon}>
                    <Ionicons name="bus" size={32} color={C.primary} />
                  </View>
                  <Text style={styles.modalBusNumber}>
                    {selectedBus.busNumber || "Bus"}
                  </Text>
                  <Text style={styles.modalBusType}>
                    {selectedBus.busType || "Type not specified"}
                  </Text>

                  <View
                    style={[
                      styles.modalStatus,
                      selectedBus.driverId
                        ? styles.assignedBadge
                        : styles.unassignedBadge,
                    ]}
                  >
                    <Text
                      style={{
                        color: selectedBus.driverId ? C.green : C.orange,
                        fontSize: 12,
                        fontWeight: "800",
                      }}
                    >
                      {selectedBus.driverId
                        ? "Driver Assigned"
                        : "Driver Not Assigned"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons name="card-outline" size={19} color={C.primary} />
                  <View style={styles.detailText}>
                    <Text style={styles.detailLabel}>Registration Number</Text>
                    <Text style={styles.detailValue}>
                      {selectedBus.registrationNumber || "Not available"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons name="people-outline" size={19} color={C.primary} />
                  <View style={styles.detailText}>
                    <Text style={styles.detailLabel}>Bus Capacity</Text>
                    <Text style={styles.detailValue}>
                      {selectedBus.capacity ?? "Not specified"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons name="person-outline" size={19} color={C.primary} />
                  <View style={styles.detailText}>
                    <Text style={styles.detailLabel}>Driver Name</Text>
                    <Text style={styles.detailValue}>
                      {getDriverName(selectedBus)}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons name="mail-outline" size={19} color={C.primary} />
                  <View style={styles.detailText}>
                    <Text style={styles.detailLabel}>Driver Email</Text>
                    <Text style={styles.detailValue}>
                      {selectedDriver?.email || "Not available"}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.doneButton}
                  onPress={() => setSelectedBus(null)}
                >
                  <Text style={styles.doneButtonText}>Close Details</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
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
    marginBottom: 13,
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
    paddingHorizontal: 10,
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
    fontSize: 11,
    fontWeight: "800",
    color: C.green,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 19,
  },
  smallStatCard: {
    flex: 1,
    backgroundColor: C.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 15,
  },
  smallStatTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  smallStatLabel: {
    fontSize: 12,
    color: C.muted,
    marginLeft: 7,
    fontWeight: "600",
  },
  smallStatNumber: {
    fontSize: 23,
    color: C.dark,
    fontWeight: "800",
    marginTop: 9,
  },
  searchBox: {
    height: 51,
    backgroundColor: C.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    color: C.text,
    fontSize: 13,
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 13,
  },
  filterButton: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: C.white,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.border,
  },
  activeFilter: {
    backgroundColor: C.primary,
    borderColor: C.primary,
  },
  filterText: {
    fontSize: 11,
    fontWeight: "700",
    color: C.muted,
  },
  activeFilterText: {
    color: C.white,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 23,
    marginBottom: 13,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: C.dark,
  },
  resultCount: {
    fontSize: 12,
    color: C.muted,
  },
  busCard: {
    backgroundColor: C.white,
    borderRadius: 15,
    padding: 15,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: C.border,
  },
  busCardTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  busIcon: {
    width: 47,
    height: 47,
    borderRadius: 13,
    backgroundColor: C.lightBlue,
    alignItems: "center",
    justifyContent: "center",
  },
  busNumber: {
    fontSize: 16,
    fontWeight: "800",
    color: C.dark,
  },
  busType: {
    fontSize: 12,
    color: C.muted,
    marginTop: 4,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
  },
  assignedBadge: {
    backgroundColor: C.lightGreen,
  },
  unassignedBadge: {
    backgroundColor: C.lightOrange,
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
  divider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 14,
  },
  busInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  infoBlock: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  infoText: {
    fontSize: 11,
    color: C.text,
    marginLeft: 6,
    flexShrink: 1,
  },
  driverRow: {
    marginTop: 15,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.border,
    flexDirection: "row",
    alignItems: "center",
  },
  driverIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: C.lightBlue,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  driverLabel: {
    fontSize: 10,
    color: C.muted,
  },
  driverName: {
    fontSize: 12,
    fontWeight: "700",
    color: C.dark,
    marginTop: 3,
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 45,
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
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(12, 25, 48, 0.55)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: C.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 21,
    paddingTop: 20,
    paddingBottom: 30,
    maxHeight: "90%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 17,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: C.dark,
  },
  closeButton: {
    width: 35,
    height: 35,
    borderRadius: 10,
    backgroundColor: C.background,
    justifyContent: "center",
    alignItems: "center",
  },
  modalBusProfile: {
    alignItems: "center",
    marginBottom: 20,
  },
  modalBusIcon: {
    width: 70,
    height: 70,
    borderRadius: 19,
    backgroundColor: C.lightBlue,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  modalBusNumber: {
    fontSize: 20,
    fontWeight: "800",
    color: C.dark,
  },
  modalBusType: {
    fontSize: 12,
    color: C.muted,
    marginTop: 5,
  },
  modalStatus: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 12,
  },
  detailItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  detailText: {
    flex: 1,
    marginLeft: 12,
  },
  detailLabel: {
    fontSize: 11,
    color: C.muted,
    marginBottom: 5,
  },
  detailValue: {
    fontSize: 13,
    color: C.dark,
    fontWeight: "600",
  },
  doneButton: {
    height: 49,
    backgroundColor: C.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  doneButtonText: {
    color: C.white,
    fontSize: 14,
    fontWeight: "800",
  },
});
