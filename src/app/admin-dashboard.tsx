import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { useCallback, useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { auth, db } from "../../firebase";

// COLORS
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

type DashboardStats = {
  drivers: number;
  parents: number;
  children: number;
  buses: number;
  totalTrips: number;
  activeTrips: number;
  assignedTrips: number;
  completedTrips: number;
  pendingTrips: number;
};

const initialStats: DashboardStats = {
  drivers: 0,
  parents: 0,
  children: 0,
  buses: 0,
  totalTrips: 0,
  activeTrips: 0,
  assignedTrips: 0,
  completedTrips: 0,
  pendingTrips: 0,
};

type IconName = keyof typeof Ionicons.glyphMap;

// STAT CARD
function StatCard({
  title,
  value,
  icon,
  color,
  background,
}: {
  title: string;
  value: number;
  icon: IconName;
  color: string;
  background: string;
}) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: background }]}>
        <Ionicons name={icon} size={22} color={color} />
      </View>

      <Text style={styles.statNumber}>{value}</Text>
      <Text style={styles.statTitle}>{title}</Text>
    </View>
  );
}

// STATUS ROW
function StatusRow({
  title,
  value,
  color,
  icon,
}: {
  title: string;
  value: number;
  color: string;
  icon: IconName;
}) {
  return (
    <View style={styles.statusRow}>
      <View style={styles.statusLeft}>
        <View style={[styles.statusIcon, { backgroundColor: color + "18" }]}>
          <Ionicons name={icon} size={17} color={color} />
        </View>

        <Text style={styles.statusLabel}>{title}</Text>
      </View>

      <Text style={styles.statusValue}>{value}</Text>
    </View>
  );
}

// QUICK ACTION CARD
function QuickAction({
  title,
  subtitle,
  icon,
  color,
  background,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: IconName;
  color: string;
  background: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      style={styles.actionCard}
      onPress={onPress}
    >
      <View style={[styles.actionIcon, { backgroundColor: background }]}>
        <Ionicons name={icon} size={23} color={color} />
      </View>

      <View style={styles.actionTextContainer}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionSubtitle}>{subtitle}</Text>
      </View>

      <Ionicons name="chevron-forward" size={19} color={C.muted} />
    </TouchableOpacity>
  );
}

