import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { auth, db } from "../../firebase";

type Driver = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
};

type Bus = {
  id: string;
  busNumber: string;
  busType?: string;
  registrationNumber?: string;
  driverId?: string;
  capacity?: number;
};

type Child = {
  id: string;
  childName: string;
  parentId: string;
  schoolName?: string;
  pickupAddress?: string;
  pickupLatitude?: number;
  pickupLongitude?: number;
  latitude?: number;
  longitude?: number;
  pickupLocation?: {
    latitude?: number;
    longitude?: number;
  };
};

type Picker = "driver" | "bus" | "children" | null;

const BLUE = "#2563EB";
const DARK = "#142D4E";
const MUTED = "#718198";
const BG = "#F3F6FC";
const GREEN = "#059669";

function coords(c: Child) {
  const rawLat = c.pickupLatitude ?? c.latitude ?? c.pickupLocation?.latitude;
  const rawLng =
    c.pickupLongitude ?? c.longitude ?? c.pickupLocation?.longitude;

  // Avoid treating null, empty strings, or missing coordinates as 0,0.
  if (
    rawLat === null ||
    rawLat === undefined ||
    rawLng === null ||
    rawLng === undefined ||
    rawLat === "" ||
    rawLng === ""
  ) {
    return null;
  }

  const lat = Number(rawLat);
  const lng = Number(rawLng);

  return Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
    ? { latitude: lat, longitude: lng }
    : null;
}

