import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { auth, db } from "../../firebase";

type ChildStatus = "checking" | "exists" | "missing" | "error";

const BLUE = "#2563EB";
const DARK = "#142D4E";
const MUTED = "#73839B";
const BG = "#F4F7FC";

export default function DashboardScreen() {
  const params = useLocalSearchParams<{ childSaved?: string }>();
  const timerStarted = useRef(false);

  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [childStatus, setChildStatus] = useState<ChildStatus>("checking");
  const [showSavedMessage, setShowSavedMessage] = useState(false);

  async function checkChildDetails(uid: string) {
    setChildStatus("checking");

    try {
      const childQuery = query(
        collection(db, "children"),
        where("parentId", "==", uid),
      );

      const snapshot = await getDocs(childQuery);
      setChildStatus(snapshot.empty ? "missing" : "exists");
    } catch (error) {
      console.error("Child check failed:", error);
      setChildStatus("error");
    }
  }

  useEffect(() => {
    if (params.childSaved !== "1" || timerStarted.current) return;

    timerStarted.current = true;
    setShowSavedMessage(true);

    const timer = setTimeout(() => {
      setShowSavedMessage(false);
      router.replace("/parent-dashboard");
    }, 120000);

    return () => clearTimeout(timer);
  }, [params.childSaved]);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!active) return;

      if (!currentUser) {
        setLoading(false);
        router.replace("/login");
        return;
      }

      setUser(currentUser);

      try {
        const profile = await getDoc(doc(db, "users", currentUser.uid));

        if (!active) return;

        if (!profile.exists()) {
          Alert.alert(
            "Profile Missing",
            "Your account profile could not be found.",
          );
          await signOut(auth);
          if (active) router.replace("/login");
          return;
        }

        const data = profile.data();
        const role = data.role;

        if (role === "driver") {
          router.replace("/driver-dashboard");
          return;
        }

        if (role === "admin") {
          router.replace("/admin-dashboard");
          return;
        }

        if (role !== "parent") {
          Alert.alert(
            "Invalid Account",
            "This account does not have a valid mobile app role.",
          );
          await signOut(auth);
          if (active) router.replace("/login");
          return;
        }

        setName(data.name || currentUser.displayName || "Parent");

        const childQuery = query(
          collection(db, "children"),
          where("parentId", "==", currentUser.uid),
        );

        const childSnapshot = await getDocs(childQuery);

        if (!active) return;

        setChildStatus(childSnapshot.empty ? "missing" : "exists");
      } catch (error) {
        console.error("Dashboard loading error:", error);

        if (active) {
          setChildStatus("error");
          Alert.alert(
            "Unable to Load",
            "Please check your internet connection and Firebase permissions.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await signOut(auth);
      router.replace("/login");
    } catch {
      Alert.alert("Logout Failed", "Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  function openComingSoon(feature: string) {
    Alert.alert(
      feature,
      "This feature is not connected yet. We can implement it next.",
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <LinearGradient
          colors={["#2563EB", "#14B8A6"]}
          style={styles.loadingLogo}
        >
          <Ionicons name="shield-checkmark" size={34} color="#FFFFFF" />
        </LinearGradient>

        <ActivityIndicator
          size="large"
          color={BLUE}
          style={{ marginTop: 22 }}
        />

        <Text style={styles.loadingTitle}>SafeRide</Text>
        <Text style={styles.loadingSubtitle}>Preparing your dashboard...</Text>
      </View>
    );
  }

  if (!user) return null;

  return (
    <View style={styles.screen}>
      <StatusBar backgroundColor="#F4F7FC" barStyle="dark-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Top header */}
        <View style={styles.topHeader}>
          <View style={styles.brandRow}>
            <LinearGradient
              colors={["#2563EB", "#14B8A6"]}
              style={styles.brandLogo}
            >
              <Ionicons name="shield-checkmark" size={25} color="#FFFFFF" />
            </LinearGradient>

            <View>
              <Text style={styles.brandName}>SafeRide</Text>
              <Text style={styles.brandTagline}>SCHOOL TRANSPORT</Text>
            </View>

            <TouchableOpacity
              style={styles.notificationButton}
              onPress={() => router.push("/parent-safety-alerts")}
              activeOpacity={0.75}
            >
              <Ionicons name="notifications-outline" size={23} color={DARK} />
              <View style={styles.notificationDot} />
            </TouchableOpacity>
          </View>

          <Text style={styles.greeting}>Hello, {name.split(" ")[0]} 👋</Text>
          <Text style={styles.greetingSubtitle}>
            Stay connected to your child's journey.
          </Text>
        </View>

        {/* Parent profile card */}
        <TouchableOpacity
          style={styles.profileCard}
          onPress={() => router.push("/profile")}
          activeOpacity={0.8}
        >
          <LinearGradient colors={["#DBEAFE", "#CCFBF1"]} style={styles.avatar}>
            <Text style={styles.avatarText}>
              {name.trim().charAt(0).toUpperCase() || "P"}
            </Text>
          </LinearGradient>

          <View style={styles.profileInfo}>
            <Text style={styles.profileLabel}>PARENT ACCOUNT</Text>
            <Text style={styles.profileName} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.profileEmail} numberOfLines={1}>
              {user.email || "Account verified"}
            </Text>
          </View>

          <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
        </TouchableOpacity>

        {/* Live tracking hero */}
        <LinearGradient
          colors={["#173B75", "#2563EB", "#178EAD"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.trackingCard}
        >
          <View style={styles.trackingTop}>
            <View style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE TRACKING</Text>
            </View>

            <Ionicons
              name="navigate-circle-outline"
              size={34}
              color="#DCEBFF"
            />
          </View>

          <Text style={styles.trackingTitle}>
            Your child's journey,{`\n`}within your reach.
          </Text>

          <Text style={styles.trackingSubtitle}>
            Follow the school bus and stay informed about the journey.
          </Text>

          <View style={styles.trackingBottom}>
            <View style={styles.trackingMiniInfo}>
              <Ionicons name="location-outline" size={17} color="#FFFFFF" />
              <Text style={styles.trackingMiniText}>Real-time location</Text>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.trackButton,
                pressed && styles.pressed,
              ]}
              onPress={() => router.push("/parent-tracking")}
            >
              <Text style={styles.trackButtonText}>Track Bus</Text>
              <Ionicons name="arrow-forward" size={17} color={BLUE} />
            </Pressable>
          </View>
        </LinearGradient>

        {/* Child details */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Child Information</Text>
            <Text style={styles.sectionSubtitle}>
              Your child's transport profile
            </Text>
          </View>

          <View style={styles.sectionIcon}>
            <Ionicons name="people-outline" size={22} color={BLUE} />
          </View>
        </View>

        {childStatus === "checking" ? (
          <View style={styles.childCard}>
            <ActivityIndicator color={BLUE} />
            <Text style={styles.childMessage}>
              Checking child information...
            </Text>
          </View>
        ) : childStatus === "missing" ? (
          <View style={styles.childCard}>
            <View style={styles.childIllustration}>
              <Ionicons name="person-add-outline" size={30} color={BLUE} />
            </View>

            <View style={styles.childInfo}>
              <Text style={styles.childTitle}>Add your child</Text>
              <Text style={styles.childDescription}>
                Add your child's details to get started with SafeRide.
              </Text>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.addChildButton,
                pressed && styles.pressed,
              ]}
              onPress={() => router.push("/Child-Add")}
            >
              <Ionicons name="add" size={21} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : childStatus === "exists" ? (
          <View style={styles.childCard}>
            <View style={styles.childIllustration}>
              <Ionicons name="person-outline" size={30} color="#0D9488" />
            </View>

            <View style={styles.childInfo}>
              <Text style={styles.childTitle}>Child profile linked</Text>
              <Text style={styles.childDescription}>
                Your child's details are saved in SafeRide.
              </Text>
              <View style={styles.linkedStatus}>
                <Ionicons name="checkmark-circle" size={14} color="#0D9488" />
                <Text style={styles.linkedText}>Profile connected</Text>
              </View>
            </View>

            <Ionicons name="checkmark-circle" size={24} color="#0D9488" />
          </View>
        ) : (
          <View style={styles.errorCard}>
            <Ionicons name="cloud-offline-outline" size={27} color="#B45309" />
            <View style={styles.errorInfo}>
              <Text style={styles.childTitle}>Couldn't load details</Text>
              <Text style={styles.childDescription}>
                Check your connection and try again.
              </Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => checkChildDetails(user.uid)}
              >
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {showSavedMessage && (
          <View style={styles.savedBanner}>
            <Ionicons name="checkmark-circle" size={21} color="#0D9488" />
            <Text style={styles.savedText}>
              Child details saved successfully!
            </Text>
          </View>
        )}

        {/* Services */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Your Services</Text>
            <Text style={styles.sectionSubtitle}>
              Everything you need in one place
            </Text>
          </View>
        </View>

        <View style={styles.servicesGrid}>
          <TouchableOpacity
            style={styles.serviceCard}
            activeOpacity={0.8}
            onPress={() => router.push("/parent-tracking")}
          >
            <View style={[styles.serviceIcon, { backgroundColor: "#DBEAFE" }]}>
              <Ionicons name="bus-outline" size={26} color="#2563EB" />
            </View>
            <Text style={styles.serviceTitle}>Live Tracking</Text>
            <Text style={styles.serviceDescription}>
              Follow the bus location
            </Text>
            <View style={styles.serviceLink}>
              <Text style={styles.serviceLinkText}>Track now</Text>
              <Ionicons name="arrow-forward" size={15} color={BLUE} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.serviceCard}
            activeOpacity={0.8}
            onPress={() => router.push("/parent-attendance")}
          >
            <View style={[styles.serviceIcon, { backgroundColor: "#D1FAE5" }]}>
              <Ionicons name="calendar-outline" size={26} color="#059669" />
            </View>
            <Text style={styles.serviceTitle}>Attendance</Text>
            <Text style={styles.serviceDescription}>Boarding and drop-off</Text>
            <View style={styles.serviceLink}>
              <Text style={styles.serviceLinkText}>View details</Text>
              <Ionicons name="arrow-forward" size={15} color={BLUE} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.serviceCard}
            activeOpacity={0.8}
            onPress={() => router.push("/parent-safety-alerts")}
          >
            <View style={[styles.serviceIcon, { backgroundColor: "#FEF3C7" }]}>
              <Ionicons
                name="notifications-outline"
                size={26}
                color="#D97706"
              />
            </View>
            <Text style={styles.serviceTitle}>Safety Alerts</Text>
            <Text style={styles.serviceDescription}>
              Important journey updates
            </Text>
            <View style={styles.serviceLink}>
              <Text style={styles.serviceLinkText}>Stay informed</Text>
              <Ionicons name="arrow-forward" size={15} color={BLUE} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.serviceCard}
            activeOpacity={0.8}
            onPress={() => router.push("/profile")}
          >
            <View style={[styles.serviceIcon, { backgroundColor: "#EDE9FE" }]}>
              <Ionicons
                name="person-circle-outline"
                size={27}
                color="#7C3AED"
              />
            </View>
            <Text style={styles.serviceTitle}>My Profile</Text>
            <Text style={styles.serviceDescription}>Manage your account</Text>
            <View style={styles.serviceLink}>
              <Text style={styles.serviceLinkText}>Open profile</Text>
              <Ionicons name="arrow-forward" size={15} color={BLUE} />
            </View>
          </TouchableOpacity>
        </View>

        {/* Safety message */}
        <View style={styles.safetyCard}>
          <LinearGradient
            colors={["#DBEAFE", "#CCFBF1"]}
            style={styles.safetyIcon}
          >
            <Ionicons name="shield-checkmark" size={25} color={BLUE} />
          </LinearGradient>

          <View style={styles.safetyInfo}>
            <Text style={styles.safetyTitle}>Your child's safety matters</Text>
            <Text style={styles.safetyDescription}>
              Stay informed and connected throughout the school journey.
            </Text>
          </View>
        </View>

        {/* Logout */}
        <TouchableOpacity
          style={[styles.logoutButton, loggingOut && styles.disabledButton]}
          onPress={handleLogout}
          disabled={loggingOut}
          activeOpacity={0.8}
        >
          {loggingOut ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="log-out-outline" size={20} color="#FFFFFF" />
              <Text style={styles.logoutText}>Log Out</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={styles.footer}>
          <Ionicons name="lock-closed-outline" size={13} color="#94A3B8" />
          <Text style={styles.footerText}>
            SafeRide • Safe journeys, peace of mind
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 38,
  },

  // Loading
  loadingScreen: {
    flex: 1,
    backgroundColor: BG,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingLogo: {
    width: 76,
    height: 76,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingTitle: {
    fontSize: 25,
    fontWeight: "800",
    color: DARK,
    marginTop: 18,
  },
  loadingSubtitle: {
    color: MUTED,
    fontSize: 13,
    marginTop: 7,
  },

  // Header
  topHeader: {
    paddingTop: 8,
    paddingBottom: 20,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 27,
  },
  brandLogo: {
    width: 47,
    height: 47,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  brandName: {
    color: DARK,
    fontSize: 21,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  brandTagline: {
    color: MUTED,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.4,
    marginTop: 2,
  },
  notificationButton: {
    marginLeft: "auto",
    width: 43,
    height: 43,
    borderRadius: 15,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4EAF4",
    alignItems: "center",
    justifyContent: "center",
  },
  notificationDot: {
    position: "absolute",
    right: 10,
    top: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#F97316",
  },
  greeting: {
    color: DARK,
    fontSize: 27,
    fontWeight: "900",
    letterSpacing: -0.7,
  },
  greetingSubtitle: {
    color: MUTED,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 6,
  },

  // Parent profile
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E7EDF6",
    marginBottom: 23,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: DARK,
    fontSize: 23,
    fontWeight: "900",
  },
  profileInfo: {
    flex: 1,
    minWidth: 0,
  },
  profileLabel: {
    color: MUTED,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1,
  },
  profileName: {
    color: DARK,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 3,
  },
  profileEmail: {
    color: MUTED,
    fontSize: 11,
    marginTop: 3,
  },

  // Tracking hero
  trackingCard: {
    padding: 21,
    borderRadius: 25,
    marginBottom: 28,
    overflow: "hidden",
  },
  trackingTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255,255,255,0.16)",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#6EE7B7",
  },
  liveText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  trackingTitle: {
    color: "#FFFFFF",
    fontSize: 25,
    fontWeight: "900",
    lineHeight: 32,
    marginTop: 17,
  },
  trackingSubtitle: {
    color: "#E0EAFF",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 9,
    maxWidth: 280,
  },
  trackingBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 23,
  },
  trackingMiniInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
  },
  trackingMiniText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "600",
  },
  trackButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 13,
  },
  trackButtonText: {
    color: BLUE,
    fontSize: 12,
    fontWeight: "900",
  },

  // Section headers
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 15,
  },
  sectionTitle: {
    color: DARK,
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    color: MUTED,
    fontSize: 11.5,
    marginTop: 5,
    lineHeight: 17,
  },
  sectionIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: "#E4EDFF",
    alignItems: "center",
    justifyContent: "center",
  },

  // Child information
  childCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    padding: 16,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5ECF6",
    marginBottom: 27,
    minHeight: 91,
  },
  childIllustration: {
    width: 53,
    height: 53,
    borderRadius: 17,
    backgroundColor: "#E6F0FF",
    alignItems: "center",
    justifyContent: "center",
  },
  childInfo: {
    flex: 1,
    minWidth: 0,
  },
  childTitle: {
    color: DARK,
    fontSize: 14,
    fontWeight: "800",
  },
  childDescription: {
    color: MUTED,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
  },
  childMessage: {
    color: MUTED,
    fontSize: 12,
  },
  addChildButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: BLUE,
    alignItems: "center",
    justifyContent: "center",
  },
  linkedStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 7,
  },
  linkedText: {
    color: "#0D9488",
    fontSize: 10,
    fontWeight: "800",
  },
  errorCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 13,
    padding: 16,
    borderRadius: 20,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    marginBottom: 27,
  },
  errorInfo: {
    flex: 1,
  },
  retryButton: {
    alignSelf: "flex-start",
    marginTop: 9,
    paddingVertical: 7,
    paddingHorizontal: 13,
    backgroundColor: "#FEF3C7",
    borderRadius: 9,
  },
  retryText: {
    color: "#92400E",
    fontSize: 12,
    fontWeight: "800",
  },
  savedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    padding: 13,
    borderRadius: 14,
    backgroundColor: "#DDF8EE",
    marginTop: -13,
    marginBottom: 25,
  },
  savedText: {
    color: "#087F5B",
    fontSize: 12,
    fontWeight: "700",
    flex: 1,
  },

  // Service cards
  servicesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
    marginBottom: 25,
  },
  serviceCard: {
    width: "48.2%",
    minHeight: 182,
    padding: 14,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5ECF6",
  },
  serviceIcon: {
    width: 47,
    height: 47,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  serviceTitle: {
    color: DARK,
    fontSize: 13,
    fontWeight: "900",
  },
  serviceDescription: {
    color: MUTED,
    fontSize: 10.5,
    lineHeight: 15,
    marginTop: 6,
    minHeight: 30,
  },
  serviceLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 12,
  },
  serviceLinkText: {
    color: BLUE,
    fontSize: 10.5,
    fontWeight: "800",
  },

  // Safety message
  safetyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCEAEF",
    borderRadius: 20,
    marginBottom: 23,
  },
  safetyIcon: {
    width: 49,
    height: 49,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  safetyInfo: {
    flex: 1,
  },
  safetyTitle: {
    color: DARK,
    fontSize: 12.5,
    fontWeight: "900",
  },
  safetyDescription: {
    color: MUTED,
    fontSize: 10.5,
    lineHeight: 16,
    marginTop: 5,
  },

  // Logout and footer
  logoutButton: {
    minHeight: 51,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    borderRadius: 15,
    backgroundColor: "#1D3760",
  },
  logoutText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.6,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 20,
  },
  footerText: {
    color: "#94A3B8",
    fontSize: 10,
  },
  pressed: {
    opacity: 0.8,
  },
});