// MAIN ADMIN DASHBOARD
export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats>(initialStats);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [adminName, setAdminName] = useState("Administrator");

  // LOAD DASHBOARD DATA
  const loadDashboard = useCallback(async () => {
    try {
      const [usersSnapshot, childrenSnapshot, busesSnapshot, tripsSnapshot] =
        await Promise.all([
          getDocs(collection(db, "users")),
          getDocs(collection(db, "children")),
          getDocs(collection(db, "buses")),
          getDocs(collection(db, "trips")),
        ]);

      let drivers = 0;
      let parents = 0;

      usersSnapshot.forEach((userDoc) => {
        const data = userDoc.data();
        const role = String(data.role || "").toLowerCase();

        if (role === "driver") {
          drivers++;
        }

        if (role === "parent" || role === "normal_user") {
          parents++;
        }
      });

      let activeTrips = 0;
      let assignedTrips = 0;
      let completedTrips = 0;
      let pendingTrips = 0;

      tripsSnapshot.forEach((tripDoc) => {
        const status = String(tripDoc.data().status || "").toLowerCase();

        if (status === "started") {
          activeTrips++;
        } else if (status === "assigned" || status === "scheduled") {
          assignedTrips++;
        } else if (status === "completed") {
          completedTrips++;
        } else if (status === "pending") {
          pendingTrips++;
        }
      });

      setStats({
        drivers,
        parents,
        children: childrenSnapshot.size,
        buses: busesSnapshot.size,
        totalTrips: tripsSnapshot.size,
        activeTrips,
        assignedTrips,
        completedTrips,
        pendingTrips,
      });
    } catch (error: any) {
      console.log("Dashboard loading error:", error);

      Alert.alert(
        "Dashboard Error",
        error?.message || "Unable to load dashboard data.",
      );
    }
  }, []);

  // ADMIN AUTHENTICATION
  useEffect(() => {
    let mounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace("/login");

        if (mounted) {
          setLoading(false);
        }

        return;
      }

      try {
        const adminRef = doc(db, "users", user.uid);
        const adminSnapshot = await getDoc(adminRef);

        if (!mounted) return;

        if (!adminSnapshot.exists()) {
          Alert.alert("Access Denied", "Administrator account not found.");

          await signOut(auth);
          router.replace("/login");
          return;
        }

        const data = adminSnapshot.data();
        const role = String(data.role || "").toLowerCase();

        if (role !== "admin") {
          Alert.alert(
            "Access Denied",
            "Only administrators can access this dashboard.",
          );

          await signOut(auth);
          router.replace("/login");
          return;
        }

        setAdminName(
          data.name || data.displayName || data.fullName || "Administrator",
        );

        await loadDashboard();
      } catch (error: any) {
        console.log("Admin verification error:", error);

        if (mounted) {
          Alert.alert(
            "Error",
            error?.message || "Unable to verify admin account.",
          );

          router.replace("/login");
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [loadDashboard]);

  // REFRESH
  const handleRefresh = async () => {
    setRefreshing(true);

    try {
      await loadDashboard();
    } finally {
      setRefreshing(false);
    }
  };

  // NAVIGATION
  const navigateTo = (route: string) => {
    router.push(route as any);
  };

  // LOGOUT
  const handleLogout = () => {
    Alert.alert(
      "Logout",
      "Are you sure you want to logout from Admin Dashboard?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Logout",
          style: "destructive",
          onPress: async () => {
            try {
              await signOut(auth);
              router.replace("/login");
            } catch (error: any) {
              Alert.alert(
                "Logout Failed",
                error?.message || "Unable to logout.",
              );
            }
          },
        },
      ],
    );
  };

  // LOADING SCREEN
  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={C.primary} />

        <Text style={styles.loadingText}>Loading Admin Dashboard...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor={C.background} barStyle="dark-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[C.primary]}
          />
        }
        contentContainerStyle={styles.scrollContent}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.logoBox}>
              <Ionicons name="shield-checkmark" size={25} color="#FFFFFF" />
            </View>

            <View>
              <Text style={styles.brandName}>SafeRide</Text>

              <Text style={styles.brandSubtitle}>ADMINISTRATION</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.headerRefresh}
            onPress={handleRefresh}
            activeOpacity={0.7}
          >
            <Ionicons name="refresh" size={21} color={C.primary} />
          </TouchableOpacity>
        </View>

        {/* WELCOME SECTION */}
        <View style={styles.welcomeCard}>
          <View style={styles.welcomeContent}>
            <View style={styles.adminBadge}>
              <Ionicons name="shield-checkmark" size={13} color="#FFFFFF" />

              <Text style={styles.adminBadgeText}>ADMIN PANEL</Text>
            </View>

            <Text style={styles.welcomeTitle}>Welcome back,</Text>

            <Text style={styles.adminName} numberOfLines={1}>
              {adminName}!
            </Text>

            <Text style={styles.welcomeDescription}>
              Manage your school transport system from one place.
            </Text>
          </View>

          <View style={styles.welcomeIllustration}>
            <Ionicons name="bus" size={54} color="#FFFFFF" />

            <View style={styles.illustrationCircle}>
              <Ionicons name="shield-checkmark" size={19} color="#FFFFFF" />
            </View>
          </View>

          <View style={styles.welcomeDecorationOne} />
          <View style={styles.welcomeDecorationTwo} />
        </View>

        {/* DASHBOARD OVERVIEW */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Dashboard Overview</Text>

            <Text style={styles.sectionSubtitle}>
              Your transport system at a glance
            </Text>
          </View>

          <View style={styles.liveBadge}>
            <View style={styles.liveDot} />

            <Text style={styles.liveText}>LATEST DATA</Text>
          </View>
        </View>

        {/* STATISTICS */}
        <View style={styles.statsGrid}>
          <StatCard
            title="Total Drivers"
            value={stats.drivers}
            icon="car-sport"
            color="#2875DF"
            background="#E8F1FF"
          />

          <StatCard
            title="Total Parents"
            value={stats.parents}
            icon="people"
            color="#16A36A"
            background="#E4F8EF"
          />

          <StatCard
            title="Total Children"
            value={stats.children}
            icon="school"
            color="#8959D6"
            background="#F0EAFE"
          />

          <StatCard
            title="Total Buses"
            value={stats.buses}
            icon="bus"
            color="#E99A24"
            background="#FFF3DE"
          />
        </View>

        {/* TRIP SUMMARY */}
        <View style={styles.tripSummaryCard}>
          <View style={styles.tripSummaryHeader}>
            <View>
              <Text style={styles.tripSummaryTitle}>Trip Overview</Text>

              <Text style={styles.tripSummarySubtitle}>
                Overall trip activity
              </Text>
            </View>

            <View style={styles.totalTripBox}>
              <Text style={styles.totalTripNumber}>{stats.totalTrips}</Text>

              <Text style={styles.totalTripLabel}>TOTAL TRIPS</Text>
            </View>
          </View>

          <View style={styles.tripSummaryDivider} />

          <View style={styles.tripStatsGrid}>
            <View style={styles.tripStatItem}>
              <View
                style={[styles.tripStatIcon, { backgroundColor: "#E5F8EE" }]}
              >
                <Ionicons name="navigate" size={20} color={C.green} />
              </View>

              <Text style={styles.tripStatValue}>{stats.activeTrips}</Text>

              <Text style={styles.tripStatLabel}>Active</Text>
            </View>

            <View style={styles.tripStatItem}>
              <View
                style={[styles.tripStatIcon, { backgroundColor: "#FFF3DF" }]}
              >
                <Ionicons name="time" size={20} color={C.orange} />
              </View>

              <Text style={styles.tripStatValue}>{stats.assignedTrips}</Text>

              <Text style={styles.tripStatLabel}>Assigned</Text>
            </View>

            <View style={styles.tripStatItem}>
              <View
                style={[styles.tripStatIcon, { backgroundColor: "#E9F0FF" }]}
              >
                <Ionicons
                  name="checkmark-done-circle"
                  size={20}
                  color={C.primary}
                />
              </View>

              <Text style={styles.tripStatValue}>{stats.completedTrips}</Text>

              <Text style={styles.tripStatLabel}>Completed</Text>
            </View>
          </View>
        </View>

        {/* TRIP STATUS */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Trip Status</Text>

            <Text style={styles.sectionSubtitle}>
              Current distribution of trips
            </Text>
          </View>
        </View>

        <View style={styles.statusCard}>
          <StatusRow
            title="Active Trips"
            value={stats.activeTrips}
            color={C.green}
            icon="navigate"
          />

          <View style={styles.statusDivider} />

          <StatusRow
            title="Assigned / Scheduled"
            value={stats.assignedTrips}
            color={C.orange}
            icon="calendar"
          />

          <View style={styles.statusDivider} />

          <StatusRow
            title="Pending Trips"
            value={stats.pendingTrips}
            color={C.purple}
            icon="hourglass"
          />

          <View style={styles.statusDivider} />

          <StatusRow
            title="Completed Trips"
            value={stats.completedTrips}
            color={C.primary}
            icon="checkmark-circle"
          />
        </View>

        {/* ADMIN MODULES */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Admin Management</Text>

            <Text style={styles.sectionSubtitle}>
              Access all dashboard modules
            </Text>
          </View>

          <View style={styles.moduleCount}>
            <Text style={styles.moduleCountText}>08 MODULES</Text>
          </View>
        </View>

        <View style={styles.actionsContainer}>
          <QuickAction
            title="User Management"
            subtitle="Manage drivers, parents and admin accounts"
            icon="people-outline"
            color={C.primary}
            background="#E8F1FF"
            onPress={() => navigateTo("/admin-users")}
          />

          <QuickAction
            title="Children Management"
            subtitle="View and manage registered children"
            icon="school-outline"
            color={C.purple}
            background="#F0EAFE"
            onPress={() => navigateTo("/admin-children")}
          />

          <QuickAction
            title="Bus Management"
            subtitle="Add, update and manage school buses"
            icon="bus-outline"
            color={C.orange}
            background="#FFF3DE"
            onPress={() => navigateTo("/admin-buses")}
          />

          <QuickAction
            title="Trip Management"
            subtitle="View assigned, active and completed trips"
            icon="map-outline"
            color={C.green}
            background="#E4F8EF"
            onPress={() => navigateTo("/admin-trips")}
          />

          <QuickAction
            title="Trip Assignment"
            subtitle="Assign drivers, buses and children to trips"
            icon="calendar-outline"
            color="#D97706"
            background="#FFF3DE"
            onPress={() => navigateTo("/admin-trip-assignment")}
          />

          <QuickAction
            title="Live Bus Tracking"
            subtitle="Monitor active buses and their locations"
            icon="location-outline"
            color="#0891B2"
            background="#E0F7FA"
            onPress={() => navigateTo("/admin-live-tracking")}
          />

          <QuickAction
            title="Reports & Analytics"
            subtitle="View transport reports and statistics"
            icon="bar-chart-outline"
            color="#805AD5"
            background="#F0EAFE"
            onPress={() => navigateTo("/admin-reports")}
          />

          <QuickAction
            title="Admin Settings"
            subtitle="Manage administrator settings"
            icon="settings-outline"
            color="#64748B"
            background="#EEF2F7"
            onPress={() => navigateTo("/admin-settings")}
          />
        </View>

        {/* LOGOUT */}
        <View style={styles.logoutSection}>
          <View style={styles.logoutDivider} />

          <TouchableOpacity
            style={styles.logoutButton}
            activeOpacity={0.8}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={22} color="#FFFFFF" />

            <Text style={styles.logoutText}>Logout from Admin Panel</Text>

            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>

          <Text style={styles.footerText}>
            SafeRide School Transport {"\u00A9"} 2026
          </Text>

          <Text style={styles.footerSubtext}>
            Secure transport management system
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// STYLES
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },

  scrollContent: {
    paddingHorizontal: 17,
    paddingTop: 12,
    paddingBottom: 25,
  },

  loadingContainer: {
    flex: 1,
    backgroundColor: C.background,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingText: {
    color: C.muted,
    marginTop: 12,
    fontSize: 13,
    fontWeight: "600",
  },

  // HEADER
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 19,
  },

  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },

  logoBox: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: C.primary,
    justifyContent: "center",
    alignItems: "center",
  },

  brandName: {
    fontSize: 20,
    fontWeight: "900",
    color: C.dark,
    letterSpacing: 0.2,
  },

  brandSubtitle: {
    fontSize: 9,
    fontWeight: "800",
    color: C.muted,
    letterSpacing: 2,
    marginTop: 3,
  },

  headerRefresh: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.white,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: C.border,
  },

  // WELCOME
  welcomeCard: {
    backgroundColor: "#1F5BCB",
    borderRadius: 17,
    padding: 19,
    minHeight: 174,
    flexDirection: "row",
    overflow: "hidden",
    marginBottom: 25,
  },

  welcomeContent: {
    flex: 1,
    zIndex: 2,
  },

  adminBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 6,
    gap: 5,
  },

  adminBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1,
  },

  welcomeTitle: {
    color: "#DCE9FF",
    fontSize: 14,
    marginTop: 17,
  },

  adminName: {
    color: "#FFFFFF",
    fontSize: 23,
    fontWeight: "900",
    marginTop: 3,
    maxWidth: 220,
  },

  welcomeDescription: {
    color: "#DCE9FF",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 8,
    maxWidth: 220,
  },

  welcomeIllustration: {
    width: 82,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 2,
  },

  illustrationCircle: {
    position: "absolute",
    right: 2,
    top: 38,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: C.green,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#1F5BCB",
  },

  welcomeDecorationOne: {
    position: "absolute",
    width: 175,
    height: 175,
    borderRadius: 90,
    backgroundColor: "rgba(255,255,255,0.07)",
    right: -50,
    top: -75,
  },

  welcomeDecorationTwo: {
    position: "absolute",
    width: 130,
    height: 130,
    borderRadius: 70,
    backgroundColor: "rgba(255,255,255,0.06)",
    right: 25,
    bottom: -95,
  },

  // SECTION HEADINGS
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 13,
    marginTop: 3,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: "900",
    color: C.dark,
  },

  sectionSubtitle: {
    fontSize: 11,
    color: C.muted,
    marginTop: 4,
  },

  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    backgroundColor: "#E4F8EF",
    borderRadius: 7,
  },

  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: C.green,
  },

  liveText: {
    fontSize: 9,
    fontWeight: "900",
    color: C.green,
  },

  moduleCount: {
    backgroundColor: "#E8F1FF",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
  },

  moduleCountText: {
    color: C.primary,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.5,
  },

  // STATS
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 11,
    marginBottom: 24,
  },

  statCard: {
    width: "48%",
    backgroundColor: C.white,
    borderRadius: 13,
    padding: 15,
    minHeight: 125,
    borderWidth: 1,
    borderColor: C.border,
    elevation: 1,
  },

  statIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 11,
  },

  statNumber: {
    fontSize: 25,
    fontWeight: "900",
    color: C.dark,
  },

  statTitle: {
    fontSize: 11,
    color: C.muted,
    fontWeight: "700",
    marginTop: 3,
  },

  // TRIP SUMMARY
  tripSummaryCard: {
    backgroundColor: C.white,
    padding: 17,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 24,
  },

  tripSummaryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  tripSummaryTitle: {
    color: C.dark,
    fontSize: 16,
    fontWeight: "900",
  },

  tripSummarySubtitle: {
    fontSize: 11,
    color: C.muted,
    marginTop: 5,
  },

  totalTripBox: {
    backgroundColor: "#EAF1FF",
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: "center",
  },

  totalTripNumber: {
    fontSize: 23,
    fontWeight: "900",
    color: C.primary,
  },

  totalTripLabel: {
    fontSize: 8,
    fontWeight: "900",
    color: C.primary,
    letterSpacing: 0.7,
  },

  tripSummaryDivider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 17,
  },

  tripStatsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },

  tripStatItem: {
    flex: 1,
    alignItems: "center",
  },

  tripStatIcon: {
    width: 39,
    height: 39,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },

  tripStatValue: {
    fontSize: 20,
    fontWeight: "900",
    color: C.dark,
  },

  tripStatLabel: {
    fontSize: 10,
    color: C.muted,
    fontWeight: "700",
    marginTop: 3,
  },

  // TRIP STATUS
  statusCard: {
    backgroundColor: C.white,
    paddingHorizontal: 15,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 24,
  },

  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 13,
  },

  statusLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  statusIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },

  statusLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: C.text,
  },

  statusValue: {
    fontSize: 16,
    fontWeight: "900",
    color: C.dark,
  },

  statusDivider: {
    height: 1,
    backgroundColor: C.border,
  },

  // ADMIN MODULES
  actionsContainer: {
    gap: 11,
    marginBottom: 15,
  },

  actionCard: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 13,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 72,
  },

  actionIcon: {
    width: 43,
    height: 43,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },

  actionTextContainer: {
    flex: 1,
  },

  actionTitle: {
    fontSize: 13,
    color: C.dark,
    fontWeight: "900",
  },

  actionSubtitle: {
    fontSize: 10,
    color: C.muted,
    marginTop: 4,
    lineHeight: 15,
  },

  // LOGOUT
  logoutSection: {
    marginTop: 15,
    paddingTop: 8,
    alignItems: "center",
  },

  logoutDivider: {
    width: "100%",
    height: 1,
    backgroundColor: C.border,
    marginBottom: 19,
  },

  logoutButton: {
    width: "100%",
    height: 53,
    backgroundColor: C.red,
    borderRadius: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 11,
    elevation: 2,
    paddingHorizontal: 15,
  },

  logoutText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "900",
    flex: 1,
    textAlign: "center",
  },

  footerText: {
    fontSize: 11,
    fontWeight: "800",
    color: C.dark,
    marginTop: 20,
  },

  footerSubtext: {
    fontSize: 10,
    color: C.muted,
    marginTop: 5,
  },
});
