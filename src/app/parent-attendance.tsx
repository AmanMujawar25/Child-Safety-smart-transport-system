import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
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

type AttendanceRecord = {
  id: string;
  tripId?: string;
  driverId?: string;
  parentId?: string;
  childId?: string;
  childName?: string;
  stopName?: string;
  pickupAddress?: string;
  order?: number;
  status?: string;
  attendanceStatus?: string;
  attendanceAt?: any;
  createdAt?: any;
};

const C = {
  bg: "#F3F7FC",
  white: "#FFFFFF",
  navy: "#17345B",
  blue: "#2563EB",
  muted: "#7B8AA1",
  green: "#0D9488",
  greenBg: "#DDF8EE",
  red: "#DC5555",
  redBg: "#FEECEC",
  orange: "#B7791F",
  orangeBg: "#FFF3D6",
  border: "#E5EBF3",
};

function asDate(value: any): Date | null {
  if (!value) return null;
  if (typeof value?.toDate === "function") return value.toDate();
  if (value instanceof Date) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateText(value: any) {
  const date = asDate(value);
  return date
    ? date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Date not available";
}

function timeText(value: any) {
  const date = asDate(value);
  return date
    ? date.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Not marked yet";
}

export default function ParentAttendanceScreen() {
  const [parentUid, setParentUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  // Wait until Firebase has restored the login session.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setParentUid(user?.uid ?? null);
      setAuthReady(true);
      if (!user) {
        setRecords([]);
        setLoading(false);
        setError("No parent login session found. Please log in again.");
      }
    });
    return unsubscribe;
  }, []);

  // The driver saves attendance directly in trip_stops, not attendance.
  // Therefore this screen reads the parent's trip_stops documents.
  useEffect(() => {
    if (!authReady) return;
    if (!parentUid) return;

    setLoading(true);
    setError("");

    const stopsQuery = query(
      collection(db, "trip_stops"),
      where("parentId", "==", parentUid),
    );

    const unsubscribe = onSnapshot(
      stopsQuery,
      (snapshot) => {
        const list: AttendanceRecord[] = snapshot.docs.map((item) => {
          const data = item.data();
          return {
            id: item.id,
            tripId: data.tripId,
            driverId: data.driverId,
            parentId: data.parentId,
            childId: data.childId,
            childName: data.childName,
            stopName: data.stopName,
            pickupAddress: data.pickupAddress,
            order: data.order,
            status: data.status,
            attendanceStatus: data.attendanceStatus,
            attendanceAt: data.attendanceAt,
            createdAt: data.createdAt,
          };
        });

        list.sort((a, b) => {
          const aTime =
            asDate(a.attendanceAt)?.getTime() ??
            asDate(a.createdAt)?.getTime() ??
            0;
          const bTime =
            asDate(b.attendanceAt)?.getTime() ??
            asDate(b.createdAt)?.getTime() ??
            0;
          return bTime - aTime;
        });

        console.log(
          "Parent attendance loaded:",
          snapshot.size,
          "records for parent UID:",
          parentUid,
        );
        setRecords(list);
        setLoading(false);
      },
      (err) => {
        console.error(
          "Parent attendance Firestore error:",
          err.code,
          err.message,
        );
        setError(
          `${err.code || "Firestore error"}: ${err.message || "Unable to read trip stops."}`,
        );
        setLoading(false);
      },
    );

    return unsubscribe;
  }, [authReady, parentUid, reloadKey]);

  const counts = useMemo(() => {
    const present = records.filter(
      (r) => String(r.attendanceStatus).toLowerCase() === "present",
    ).length;
    const absent = records.filter(
      (r) => String(r.attendanceStatus).toLowerCase() === "absent",
    ).length;
    const pending = records.length - present - absent;
    return { present, absent, pending };
  }, [records]);

  const retry = () => {
    if (!auth.currentUser) {
      Alert.alert("Login required", "Please log in with your parent account.");
      return;
    }
    setReloadKey((value) => value + 1);
  };

  return (
    <View style={styles.screen}>
      <StatusBar backgroundColor={C.bg} barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={C.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Child Attendance</Text>
          <Text style={styles.subtitle}>Pickup attendance for your child</Text>
        </View>
        <TouchableOpacity style={styles.refresh} onPress={retry}>
          <Ionicons name="refresh" size={20} color={C.blue} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.summaryCard}>
          <View style={styles.summaryTitleRow}>
            <View style={styles.summaryIcon}>
              <Ionicons name="calendar-outline" size={21} color={C.blue} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryTitle}>Attendance Overview</Text>
              <Text style={styles.summarySub}>All assigned trip stops</Text>
            </View>
          </View>
          <View style={styles.countRow}>
            <CountBox
              label="Present"
              value={counts.present}
              color={C.green}
              bg={C.greenBg}
            />
            <CountBox
              label="Absent"
              value={counts.absent}
              color={C.red}
              bg={C.redBg}
            />
            <CountBox
              label="Pending"
              value={counts.pending}
              color={C.orange}
              bg={C.orangeBg}
            />
          </View>
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Attendance History</Text>
          <Text style={styles.recordCount}>{records.length} record(s)</Text>
        </View>

        {!authReady || loading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color={C.blue} />
            <Text style={styles.stateText}>Loading attendance records...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={32} color={C.red} />
            <Text style={styles.stateTitle}>Unable to load attendance</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Text style={styles.helpText}>
              Check that the signed-in account has role "parent" and that
              Firestore rules allow it to read trip_stops where parentId equals
              its UID.
            </Text>
            <TouchableOpacity style={styles.retryButton} onPress={retry}>
              <Text style={styles.retryText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : records.length === 0 ? (
          <View style={styles.stateCard}>
            <View style={styles.emptyIcon}>
              <Ionicons name="clipboard-outline" size={30} color={C.blue} />
            </View>
            <Text style={styles.stateTitle}>No trip records found</Text>
            <Text style={styles.stateText}>
              No trip_stops document matched this parent's login UID. First
              confirm that the admin assigned a trip to a child linked to this
              parent account.
            </Text>
            <Text style={styles.uidText}>Logged-in UID: {parentUid}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={retry}>
              <Text style={styles.retryText}>Refresh Records</Text>
            </TouchableOpacity>
          </View>
        ) : (
          records.map((item) => {
            const value = String(
              item.attendanceStatus || "pending",
            ).toLowerCase();
            const present = value === "present";
            const absent = value === "absent";
            const label = present ? "Present" : absent ? "Absent" : "Pending";
            const color = present ? C.green : absent ? C.red : C.orange;
            const bg = present ? C.greenBg : absent ? C.redBg : C.orangeBg;
            const marked = item.attendanceAt;

            return (
              <View key={item.id} style={styles.recordCard}>
                <View style={[styles.recordIcon, { backgroundColor: bg }]}>
                  <Ionicons
                    name={
                      present
                        ? "checkmark-circle"
                        : absent
                          ? "close-circle"
                          : "time-outline"
                    }
                    size={23}
                    color={color}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.recordTop}>
                    <Text style={styles.childName} numberOfLines={1}>
                      {item.childName || "Child"}
                    </Text>
                    <View style={[styles.pill, { backgroundColor: bg }]}>
                      <Text style={[styles.pillText, { color }]}>{label}</Text>
                    </View>
                  </View>
                  <Text style={styles.stopName}>
                    {item.stopName ||
                      item.pickupAddress ||
                      "Assigned pickup stop"}
                  </Text>
                  <View style={styles.metaRow}>
                    <Ionicons
                      name="calendar-outline"
                      size={13}
                      color={C.muted}
                    />
                    <Text style={styles.metaText}>
                      {dateText(marked || item.createdAt)}
                    </Text>
                    <Ionicons name="time-outline" size={13} color={C.muted} />
                    <Text style={styles.metaText}>{timeText(marked)}</Text>
                  </View>
                  {item.tripId ? (
                    <Text style={styles.tripId}>Trip: {item.tripId}</Text>
                  ) : null}
                </View>
              </View>
            );
          })
        )}

        <View style={styles.note}>
          <Ionicons
            name="information-circle-outline"
            size={18}
            color={C.blue}
          />
          <Text style={styles.noteText}>
            The driver marks Present or Absent on the trip. This page updates
            automatically from Firestore.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function CountBox({
  label,
  value,
  color,
  bg,
}: {
  label: string;
  value: number;
  color: string;
  bg: string;
}) {
  return (
    <View style={[styles.countBox, { backgroundColor: bg }]}>
      <Text style={[styles.countNumber, { color }]}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: 54,
    paddingBottom: 17,
    gap: 12,
  },
  back: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  refresh: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  title: { color: C.navy, fontSize: 21, fontWeight: "900" },
  subtitle: { color: C.muted, fontSize: 11, marginTop: 4 },
  content: { paddingHorizontal: 18, paddingBottom: 35 },
  summaryCard: {
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 23,
  },
  summaryTitleRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  summaryIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: "#E8F0FF",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTitle: { color: C.navy, fontSize: 14, fontWeight: "800" },
  summarySub: { color: C.muted, fontSize: 10, marginTop: 3 },
  countRow: { flexDirection: "row", gap: 9, marginTop: 16 },
  countBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  countNumber: { fontSize: 22, fontWeight: "900" },
  countLabel: { color: C.navy, fontSize: 10, fontWeight: "700", marginTop: 3 },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: { color: C.navy, fontSize: 16, fontWeight: "900" },
  recordCount: { color: C.muted, fontSize: 10, fontWeight: "700" },
  stateCard: {
    backgroundColor: C.white,
    borderRadius: 17,
    padding: 24,
    minHeight: 190,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  stateTitle: {
    color: C.navy,
    fontSize: 14,
    fontWeight: "900",
    marginTop: 12,
    textAlign: "center",
  },
  stateText: {
    color: C.muted,
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 8,
  },
  helpText: {
    color: C.muted,
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
    marginTop: 10,
  },
  uidText: { color: C.muted, fontSize: 9, marginTop: 12, textAlign: "center" },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: "#E8F0FF",
    alignItems: "center",
    justifyContent: "center",
  },
  retryButton: {
    backgroundColor: C.blue,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 15,
  },
  retryText: { color: C.white, fontSize: 11, fontWeight: "800" },
  recordCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: C.white,
    borderRadius: 15,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 10,
  },
  recordIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  recordTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  childName: { flex: 1, color: C.navy, fontSize: 13, fontWeight: "900" },
  pill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 20 },
  pillText: { fontSize: 9, fontWeight: "900" },
  stopName: { color: "#53657F", fontSize: 10, marginTop: 6, lineHeight: 15 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 9,
  },
  metaText: { color: C.muted, fontSize: 9, marginRight: 6 },
  tripId: { color: C.muted, fontSize: 8, marginTop: 7 },
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: "#EAF2FF",
    borderRadius: 12,
    padding: 13,
    marginTop: 16,
  },
  noteText: { flex: 1, color: "#35577F", fontSize: 10, lineHeight: 16 },
});