export default function AdminTripAssignment() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [children, setChildren] = useState<Child[]>([]);

  const [driver, setDriver] = useState<Driver | null>(null);
  const [bus, setBus] = useState<Bus | null>(null);
  const [chosen, setChosen] = useState<Child[]>([]);
  const [picker, setPicker] = useState<Picker>(null);

  useEffect(() => {
    let alive = true;

    async function loadRecords() {
      try {
        const user = auth.currentUser;

        if (!user) {
          router.replace("/login");
          return;
        }

        const adminSnap = await getDoc(doc(db, "users", user.uid));

        if (!adminSnap.exists() || adminSnap.data().role !== "admin") {
          Alert.alert("Access denied", "Only administrators can assign trips.");
          router.replace("/login");
          return;
        }

        const [ds, bs, cs] = await Promise.all([
          getDocs(
            query(collection(db, "users"), where("role", "==", "driver")),
          ),
          getDocs(collection(db, "buses")),
          getDocs(collection(db, "children")),
        ]);

        if (!alive) return;

        setDrivers(
          ds.docs.map((x) => ({
            id: x.id,
            name: x.data().name || x.data().displayName || "Driver",
            email: x.data().email || "",
            phone: x.data().mobileNumber || x.data().phone || "",
          })),
        );

        setBuses(
          bs.docs.map((x) => ({
            id: x.id,
            busNumber:
              x.data().busNumber || x.data().registrationNumber || "Bus",
            busType: x.data().busType || "",
            registrationNumber: x.data().registrationNumber || "",
            driverId: x.data().driverId || "",
            capacity: Number(x.data().capacity || 0),
          })),
        );

        setChildren(
          cs.docs
            .map((x) => ({
              id: x.id,
              childName: x.data().childName || x.data().name || "Student",
              parentId: x.data().parentId || "",
              schoolName: x.data().schoolName || "",
              pickupAddress: x.data().pickupAddress || "",
              pickupLatitude: x.data().pickupLatitude,
              pickupLongitude: x.data().pickupLongitude,
              latitude: x.data().latitude,
              longitude: x.data().longitude,
              pickupLocation: x.data().pickupLocation,
            }))
            .filter((c) => !!c.parentId),
        );
      } catch (e: any) {
        console.error("Admin assignment loading error:", e);

        Alert.alert(
          "Unable to load",
          e?.code === "permission-denied"
            ? "Firestore permission denied. Please check your Firestore Rules."
            : e?.message || "Check your internet connection.",
        );
      } finally {
        if (alive) setLoading(false);
      }
    }

    loadRecords();

    return () => {
      alive = false;
    };
  }, []);

  const availableBuses = useMemo(() => {
    if (!driver) return [];
    return buses.filter((b) => !b.driverId || b.driverId === driver.id);
  }, [buses, driver]);

  const missingCoordinates = chosen.filter((c) => !coords(c)).length;

  function toggleChild(c: Child) {
    setChosen((old) =>
      old.some((x) => x.id === c.id)
        ? old.filter((x) => x.id !== c.id)
        : [...old, c],
    );
  }

  function move(i: number, direction: -1 | 1) {
    setChosen((old) => {
      const newIndex = i + direction;
      if (newIndex < 0 || newIndex >= old.length) return old;

      const updated = [...old];
      [updated[i], updated[newIndex]] = [updated[newIndex], updated[i]];
      return updated;
    });
  }

  async function assign() {
    const user = auth.currentUser;

    if (!user) {
      Alert.alert("Login required", "Please login again.");
      router.replace("/login");
      return;
    }

    if (!driver || !bus || chosen.length === 0) {
      Alert.alert(
        "Missing details",
        "Select driver, bus and at least one child.",
      );
      return;
    }

    if (bus.driverId && bus.driverId !== driver.id) {
      Alert.alert("Bus mismatch", "This bus belongs to another driver.");
      return;
    }

    if (bus.capacity && chosen.length > bus.capacity) {
      Alert.alert(
        "Capacity exceeded",
        `Selected children: ${chosen.length}\nBus capacity: ${bus.capacity}`,
      );
      return;
    }

    if (chosen.some((c) => !c.parentId)) {
      Alert.alert(
        "Invalid child",
        "A selected child does not have a linked parent.",
      );
      return;
    }

    // Firestore batch limit is 500 writes: trip + bus + individual stops.
    if (chosen.length > 498) {
      Alert.alert(
        "Too many students",
        "A single assignment can contain at most 498 pickup stops. Please split the students into multiple trips.",
      );
      return;
    }

    setSaving(true);

    try {
      const adminSnap = await getDoc(doc(db, "users", user.uid));

      if (!adminSnap.exists() || adminSnap.data().role !== "admin") {
        throw new Error("Administrator permission is required.");
      }

      const batch = writeBatch(db);
      const tripRef = doc(collection(db, "trips"));
      const busRef = doc(db, "buses", bus.id);

      const parentIds = [...new Set(chosen.map((c) => c.parentId))];

      batch.set(tripRef, {
        driverId: driver.id,
        driverName: driver.name,
        busId: bus.id,
        busNumber: bus.busNumber,
        busType: bus.busType || "",
        childIds: chosen.map((c) => c.id),
        parentIds,
        parentId: parentIds.length === 1 ? parentIds[0] : null,
        stopsCount: chosen.length,
        currentStopIndex: 0,
        status: "assigned",
        assignedBy: user.uid,
        assignedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });

      batch.update(busRef, {
        driverId: driver.id,
        driverName: driver.name,
        assignedAt: serverTimestamp(),
      });

      chosen.forEach((c, i) => {
        const stopRef = doc(collection(db, "trip_stops"));
        const point = coords(c);

        batch.set(stopRef, {
          tripId: tripRef.id,
          driverId: driver.id,
          parentId: c.parentId,
          childId: c.id,
          childName: c.childName,
          stopName: c.pickupAddress || c.childName,
          pickupAddress: c.pickupAddress || "",
          schoolName: c.schoolName || "",
          latitude: point?.latitude ?? null,
          longitude: point?.longitude ?? null,
          hasCoordinates: !!point,
          order: i + 1,
          status: "pending",
          attendanceStatus: "pending",
          attendanceAt: null,
          createdAt: serverTimestamp(),
        });
      });

      await batch.commit();

      Alert.alert(
        "Trip assigned successfully!",
        `${driver.name} • ${bus.busNumber} • ${chosen.length} pickup stop(s)`,
        [
          {
            text: "Go to Dashboard",
            onPress: () => {
              setDriver(null);
              setBus(null);
              setChosen([]);
              router.replace("/admin-dashboard");
            },
          },
        ],
      );
    } catch (e: any) {
      console.error("Trip assignment error:", e);

      Alert.alert(
        "Assignment failed",
        e?.code === "permission-denied"
          ? "Firestore permission denied. Check your Firestore Rules."
          : e?.message || "Could not assign trip.",
      );
    } finally {
      setSaving(false);
    }
  }

  const list =
    picker === "driver"
      ? drivers
      : picker === "bus"
        ? availableBuses
        : children;

  function renderItem({ item }: { item: any }) {
    const isSelected =
      picker === "children" && chosen.some((c) => c.id === item.id);

    return (
      <TouchableOpacity
        activeOpacity={0.75}
        style={[s.option, isSelected && s.optionSelected]}
        onPress={() => {
          if (picker === "driver") {
            setDriver(item);
            setBus(null);
            setPicker(null);
          } else if (picker === "bus") {
            setBus(item);
            setPicker(null);
          } else if (picker === "children") {
            toggleChild(item);
          }
        }}
      >
        <View
          style={[
            s.optionIcon,
            picker === "bus" && { backgroundColor: "#D1FAE5" },
            picker === "children" && { backgroundColor: "#EDE9FE" },
          ]}
        >
          <Ionicons
            name={
              picker === "driver"
                ? "person"
                : picker === "bus"
                  ? "bus"
                  : "school"
            }
            size={20}
            color={
              picker === "bus"
                ? GREEN
                : picker === "children"
                  ? "#7C3AED"
                  : BLUE
            }
          />
        </View>

        <View style={{ flex: 1 }}>
          <Text style={s.optionTitle}>
            {picker === "driver"
              ? item.name
              : picker === "bus"
                ? item.busNumber
                : item.childName}
          </Text>

          <Text style={s.optionSub} numberOfLines={2}>
            {picker === "driver"
              ? item.email || item.phone || "Driver"
              : picker === "bus"
                ? [
                    item.busType,
                    item.registrationNumber,
                    item.capacity ? `Capacity ${item.capacity}` : "",
                  ]
                    .filter(Boolean)
                    .join(" • ")
                : [item.schoolName, item.pickupAddress]
                    .filter(Boolean)
                    .join(" • ") || "Pickup address missing"}
          </Text>
        </View>

        {picker === "children" ? (
          <Ionicons
            name={isSelected ? "checkbox" : "square-outline"}
            size={23}
            color={isSelected ? GREEN : "#94A3B8"}
          />
        ) : (
          <Ionicons name="chevron-forward" size={19} color="#94A3B8" />
        )}
      </TouchableOpacity>
    );
  }

  if (loading) {
    return (
      <View style={s.loadingScreen}>
        <StatusBar barStyle="dark-content" backgroundColor={BG} />
        <View style={s.loadingIcon}>
          <Ionicons name="bus" size={34} color={BLUE} />
        </View>
        <ActivityIndicator size="large" color={BLUE} />
        <Text style={s.loadingTitle}>Preparing Trip Assignment</Text>
        <Text style={s.loadingSub}>Loading drivers, buses and students...</Text>
      </View>
    );
  }

  return (
    <View style={s.screen}>
      <StatusBar barStyle="light-content" backgroundColor={BLUE} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scrollContent}
      >
        {/* Header */}
        <View style={s.hero}>
          <View style={s.topBar}>
            <TouchableOpacity
              style={s.backButton}
              onPress={() => router.back()}
            >
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </TouchableOpacity>

            <View style={s.adminTag}>
              <Ionicons name="shield-checkmark" size={13} color="#DBEAFE" />
              <Text style={s.adminTagText}>ADMIN PANEL</Text>
            </View>
          </View>

          <View style={s.heroContent}>
            <View style={{ flex: 1 }}>
              <Text style={s.heroEyebrow}>TRANSPORT MANAGEMENT</Text>
              <Text style={s.heroTitle}>Assign New Trip</Text>
              <Text style={s.heroSubtitle}>
                Plan a safe journey for students by assigning a driver and bus.
              </Text>
            </View>

            <View style={s.heroIcon}>
              <Ionicons name="navigate" size={35} color="#fff" />
            </View>
          </View>

          <View style={s.heroStats}>
            <View style={s.heroStat}>
              <Text style={s.heroStatNumber}>{drivers.length}</Text>
              <Text style={s.heroStatLabel}>Drivers</Text>
            </View>
            <View style={s.heroStatDivider} />
            <View style={s.heroStat}>
              <Text style={s.heroStatNumber}>{buses.length}</Text>
              <Text style={s.heroStatLabel}>Total buses</Text>
            </View>
            <View style={s.heroStatDivider} />
            <View style={s.heroStat}>
              <Text style={s.heroStatNumber}>{children.length}</Text>
              <Text style={s.heroStatLabel}>Students</Text>
            </View>
          </View>
        </View>

        <View style={s.content}>
          {/* Step 1 */}
          <View style={s.sectionHeading}>
            <View style={s.stepCircle}>
              <Text style={s.stepCircleText}>01</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.sectionTitle}>Select Driver</Text>
              <Text style={s.sectionSubtitle}>Who will drive this trip?</Text>
            </View>
            <Ionicons name="person-outline" size={23} color={BLUE} />
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            style={[s.selectCard, driver && s.selectedCard]}
            onPress={() => setPicker("driver")}
          >
            <View style={[s.selectIcon, { backgroundColor: "#DBEAFE" }]}>
              <Ionicons name="person" size={24} color={BLUE} />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={s.cardLabel}>ASSIGNED DRIVER</Text>
              <Text style={s.cardValue}>
                {driver?.name || "Choose a driver"}
              </Text>
              <Text style={s.cardDescription}>
                {driver
                  ? driver.email || driver.phone || "Driver selected"
                  : `${drivers.length} registered drivers available`}
              </Text>
            </View>

            <View style={s.changeButton}>
              <Ionicons
                name={driver ? "create-outline" : "chevron-forward"}
                size={19}
                color={BLUE}
              />
            </View>
          </TouchableOpacity>

          {/* Step 2 */}
          <View style={s.sectionHeading}>
            <View style={s.stepCircle}>
              <Text style={s.stepCircleText}>02</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.sectionTitle}>Select Bus</Text>
              <Text style={s.sectionSubtitle}>Choose the assigned vehicle</Text>
            </View>
            <Ionicons name="bus-outline" size={25} color={GREEN} />
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            disabled={!driver}
            style={[
              s.selectCard,
              bus && s.selectedCard,
              !driver && s.disabledCard,
            ]}
            onPress={() => setPicker("bus")}
          >
            <View style={[s.selectIcon, { backgroundColor: "#D1FAE5" }]}>
              <Ionicons name="bus" size={25} color={GREEN} />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={s.cardLabel}>ASSIGNED VEHICLE</Text>
              <Text style={s.cardValue}>
                {bus?.busNumber ||
                  (driver ? "Choose a bus" : "Select driver first")}
              </Text>
              <Text style={s.cardDescription}>
                {bus
                  ? [
                      bus.busType,
                      bus.capacity ? `Capacity: ${bus.capacity}` : "",
                    ]
                      .filter(Boolean)
                      .join(" • ") || "Vehicle selected"
                  : driver
                    ? `${availableBuses.length} available buses`
                    : "A driver is required before selecting a bus"}
              </Text>
            </View>

            <View style={s.changeButton}>
              <Ionicons
                name={bus ? "create-outline" : "chevron-forward"}
                size={19}
                color={GREEN}
              />
            </View>
          </TouchableOpacity>

          {/* Step 3 */}
          <View style={s.sectionHeading}>
            <View style={s.stepCircle}>
              <Text style={s.stepCircleText}>03</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.sectionTitle}>Select Students</Text>
              <Text style={s.sectionSubtitle}>Add children to this trip</Text>
            </View>
            <View style={s.selectedBadge}>
              <Text style={s.selectedBadgeText}>{chosen.length} selected</Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            style={s.studentSelectCard}
            onPress={() => setPicker("children")}
          >
            <View style={s.studentIcon}>
              <Ionicons name="people" size={25} color="#7C3AED" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.cardValue}>Choose Children</Text>
              <Text style={s.cardDescription}>
                {children.length} child profiles available
              </Text>
            </View>
            <View style={s.addButton}>
              <Ionicons name="add" size={23} color="#fff" />
            </View>
          </TouchableOpacity>

          {/* Pickup sequence */}
          {chosen.length > 0 && (
            <View style={s.sequenceCard}>
              <View style={s.sequenceHeader}>
                <View>
                  <Text style={s.sequenceTitle}>Pickup Sequence</Text>
                  <Text style={s.sequenceSubtitle}>
                    Arrange the order of student pickups.
                  </Text>
                </View>
                <View style={s.routeIcon}>
                  <Ionicons name="git-branch-outline" size={21} color={BLUE} />
                </View>
              </View>

              <View style={s.routeLine}>
                {chosen.map((c, i) => (
                  <View key={c.id} style={s.sequenceRow}>
                    <View style={s.sequenceMarker}>
                      <View style={s.sequenceNumber}>
                        <Text style={s.sequenceNumberText}>{i + 1}</Text>
                      </View>
                      {i !== chosen.length - 1 && <View style={s.connector} />}
                    </View>

                    <View style={s.studentInfo}>
                      <Text style={s.studentName}>{c.childName}</Text>
                      <Text style={s.studentAddress} numberOfLines={2}>
                        {c.pickupAddress || "Pickup address not available"}
                      </Text>
                      {!!c.schoolName && (
                        <View style={s.schoolLine}>
                          <Ionicons
                            name="school-outline"
                            size={12}
                            color={MUTED}
                          />
                          <Text style={s.schoolText}>{c.schoolName}</Text>
                        </View>
                      )}
                    </View>

                    <View style={s.sequenceActions}>
                      <TouchableOpacity
                        style={s.actionButton}
                        disabled={i === 0}
                        onPress={() => move(i, -1)}
                      >
                        <Ionicons
                          name="chevron-up"
                          size={17}
                          color={i === 0 ? "#CBD5E1" : BLUE}
                        />
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={s.actionButton}
                        disabled={i === chosen.length - 1}
                        onPress={() => move(i, 1)}
                      >
                        <Ionicons
                          name="chevron-down"
                          size={17}
                          color={i === chosen.length - 1 ? "#CBD5E1" : BLUE}
                        />
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={s.deleteButton}
                        onPress={() => toggleChild(c)}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={16}
                          color="#DC2626"
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>

              <View style={s.sequenceFooter}>
                <Ionicons name="checkmark-circle" size={16} color={GREEN} />
                <Text style={s.sequenceFooterText}>
                  {chosen.length} pickup stop(s) added
                </Text>
              </View>
            </View>
          )}

          {/* Capacity */}
          {bus?.capacity ? (
            <View style={s.capacityCard}>
              <View style={s.capacityTop}>
                <Text style={s.capacityTitle}>Bus Capacity</Text>
                <Text style={s.capacityCount}>
                  {chosen.length}/{bus.capacity}
                </Text>
              </View>
              <View style={s.capacityTrack}>
                <View
                  style={[
                    s.capacityFill,
                    {
                      width: `${Math.min(
                        100,
                        (chosen.length / bus.capacity) * 100,
                      )}%`,
                      backgroundColor:
                        chosen.length > bus.capacity ? "#DC2626" : GREEN,
                    },
                  ]}
                />
              </View>
              <Text style={s.capacityHint}>
                {chosen.length > bus.capacity
                  ? "Capacity exceeded. Remove some students."
                  : `${Math.max(0, bus.capacity - chosen.length)} seats remaining`}
              </Text>
            </View>
          ) : null}

          {/* Location warning */}
          {missingCoordinates > 0 && (
            <View style={s.warningCard}>
              <Ionicons name="location-outline" size={21} color="#B45309" />
              <View style={{ flex: 1 }}>
                <Text style={s.warningTitle}>Pickup location missing</Text>
                <Text style={s.warningText}>
                  {missingCoordinates} selected student(s) do not have pickup
                  coordinates. Their stops will be assigned but will not appear
                  as map markers until coordinates are added.
                </Text>
              </View>
            </View>
          )}

          {/* Summary */}
          <View style={s.summaryCard}>
            <Text style={s.summaryTitle}>Trip Summary</Text>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Driver</Text>
              <Text style={s.summaryValue}>
                {driver?.name || "Not selected"}
              </Text>
            </View>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Bus</Text>
              <Text style={s.summaryValue}>
                {bus?.busNumber || "Not selected"}
              </Text>
            </View>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Students / Stops</Text>
              <Text style={s.summaryValue}>{chosen.length}</Text>
            </View>
          </View>

          {/* Assign */}
          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              s.assignButton,
              (saving || !driver || !bus || chosen.length === 0) &&
                s.assignDisabled,
            ]}
            onPress={assign}
            disabled={saving || !driver || !bus || chosen.length === 0}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={23}
                  color="#fff"
                />
                <Text style={s.assignButtonText}>Confirm & Assign Trip</Text>
                <Ionicons name="arrow-forward" size={19} color="#fff" />
              </>
            )}
          </TouchableOpacity>

          <View style={s.secureNote}>
            <Ionicons name="shield-checkmark-outline" size={15} color={GREEN} />
            <Text style={s.secureText}>
              Trip details will be securely saved to Firestore.
            </Text>
          </View>

          <TouchableOpacity
            style={s.cancelButton}
            onPress={() => router.back()}
          >
            <Text style={s.cancelText}>Cancel Assignment</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Selection modal */}
      <Modal
        visible={!!picker}
        transparent
        animationType="slide"
        onRequestClose={() => setPicker(null)}
      >
        <View style={s.backdrop}>
          <TouchableOpacity
            style={s.backdropDismiss}
            activeOpacity={1}
            onPress={() => setPicker(null)}
          />

          <View style={s.sheet}>
            <View style={s.sheetHandle} />

            <View style={s.modalHead}>
              <View style={{ flex: 1 }}>
                <Text style={s.modalEyebrow}>TRIP ASSIGNMENT</Text>
                <Text style={s.modalTitle}>
                  {picker === "driver"
                    ? "Choose Driver"
                    : picker === "bus"
                      ? "Choose Bus"
                      : "Choose Students"}
                </Text>
                <Text style={s.modalSubtitle}>
                  {picker === "driver"
                    ? "Select a driver for this trip."
                    : picker === "bus"
                      ? "Choose a bus assigned to this driver."
                      : `${chosen.length} student(s) selected`}
                </Text>
              </View>

              <TouchableOpacity
                style={s.modalClose}
                onPress={() => setPicker(null)}
              >
                <Ionicons name="close" size={22} color={DARK} />
              </TouchableOpacity>
            </View>

            {picker === "children" && (
              <View style={s.modalInfo}>
                <Ionicons
                  name="information-circle-outline"
                  size={17}
                  color={BLUE}
                />
                <Text style={s.modalInfoText}>
                  Tap students to select or deselect them.
                </Text>
              </View>
            )}

            <FlatList
              data={list as any[]}
              keyExtractor={(x: any) => x.id}
              renderItem={renderItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 15 }}
              ListEmptyComponent={
                <View style={s.emptyContainer}>
                  <Ionicons
                    name="file-tray-outline"
                    size={38}
                    color="#94A3B8"
                  />
                  <Text style={s.emptyTitle}>No records found</Text>
                  <Text style={s.emptyText}>
                    There are no available records to display.
                  </Text>
                </View>
              }
            />

            {picker === "children" && (
              <TouchableOpacity
                style={s.doneButton}
                onPress={() => setPicker(null)}
              >
                <Text style={s.doneText}>Done ({chosen.length} selected)</Text>
                <Ionicons name="checkmark" size={19} color="#fff" />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  scrollContent: { paddingBottom: 25 },

  loadingScreen: {
    flex: 1,
    backgroundColor: BG,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingIcon: {
    width: 75,
    height: 75,
    borderRadius: 22,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 22,
  },
  loadingTitle: {
    color: DARK,
    fontSize: 17,
    fontWeight: "900",
    marginTop: 18,
  },
  loadingSub: { color: MUTED, fontSize: 12, marginTop: 6 },

  hero: {
    backgroundColor: BLUE,
    paddingTop: 52,
    paddingHorizontal: 20,
    paddingBottom: 23,
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#FFFFFF22",
    borderWidth: 1,
    borderColor: "#FFFFFF30",
    alignItems: "center",
    justifyContent: "center",
  },
  adminTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF20",
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  adminTagText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  heroContent: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 25,
    gap: 12,
  },
  heroEyebrow: {
    fontSize: 9,
    fontWeight: "900",
    color: "#BFDBFE",
    letterSpacing: 1.5,
  },
  heroTitle: {
    color: "#fff",
    fontSize: 27,
    fontWeight: "900",
    marginTop: 7,
  },
  heroSubtitle: {
    color: "#DBEAFE",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 7,
    maxWidth: 245,
  },
  heroIcon: {
    width: 66,
    height: 66,
    borderRadius: 19,
    backgroundColor: "#FFFFFF20",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#FFFFFF35",
  },
  heroStats: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF18",
    borderWidth: 1,
    borderColor: "#FFFFFF25",
    borderRadius: 15,
    paddingVertical: 13,
    marginTop: 22,
  },
  heroStat: { flex: 1, alignItems: "center" },
  heroStatNumber: { fontSize: 20, color: "#fff", fontWeight: "900" },
  heroStatLabel: { color: "#DBEAFE", fontSize: 10, marginTop: 3 },
  heroStatDivider: {
    width: 1,
    height: 30,
    backgroundColor: "#FFFFFF40",
  },

  content: { paddingHorizontal: 17, paddingTop: 12 },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginTop: 19,
    marginBottom: 11,
  },
  stepCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  stepCircleText: { color: BLUE, fontSize: 12, fontWeight: "900" },
  sectionTitle: { fontSize: 15, color: DARK, fontWeight: "900" },
  sectionSubtitle: { color: MUTED, fontSize: 10, marginTop: 3 },

  selectCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: "#E3EAF4",
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  selectedCard: { borderColor: "#93C5FD", backgroundColor: "#F8FBFF" },
  disabledCard: { opacity: 0.55 },
  selectIcon: {
    width: 49,
    height: 49,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  cardLabel: {
    fontSize: 9,
    color: "#94A3B8",
    fontWeight: "900",
    letterSpacing: 1,
  },
  cardValue: {
    color: DARK,
    fontSize: 14,
    fontWeight: "900",
    marginTop: 4,
  },
  cardDescription: { color: MUTED, fontSize: 10, marginTop: 4 },
  changeButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },

  selectedBadge: {
    backgroundColor: "#EDE9FE",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  selectedBadgeText: { color: "#6D28D9", fontSize: 10, fontWeight: "900" },
  studentSelectCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E3EAF4",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  studentIcon: {
    width: 49,
    height: 49,
    borderRadius: 14,
    backgroundColor: "#EDE9FE",
    alignItems: "center",
    justifyContent: "center",
  },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: BLUE,
    alignItems: "center",
    justifyContent: "center",
  },

  sequenceCard: {
    backgroundColor: "#fff",
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#E3EAF4",
    padding: 15,
    marginTop: 15,
  },
  sequenceHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 15,
  },
  sequenceTitle: { color: DARK, fontSize: 15, fontWeight: "900" },
  sequenceSubtitle: { color: MUTED, fontSize: 10, marginTop: 4 },
  routeIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  routeLine: { paddingTop: 2 },
  sequenceRow: {
    flexDirection: "row",
    alignItems: "stretch",
    minHeight: 78,
    gap: 10,
  },
  sequenceMarker: { width: 31, alignItems: "center" },
  sequenceNumber: {
    width: 29,
    height: 29,
    borderRadius: 10,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  sequenceNumberText: { color: BLUE, fontSize: 12, fontWeight: "900" },
  connector: {
    width: 2,
    flex: 1,
    backgroundColor: "#BFDBFE",
    marginVertical: 3,
  },
  studentInfo: { flex: 1, paddingBottom: 13 },
  studentName: { color: DARK, fontSize: 12, fontWeight: "900" },
  studentAddress: {
    color: MUTED,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  schoolLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  schoolText: { color: MUTED, fontSize: 9 },
  sequenceActions: {
    flexDirection: "row",
    gap: 4,
    alignItems: "flex-start",
  },
  actionButton: {
    width: 27,
    height: 27,
    borderRadius: 8,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteButton: {
    width: 27,
    height: 27,
    borderRadius: 8,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  sequenceFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderTopWidth: 1,
    borderTopColor: "#EEF2F7",
    paddingTop: 12,
    marginTop: 3,
  },
  sequenceFooterText: { color: GREEN, fontSize: 10, fontWeight: "800" },

  capacityCard: {
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E3EAF4",
    marginTop: 13,
  },
  capacityTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  capacityTitle: { color: DARK, fontSize: 12, fontWeight: "900" },
  capacityCount: { color: BLUE, fontSize: 12, fontWeight: "900" },
  capacityTrack: {
    height: 7,
    borderRadius: 10,
    backgroundColor: "#E2E8F0",
    overflow: "hidden",
  },
  capacityFill: { height: "100%", borderRadius: 10 },
  capacityHint: { color: MUTED, fontSize: 10, marginTop: 7 },

  warningCard: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 13,
    padding: 13,
    marginTop: 13,
  },
  warningTitle: { color: "#92400E", fontSize: 11, fontWeight: "900" },
  warningText: {
    color: "#854D0E",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },

  summaryCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E3EAF4",
    borderRadius: 16,
    padding: 15,
    marginTop: 17,
  },
  summaryTitle: {
    color: DARK,
    fontSize: 14,
    fontWeight: "900",
    marginBottom: 10,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  summaryLabel: { color: MUTED, fontSize: 11 },
  summaryValue: {
    color: DARK,
    fontSize: 11,
    fontWeight: "900",
    maxWidth: "60%",
    textAlign: "right",
  },

  assignButton: {
    minHeight: 54,
    backgroundColor: BLUE,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 18,
    elevation: 3,
    shadowColor: BLUE,
    shadowOpacity: 0.2,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
  },
  assignDisabled: { opacity: 0.45, elevation: 0 },
  assignButtonText: { color: "#fff", fontSize: 14, fontWeight: "900" },
  secureNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 13,
  },
  secureText: { color: MUTED, fontSize: 10 },
  cancelButton: { alignItems: "center", padding: 14, marginTop: 2 },
  cancelText: { color: "#DC2626", fontSize: 12, fontWeight: "800" },

  backdrop: {
    flex: 1,
    backgroundColor: "#0F172A88",
    justifyContent: "flex-end",
  },
  backdropDismiss: { flex: 1 },
  sheet: {
    height: "78%",
    backgroundColor: "#fff",
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 22,
  },
  sheetHandle: {
    width: 42,
    height: 5,
    backgroundColor: "#CBD5E1",
    borderRadius: 10,
    alignSelf: "center",
    marginBottom: 19,
  },
  modalHead: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  modalEyebrow: {
    color: BLUE,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.3,
  },
  modalTitle: {
    color: DARK,
    fontSize: 21,
    fontWeight: "900",
    marginTop: 4,
  },
  modalSubtitle: { color: MUTED, fontSize: 11, marginTop: 4 },
  modalClose: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  modalInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    padding: 10,
    backgroundColor: "#EFF6FF",
    borderRadius: 10,
    marginBottom: 9,
  },
  modalInfoText: { color: "#1D4ED8", fontSize: 10, flex: 1 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    borderRadius: 11,
  },
  optionSelected: { backgroundColor: "#F0FDF4" },
  optionIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  optionTitle: { color: DARK, fontSize: 12, fontWeight: "900" },
  optionSub: {
    color: MUTED,
    fontSize: 9,
    marginTop: 4,
    lineHeight: 14,
  },
  emptyContainer: { alignItems: "center", paddingTop: 45 },
  emptyTitle: { color: DARK, fontWeight: "900", fontSize: 14, marginTop: 10 },
  emptyText: { color: MUTED, fontSize: 10, marginTop: 5 },
  doneButton: {
    minHeight: 49,
    borderRadius: 13,
    backgroundColor: BLUE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
  },
  doneText: { color: "#fff", fontSize: 13, fontWeight: "900" },
});
