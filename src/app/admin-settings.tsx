import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { auth, db } from "../../firebase";

type AdminProfile = {
  name: string;
  email: string;
  phone: string;
  role: string;
};

export default function AdminSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const [profile, setProfile] = useState<AdminProfile>({
    name: "",
    email: "",
    phone: "",
    role: "admin",
  });

  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace("/login");
        return;
      }

      try {
        const userRef = doc(db, "users", user.uid);
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
          Alert.alert("Error", "Admin profile not found.");
          router.replace("/login");
          return;
        }

        const data = userSnap.data();
        const role = String(data.role || "").toLowerCase();

        if (role !== "admin") {
          Alert.alert(
            "Access Denied",
            "Only administrators can access settings.",
          );
          router.replace("/login");
          return;
        }

        const name = data.name || data.displayName || "";
        const phone =
          data.phone || data.mobile || data.parentMobileNumber || "";

        setProfile({
          name,
          email: data.email || user.email || "",
          phone: String(phone),
          role,
        });

        setEditName(name);
        setEditPhone(String(phone));
      } catch (error) {
        console.error("Admin settings error:", error);
        Alert.alert("Error", "Unable to load admin profile.");
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  const handleEdit = () => {
    setEditName(profile.name);
    setEditPhone(profile.phone);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setEditName(profile.name);
    setEditPhone(profile.phone);
    setIsEditing(false);
  };

  const handleSave = async () => {
    const name = editName.trim();
    const phone = editPhone.trim();

    if (!name) {
      Alert.alert("Validation", "Please enter your name.");
      return;
    }

    if (phone && !/^[0-9+\-\s()]{7,15}$/.test(phone)) {
      Alert.alert("Validation", "Please enter a valid phone number.");
      return;
    }

    const user = auth.currentUser;

    if (!user) {
      Alert.alert("Session Expired", "Please login again.");
      router.replace("/login");
      return;
    }

    try {
      setSaving(true);

      await updateDoc(doc(db, "users", user.uid), {
        name,
        phone,
        updatedAt: serverTimestamp(),
      });

      setProfile((prev) => ({
        ...prev,
        name,
        phone,
      }));

      setIsEditing(false);
      Alert.alert("Success", "Your profile has been updated.");
    } catch (error) {
      console.error("Profile update error:", error);
      Alert.alert(
        "Update Failed",
        "Unable to update profile. Please check your Firestore rules.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          try {
            await signOut(auth);
            router.replace("/login");
          } catch (error) {
            console.error("Logout error:", error);
            Alert.alert("Error", "Unable to logout. Please try again.");
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#2563EB" />
        <Text style={styles.loadingText}>Loading settings...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.replace("/admin-dashboard")}
          >
            <Ionicons name="arrow-back" size={22} color="#111827" />
          </TouchableOpacity>

          <View style={styles.headerTextContainer}>
            <Text style={styles.headerTitle}>Settings</Text>
            <Text style={styles.headerSubtitle}>Manage your admin account</Text>
          </View>
        </View>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={34} color="#FFFFFF" />
          </View>

          <Text style={styles.profileName}>
            {profile.name || "Administrator"}
          </Text>
          <Text style={styles.profileEmail}>{profile.email}</Text>

          <View style={styles.roleBadge}>
            <Ionicons name="shield-checkmark" size={14} color="#2563EB" />
            <Text style={styles.roleText}>Administrator</Text>
          </View>
        </View>

        {/* Account Information */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Account Information</Text>

            {!isEditing && (
              <TouchableOpacity style={styles.editButton} onPress={handleEdit}>
                <Ionicons name="create-outline" size={17} color="#2563EB" />
                <Text style={styles.editButtonText}>Edit</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.infoCard}>
            <Text style={styles.fieldLabel}>Full Name</Text>

            {isEditing ? (
              <TextInput
                style={styles.input}
                value={editName}
                onChangeText={setEditName}
                placeholder="Enter your full name"
                placeholderTextColor="#9CA3AF"
              />
            ) : (
              <View style={styles.infoRow}>
                <Ionicons name="person-outline" size={19} color="#64748B" />
                <Text style={styles.infoValue}>
                  {profile.name || "Not provided"}
                </Text>
              </View>
            )}

            <View style={styles.fieldDivider} />

            <Text style={styles.fieldLabel}>Email Address</Text>
            <View style={styles.infoRow}>
              <Ionicons name="mail-outline" size={19} color="#64748B" />
              <Text style={styles.infoValue}>{profile.email}</Text>
              <Ionicons name="lock-closed" size={15} color="#9CA3AF" />
            </View>
            <Text style={styles.helperText}>
              Email address cannot be changed here.
            </Text>

            <View style={styles.fieldDivider} />

            <Text style={styles.fieldLabel}>Phone Number</Text>

            {isEditing ? (
              <TextInput
                style={styles.input}
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder="Enter phone number"
                placeholderTextColor="#9CA3AF"
                keyboardType="phone-pad"
                maxLength={15}
              />
            ) : (
              <View style={styles.infoRow}>
                <Ionicons name="call-outline" size={19} color="#64748B" />
                <Text style={styles.infoValue}>
                  {profile.phone || "Not provided"}
                </Text>
              </View>
            )}

            <View style={styles.fieldDivider} />

            <Text style={styles.fieldLabel}>Account Role</Text>
            <View style={styles.infoRow}>
              <Ionicons
                name="shield-checkmark-outline"
                size={19}
                color="#64748B"
              />
              <Text style={styles.infoValue}>Administrator</Text>
              <Ionicons name="lock-closed" size={15} color="#9CA3AF" />
            </View>
          </View>

          {isEditing && (
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={handleCancel}
                disabled={saving}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.saveButton}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.saveButtonText}>Save Changes</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Security */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Security</Text>

          <View style={styles.menuCard}>
            <View style={styles.menuIcon}>
              <Ionicons name="lock-closed-outline" size={21} color="#2563EB" />
            </View>

            <View style={styles.menuTextContainer}>
              <Text style={styles.menuTitle}>Password</Text>
              <Text style={styles.menuSubtitle}>
                Your account is protected by Firebase Authentication.
              </Text>
            </View>

            <Ionicons name="shield-checkmark" size={20} color="#16A34A" />
          </View>
        </View>

        {/* App Information */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Application Information</Text>

          <View style={styles.appInfoCard}>
            <View style={styles.appLogo}>
              <Ionicons name="bus" size={30} color="#FFFFFF" />
            </View>

            <View style={styles.appInfoText}>
              <Text style={styles.appName}>SafeRide School Transport</Text>
              <Text style={styles.appDescription}>
                School transport management and live tracking system.
              </Text>
              <Text style={styles.versionText}>Version 1.0.0</Text>
            </View>
          </View>
        </View>

        {/* Logout */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={21} color="#DC2626" />
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>

        <Text style={styles.footerText}>
          SafeRide School Transport{"\n"}© 2026 All rights reserved.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F7FB",
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  loader: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F5F7FB",
  },
  loadingText: {
    marginTop: 12,
    color: "#64748B",
    fontSize: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 24,
  },
  backButton: {
    width: 44,
    height: 44,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  headerTextContainer: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 25,
    fontWeight: "800",
    color: "#111827",
  },
  headerSubtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 3,
  },
  profileCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    padding: 24,
    marginBottom: 26,
  },
  avatar: {
    width: 76,
    height: 76,
    backgroundColor: "#2563EB",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  profileName: {
    fontSize: 20,
    fontWeight: "800",
    color: "#111827",
  },
  profileEmail: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 5,
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 13,
    gap: 6,
  },
  roleText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563EB",
  },
  section: {
    marginBottom: 25,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 12,
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    padding: 5,
  },
  editButtonText: {
    color: "#2563EB",
    fontSize: 13,
    fontWeight: "700",
  },
  infoCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 17,
  },
  fieldLabel: {
    color: "#64748B",
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 9,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    minHeight: 28,
  },
  infoValue: {
    flex: 1,
    color: "#111827",
    fontSize: 14,
    fontWeight: "600",
  },
  fieldDivider: {
    height: 1,
    backgroundColor: "#EEF0F4",
    marginVertical: 17,
  },
  helperText: {
    fontSize: 11,
    color: "#9CA3AF",
    marginTop: 6,
    marginLeft: 30,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#111827",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  cancelButton: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  cancelButtonText: {
    color: "#475569",
    fontSize: 14,
    fontWeight: "700",
  },
  saveButton: {
    flex: 1.5,
    height: 48,
    backgroundColor: "#2563EB",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 7,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  menuCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  menuIcon: {
    width: 42,
    height: 42,
    backgroundColor: "#EFF6FF",
    justifyContent: "center",
    alignItems: "center",
  },
  menuTextContainer: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  menuSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 4,
    lineHeight: 16,
  },
  appInfoCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  appLogo: {
    width: 55,
    height: 55,
    backgroundColor: "#2563EB",
    justifyContent: "center",
    alignItems: "center",
  },
  appInfoText: {
    flex: 1,
  },
  appName: {
    fontSize: 14,
    fontWeight: "800",
    color: "#111827",
  },
  appDescription: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 5,
    lineHeight: 16,
  },
  versionText: {
    fontSize: 11,
    color: "#2563EB",
    fontWeight: "700",
    marginTop: 7,
  },
  logoutButton: {
    height: 52,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
    marginTop: 5,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#DC2626",
  },
  footerText: {
    textAlign: "center",
    fontSize: 11,
    lineHeight: 18,
    color: "#94A3B8",
    marginTop: 22,
  },
});
