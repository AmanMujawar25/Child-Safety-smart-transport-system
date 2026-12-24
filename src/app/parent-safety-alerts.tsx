import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { auth, db } from "../../firebase";

type SafetyAlert = {
  id: string;
  tripId?: string;
  driverId?: string;
  driverName?: string;
  busNumber?: string;
  type?: string;
  title?: string;
  message?: string;
  status?: string;
  latitude?: number;
  longitude?: number;
  createdAt?: any;
};

const C = {
  bg: "#F3F6FC",
  white: "#FFFFFF",
  navy: "#19345B",
  red: "#D94350",
  redLight: "#FDE8EA",
  text: "#172D4D",
  muted: "#7D8BA1",
  border: "#E5EAF2",
  green: "#159B82",
};

function formatDate(value: any) {
  const date = value?.toDate?.();
  if (!date) return "Time not available";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ParentSafetyAlertsScreen() {
  const [uid, setUid] = useState<string | null>(auth.currentUser?.uid ?? null);
  const [alerts, setAlerts] = useState<SafetyAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUid(user?.uid ?? null);
      if (!user) {
        setAlerts([]);
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!uid) return;

    setLoading(true);
    setError("");

    // This query is intentionally limited to alerts addressed to this parent.
    // Firestore rules must validate parentIds against the assigned trip on create.
    const alertsQuery = query(
      collection(db, "safety_alerts"),
      where("parentIds", "array-contains", uid),
    );

    const unsubscribe = onSnapshot(
      alertsQuery,
      (snapshot) => {
        const rows = snapshot.docs.map((item) => ({
          id: item.id,
          ...(item.data() as Omit<SafetyAlert, "id">),
        }));
        rows.sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0),
        );
        setAlerts(rows);
        setLoading(false);
        setError("");
      },
      (listenerError) => {
        console.error(
          "Parent safety alerts listener:",
          listenerError.code,
          listenerError.message,
        );
        setError(
          listenerError.code === "permission-denied"
            ? "Permission denied. Please publish the updated Firestore safety_alerts rules."
            : listenerError.message || "Unable to load safety alerts.",
        );
        setLoading(false);
      },
    );

    return unsubscribe;
  }, [uid]);

  const openAlerts = useMemo(
    () =>
      alerts.filter(
        (item) => String(item.status || "open").toLowerCase() === "open",
      ).length,
    [alerts],
  );

  if (!uid) {
    return (
      <View style={styles.center}>
        <Ionicons name="lock-closed-outline" size={36} color={C.muted} />
        <Text style={styles.emptyTitle}>Login required</Text>
        <Text style={styles.emptyText}>
          Please log in with your parent account to view safety alerts.
        </Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.replace("/login")}
        >
          <Text style={styles.primaryButtonText}>Go to Login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar backgroundColor={C.bg} barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={23} color={C.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Safety Alerts</Text>
          <Text style={styles.headerSubtitle}>
            Live updates for your child's trip
          </Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{openAlerts} OPEN</Text>
        </View>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle" size={19} color={C.red} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={C.navy} />
          <Text style={styles.emptyText}>Loading safety alerts...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {alerts.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={34}
                  color={C.green}
                />
              </View>
              <Text style={styles.emptyTitle}>No safety alerts</Text>
              <Text style={styles.emptyText}>
                You will see an alert here if the driver reports an emergency
                during your child's assigned trip.
              </Text>
            </View>
          ) : (
            alerts.map((item) => {
              const isOpen =
                String(item.status || "open").toLowerCase() === "open";
              return (
                <View key={item.id} style={styles.alertCard}>
                  <View style={styles.alertTop}>
                    <View style={styles.alertIcon}>
                      <Ionicons name="warning" size={23} color={C.red} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.alertTitle}>
                        {item.title || "Emergency Alert"}
                      </Text>
                      <Text style={styles.alertDate}>
                        {formatDate(item.createdAt)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusBadge,
                        !isOpen && styles.closedBadge,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          !isOpen && styles.closedText,
                        ]}
                      >
                        {isOpen ? "OPEN" : String(item.status).toUpperCase()}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.message}>
                    {item.message || "The driver has reported an emergency."}
                  </Text>

                  <View style={styles.metaRow}>
                    <Ionicons name="bus-outline" size={16} color={C.muted} />
                    <Text style={styles.metaText}>
                      Bus: {item.busNumber || "Not available"}
                    </Text>
                  </View>
                  {item.driverName ? (
                    <View style={styles.metaRow}>
                      <Ionicons
                        name="person-outline"
                        size={16}
                        color={C.muted}
                      />
                      <Text style={styles.metaText}>
                        Driver: {item.driverName}
                      </Text>
                    </View>
                  ) : null}
                  {typeof item.latitude === "number" &&
                  typeof item.longitude === "number" ? (
                    <View style={styles.metaRow}>
                      <Ionicons
                        name="location-outline"
                        size={16}
                        color={C.muted}
                      />
                      <Text style={styles.metaText}>
                        Location: {item.latitude.toFixed(5)},{" "}
                        {item.longitude.toFixed(5)}
                      </Text>
                    </View>
                  ) : null}
                  {item.tripId ? (
                    <Text style={styles.tripId}>Trip ID: {item.tripId}</Text>
                  ) : null}
                </View>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    paddingTop: 52,
    paddingHorizontal: 17,
    paddingBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  backButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 19, fontWeight: "900", color: C.navy },
  headerSubtitle: { fontSize: 11, color: C.muted, marginTop: 3 },
  countBadge: {
    backgroundColor: C.redLight,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  countText: { color: C.red, fontSize: 10, fontWeight: "900" },
  content: { padding: 16, paddingBottom: 30, flexGrow: 1 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 10,
    backgroundColor: C.bg,
  },
  emptyCard: {
    backgroundColor: C.white,
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
    marginTop: 30,
    borderWidth: 1,
    borderColor: C.border,
  },
  emptyIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#DDF8EE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "900",
    color: C.navy,
    textAlign: "center",
  },
  emptyText: {
    fontSize: 12,
    color: C.muted,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 7,
  },
  primaryButton: {
    marginTop: 14,
    backgroundColor: C.navy,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryButtonText: { color: C.white, fontSize: 13, fontWeight: "800" },
  errorBox: {
    margin: 14,
    padding: 12,
    borderRadius: 10,
    backgroundColor: C.redLight,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  errorText: { flex: 1, color: C.red, fontSize: 12, lineHeight: 18 },
  alertCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 16,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: "#F2C7CB",
    borderLeftWidth: 4,
    borderLeftColor: C.red,
  },
  alertTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  alertIcon: {
    width: 43,
    height: 43,
    borderRadius: 12,
    backgroundColor: C.redLight,
    alignItems: "center",
    justifyContent: "center",
  },
  alertTitle: { fontSize: 15, fontWeight: "900", color: C.navy },
  alertDate: { fontSize: 10, color: C.muted, marginTop: 4 },
  statusBadge: {
    backgroundColor: C.redLight,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 7,
  },
  statusText: { color: C.red, fontSize: 9, fontWeight: "900" },
  closedBadge: { backgroundColor: "#EEF2F6" },
  closedText: { color: C.muted },
  message: {
    color: C.text,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 15,
    marginBottom: 12,
  },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 7 },
  metaText: { color: C.muted, fontSize: 11 },
  tripId: { color: "#9AA6B6", fontSize: 9, marginTop: 12 },
});
