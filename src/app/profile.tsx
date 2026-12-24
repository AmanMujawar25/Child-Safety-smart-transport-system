import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { onAuthStateChanged, updateProfile } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { auth, db } from "../../firebase";

type DetailRowProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string | null;
};

export default function ProfileScreen() {
  const [loading, setLoading] = useState(true);

  const [parent, setParent] = useState<{
    name: string;
    email: string;
    mobile: string;
  } | null>(null);

  const [child, setChild] = useState<any>(null);
  const [childId, setChildId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  // Parent inline editing
  const [isParentEditing, setIsParentEditing] = useState(false);
  const [editParentName, setEditParentName] = useState("");
  const [editParentMobile, setEditParentMobile] = useState("");

  // Child editing
  const [childEditVisible, setChildEditVisible] = useState(false);
  const [editChildName, setEditChildName] = useState("");
  const [editChildClass, setEditChildClass] = useState("");
  const [editSchoolName, setEditSchoolName] = useState("");
  const [editPickupAddress, setEditPickupAddress] = useState("");
  const [editDropAddress, setEditDropAddress] = useState("");

  const [saving, setSaving] = useState(false);

  // Load profile data
  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      if (!user) {
        setLoading(false);
        router.replace("/login");
        return;
      }

      setLoading(true);
      setLoadError(false);

      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));

        if (!active) return;

        const userData = userSnap.exists() ? userSnap.data() : {};

        const parentName = userData.name || user.displayName || "Parent";

        const parentMobile = userData.parentMobileNumber || "";

        setParent({
          name: parentName,
          email: user.email || "Not available",
          mobile: parentMobile,
        });

        setEditParentName(parentName);
        setEditParentMobile(parentMobile);

        const childQuery = query(
          collection(db, "children"),
          where("parentId", "==", user.uid),
        );

        const childSnap = await getDocs(childQuery);

        if (!active) return;

        if (!childSnap.empty) {
          setChild(childSnap.docs[0].data());
          setChildId(childSnap.docs[0].id);
        } else {
          setChild(null);
          setChildId(null);
        }
      } catch (error) {
        console.error("Profile loading error:", error);
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Open inline parent editing
  function openParentEditor() {
    setEditParentName(parent?.name || "");
    setEditParentMobile(parent?.mobile || "");
    setIsParentEditing(true);
  }

  // Cancel parent editing
  function cancelParentEditing() {
    setEditParentName(parent?.name || "");
    setEditParentMobile(parent?.mobile || "");
    setIsParentEditing(false);
  }

  // Save parent information
  async function saveParentDetails() {
    const cleanName = editParentName.trim();
    const cleanMobile = editParentMobile.replace(/\D/g, "");

    if (cleanName.length < 2) {
      Alert.alert("Invalid Name", "Please enter your full name.");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      Alert.alert(
        "Invalid Mobile Number",
        "Enter a valid 10-digit mobile number.",
      );
      return;
    }

    const user = auth.currentUser;

    if (!user) return;

    setSaving(true);

    try {
      await updateDoc(doc(db, "users", user.uid), {
        name: cleanName,
        parentMobileNumber: cleanMobile,
      });

      await updateProfile(user, {
        displayName: cleanName,
      });

      setParent({
        name: cleanName,
        email: parent?.email || user.email || "Not available",
        mobile: cleanMobile,
      });

      setIsParentEditing(false);

      Alert.alert("Updated", "Your profile details have been updated.");
    } catch (error) {
      console.error("Parent profile update error:", error);

      Alert.alert(
        "Update Failed",
        "Could not update your profile. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  // Open child editor
  function openChildEditor() {
    if (!child) return;

    setEditChildName(child.childName || child.name || "");
    setEditChildClass(child.childClass || child.class || child.grade || "");
    setEditSchoolName(child.schoolName || "");
    setEditPickupAddress(child.pickupAddress || "");
    setEditDropAddress(child.dropAddress || "");

    setChildEditVisible(true);
  }

  // Save child details
  async function saveChildDetails() {
    if (!childId) {
      Alert.alert("Child Not Found", "Please add child details first.");
      return;
    }

    if (
      !editChildName.trim() ||
      !editChildClass.trim() ||
      !editSchoolName.trim() ||
      !editPickupAddress.trim() ||
      !editDropAddress.trim()
    ) {
      Alert.alert("Required Fields", "Please fill in all child details.");
      return;
    }

    setSaving(true);

    try {
      const updatedChild = {
        childName: editChildName.trim(),
        childClass: editChildClass.trim(),
        schoolName: editSchoolName.trim(),
        pickupAddress: editPickupAddress.trim(),
        dropAddress: editDropAddress.trim(),
      };

      await updateDoc(doc(db, "children", childId), updatedChild);

      setChild((current: any) => ({
        ...current,
        ...updatedChild,
      }));

      setChildEditVisible(false);

      Alert.alert("Updated", "Child information has been updated.");
    } catch (error) {
      console.error("Child details update error:", error);

      Alert.alert(
        "Update Failed",
        "Could not update child details. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  // Reusable information row
  const DetailRow = ({ icon, label, value }: DetailRowProps) => (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <Ionicons name={icon} size={20} color="#2563EB" />
      </View>

      <View style={styles.detailContent}>
        <Text style={styles.detailLabel}>{label}</Text>

        <Text style={styles.detailValue}>
          {value?.trim() || "Not available"}
        </Text>
      </View>
    </View>
  );

  // Loading screen
  if (loading) {
    return (
      <View style={styles.loader}>
        <LinearGradient
          colors={["#2563EB", "#14B8A6"]}
          style={styles.loaderLogo}
        >
          <Ionicons name="person" size={31} color="#FFFFFF" />
        </LinearGradient>

        <ActivityIndicator
          size="large"
          color="#2563EB"
          style={{ marginTop: 22 }}
        />

        <Text style={styles.loadingTitle}>My Profile</Text>

        <Text style={styles.loadingSubtitle}>Loading your information...</Text>
      </View>
    );
  }

  const parentInitial = parent?.name?.trim().charAt(0).toUpperCase() || "P";

  return (
    <View style={styles.screen}>
      <StatusBar backgroundColor="#F4F7FC" barStyle="dark-content" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.replace("/parent-dashboard")}
            activeOpacity={0.75}
          >
            <Ionicons name="arrow-back" size={21} color="#142D4E" />
          </TouchableOpacity>

          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>My Profile</Text>

            <Text style={styles.headerSubtitle}>
              Your account and child information
            </Text>
          </View>
        </View>

        {/* Profile Hero */}
        <LinearGradient
          colors={["#173B75", "#2563EB", "#168FAD"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.profileHero}
        >
          <View style={styles.heroDecorationOne} />
          <View style={styles.heroDecorationTwo} />

          <View style={styles.heroTop}>
            <View style={styles.avatarOuter}>
              <LinearGradient
                colors={["#DCEBFF", "#CCFBF1"]}
                style={styles.avatar}
              >
                <Text style={styles.avatarText}>{parentInitial}</Text>
              </LinearGradient>
            </View>

            <View style={styles.verifiedBadge}>
              <Ionicons name="shield-checkmark" size={15} color="#FFFFFF" />
              <Text style={styles.verifiedText}>Parent</Text>
            </View>
          </View>

          <Text style={styles.parentName}>{parent?.name || "Parent"}</Text>

          <View style={styles.emailRow}>
            <Ionicons name="mail-outline" size={15} color="#DCEBFF" />

            <Text style={styles.parentEmail} numberOfLines={2}>
              {parent?.email || "Not available"}
            </Text>
          </View>

          <View style={styles.heroDivider} />

          <View style={styles.heroFooter}>
            <Ionicons name="lock-closed-outline" size={15} color="#DCEBFF" />

            <Text style={styles.heroFooterText}>Your account information</Text>

            <Ionicons
              name="checkmark-circle"
              size={17}
              color="#6EE7B7"
              style={{ marginLeft: "auto" }}
            />
          </View>
        </LinearGradient>

        {/* Error */}
        {loadError && (
          <View style={styles.errorCard}>
            <Ionicons name="alert-circle-outline" size={23} color="#B45309" />

            <View style={{ flex: 1 }}>
              <Text style={styles.errorTitle}>
                Some information couldn't load
              </Text>

              <Text style={styles.errorSubtitle}>
                Check your internet connection and reopen this page.
              </Text>
            </View>
          </View>
        )}

        {/* Parent Information Heading */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionIcon}>
            <Ionicons name="person-outline" size={21} color="#2563EB" />
          </View>

          <View style={styles.sectionHeadingText}>
            <Text style={styles.sectionTitle}>Parent Information</Text>

            <Text style={styles.sectionSubtitle}>
              Your registered account details
            </Text>
          </View>

          {!isParentEditing && (
            <TouchableOpacity
              style={styles.parentSectionEditButton}
              onPress={openParentEditor}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Edit parent information"
              disabled={saving}
            >
              <Ionicons name="pencil" size={17} color="#2563EB" />
            </TouchableOpacity>
          )}
        </View>

        {/* Parent Information Card */}
        <View style={styles.infoCard}>
          {/* Full Name */}
          <View style={styles.detailRow}>
            <View style={styles.detailIcon}>
              <Ionicons name="person-outline" size={20} color="#2563EB" />
            </View>

            <View style={styles.detailContent}>
              <Text style={styles.detailLabel}>FULL NAME</Text>

              {isParentEditing ? (
                <TextInput
                  style={styles.inlineEditInput}
                  value={editParentName}
                  onChangeText={setEditParentName}
                  placeholder="Enter full name"
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="words"
                  editable={!saving}
                />
              ) : (
                <Text style={styles.detailValue}>
                  {parent?.name || "Not available"}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.rowDivider} />

          {/* Email */}
          <DetailRow
            icon="mail-outline"
            label="Email Address"
            value={parent?.email}
          />

          <View style={styles.rowDivider} />

          {/* Mobile Number */}
          <View style={styles.detailRow}>
            <View style={styles.detailIcon}>
              <Ionicons name="call-outline" size={20} color="#2563EB" />
            </View>

            <View style={styles.detailContent}>
              <Text style={styles.detailLabel}>PARENT MOBILE NUMBER</Text>

              {isParentEditing ? (
                <TextInput
                  style={styles.inlineEditInput}
                  value={editParentMobile}
                  onChangeText={(value) =>
                    setEditParentMobile(
                      value.replace(/[^0-9]/g, "").slice(0, 10),
                    )
                  }
                  placeholder="Enter mobile number"
                  placeholderTextColor="#94A3B8"
                  keyboardType="phone-pad"
                  maxLength={10}
                  editable={!saving}
                />
              ) : (
                <Text style={styles.detailValue}>
                  {parent?.mobile || "Not available"}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.rowDivider} />

          {/* Account Role */}
          <DetailRow
            icon="shield-checkmark-outline"
            label="Account Role"
            value="Parent"
          />

          {/* Save and Cancel buttons */}
          {isParentEditing && (
            <View style={styles.parentEditActions}>
              <TouchableOpacity
                style={styles.inlineSaveButton}
                onPress={saveParentDetails}
                disabled={saving}
                activeOpacity={0.8}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="save-outline" size={18} color="#FFFFFF" />

                    <Text style={styles.inlineSaveButtonText}>
                      Save Changes
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelEditButton}
                onPress={cancelParentEditing}
                disabled={saving}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelEditButtonText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Child Information Heading */}
        <View style={styles.sectionHeader}>
          <View style={[styles.sectionIcon, { backgroundColor: "#DDF8F0" }]}>
            <Ionicons name="school-outline" size={22} color="#0D9488" />
          </View>

          <View style={styles.sectionHeadingText}>
            <Text style={styles.sectionTitle}>Child Information</Text>

            <Text style={styles.sectionSubtitle}>
              School and transport details
            </Text>
          </View>
        </View>

        {/* Child Information */}
        {child ? (
          <View style={styles.infoCard}>
            <View style={styles.childBanner}>
              <LinearGradient
                colors={["#DCEBFF", "#CCFBF1"]}
                style={styles.childAvatar}
              >
                <Ionicons name="backpack-outline" size={27} color="#2563EB" />
              </LinearGradient>

              <View style={styles.childBannerText}>
                <Text style={styles.childBannerTitle}>
                  {child.childName || child.name || "Child Profile"}
                </Text>

                <Text style={styles.childBannerSubtitle}>
                  Student transport profile
                </Text>
              </View>

              <Ionicons name="checkmark-circle" size={22} color="#0D9488" />
            </View>

            <View style={styles.rowDivider} />

            <DetailRow
              icon="person-outline"
              label="Child Name"
              value={child.childName || child.name}
            />

            <View style={styles.rowDivider} />

            <DetailRow
              icon="book-outline"
              label="Class / Grade"
              value={child.childClass || child.class || child.grade}
            />

            <View style={styles.rowDivider} />

            <DetailRow
              icon="business-outline"
              label="School Name"
              value={child.schoolName}
            />

            <View style={styles.rowDivider} />

            <DetailRow
              icon="location-outline"
              label="Pickup Address"
              value={child.pickupAddress}
            />

            <View style={styles.rowDivider} />

            <DetailRow
              icon="navigate-outline"
              label="Drop Address"
              value={child.dropAddress}
            />
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <LinearGradient
              colors={["#DBEAFE", "#CCFBF1"]}
              style={styles.emptyIcon}
            >
              <Ionicons name="person-add-outline" size={31} color="#2563EB" />
            </LinearGradient>

            <Text style={styles.emptyTitle}>No child profile yet</Text>

            <Text style={styles.emptyDescription}>
              Add your child's school and transport details to get started.
            </Text>

            <TouchableOpacity
              style={styles.addChildButton}
              onPress={() => router.push("/Child-Add")}
              activeOpacity={0.8}
            >
              <Ionicons name="add-circle-outline" size={19} color="#FFFFFF" />

              <Text style={styles.addChildText}>Add Child Details</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Update Child Details */}
        {child && (
          <TouchableOpacity
            style={styles.updateChildButton}
            onPress={openChildEditor}
            activeOpacity={0.8}
            disabled={saving}
          >
            <Ionicons name="create-outline" size={19} color="#FFFFFF" />

            <Text style={styles.updateChildButtonText}>
              Update Child Details
            </Text>
          </TouchableOpacity>
        )}

        {/* Security Note */}
        <View style={styles.securityCard}>
          <View style={styles.securityIcon}>
            <Ionicons name="shield-checkmark" size={23} color="#0D9488" />
          </View>

          <View style={styles.securityInfo}>
            <Text style={styles.securityTitle}>Your information matters</Text>

            <Text style={styles.securityDescription}>
              SafeRide helps keep your family's school transport information in
              one place.
            </Text>
          </View>
        </View>

        {/* Dashboard Button */}
        <TouchableOpacity
          style={styles.dashboardButton}
          onPress={() => router.replace("/parent-dashboard")}
          activeOpacity={0.8}
        >
          <Ionicons name="grid-outline" size={20} color="#FFFFFF" />

          <Text style={styles.dashboardButtonText}>Back to Dashboard</Text>

          <Ionicons
            name="arrow-forward"
            size={18}
            color="#FFFFFF"
            style={{ marginLeft: "auto" }}
          />
        </TouchableOpacity>

        <View style={styles.footer}>
          <Ionicons name="shield-checkmark-outline" size={14} color="#94A3B8" />

          <Text style={styles.footerText}>
            SafeRide • Safe journeys, peace of mind
          </Text>
        </View>
      </ScrollView>

      {/* Child Edit Modal - Parent modal removed */}
      <Modal
        visible={childEditVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setChildEditVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.modalKeyboard}
          >
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={styles.modalTitleWrap}>
                  <Text style={styles.modalTitle}>Update Child Details</Text>

                  <Text style={styles.modalSubtitle}>
                    Edit your child's information
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => setChildEditVisible(false)}
                  style={styles.modalClose}
                >
                  <Ionicons name="close" size={22} color="#334155" />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.modalFormScroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <Text style={styles.modalLabel}>Child Name *</Text>

                <TextInput
                  style={styles.modalInput}
                  value={editChildName}
                  onChangeText={setEditChildName}
                  placeholder="Enter child name"
                  placeholderTextColor="#94A3B8"
                  editable={!saving}
                />

                <Text style={styles.modalLabel}>Class / Grade *</Text>

                <TextInput
                  style={styles.modalInput}
                  value={editChildClass}
                  onChangeText={setEditChildClass}
                  placeholder="Enter class or grade"
                  placeholderTextColor="#94A3B8"
                  editable={!saving}
                />

                <Text style={styles.modalLabel}>School Name *</Text>

                <TextInput
                  style={styles.modalInput}
                  value={editSchoolName}
                  onChangeText={setEditSchoolName}
                  placeholder="Enter school name"
                  placeholderTextColor="#94A3B8"
                  editable={!saving}
                />

                <Text style={styles.modalLabel}>Pickup Address *</Text>

                <TextInput
                  style={[styles.modalInput, styles.multilineInput]}
                  value={editPickupAddress}
                  onChangeText={setEditPickupAddress}
                  placeholder="Enter pickup address"
                  placeholderTextColor="#94A3B8"
                  multiline
                  editable={!saving}
                />

                <Text style={styles.modalLabel}>Drop Address *</Text>

                <TextInput
                  style={[styles.modalInput, styles.multilineInput]}
                  value={editDropAddress}
                  onChangeText={setEditDropAddress}
                  placeholder="Enter drop address"
                  placeholderTextColor="#94A3B8"
                  multiline
                  editable={!saving}
                />
              </ScrollView>

              <TouchableOpacity
                style={styles.modalSaveButton}
                onPress={saveChildDetails}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="save-outline" size={18} color="#FFFFFF" />

                    <Text style={styles.modalSaveText}>
                      Update Child Information
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F4F7FC",
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 35,
  },

  // Loading
  loader: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4F7FC",
  },

  loaderLogo: {
    width: 72,
    height: 72,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingTitle: {
    marginTop: 19,
    color: "#142D4E",
    fontSize: 22,
    fontWeight: "900",
  },

  loadingSubtitle: {
    marginTop: 7,
    color: "#73839B",
    fontSize: 13,
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 22,
    paddingTop: 5,
  },

  backButton: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4EAF4",
    alignItems: "center",
    justifyContent: "center",
  },

  headerText: {
    flex: 1,
  },

  headerTitle: {
    color: "#142D4E",
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.5,
  },

  headerSubtitle: {
    color: "#73839B",
    fontSize: 11.5,
    marginTop: 4,
  },

  // Hero
  profileHero: {
    borderRadius: 25,
    padding: 21,
    overflow: "hidden",
    marginBottom: 28,
  },

  heroDecorationOne: {
    position: "absolute",
    width: 175,
    height: 175,
    borderRadius: 88,
    backgroundColor: "rgba(255,255,255,0.07)",
    right: -65,
    top: -67,
  },

  heroDecorationTwo: {
    position: "absolute",
    width: 115,
    height: 115,
    borderRadius: 58,
    backgroundColor: "rgba(255,255,255,0.05)",
    right: 25,
    bottom: -70,
  },

  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  avatarOuter: {
    width: 78,
    height: 78,
    borderRadius: 26,
    padding: 4,
    backgroundColor: "rgba(255,255,255,0.22)",
  },

  avatar: {
    flex: 1,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    color: "#173B75",
    fontSize: 30,
    fontWeight: "900",
  },

  verifiedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 20,
  },

  verifiedText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },

  parentName: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "900",
    marginTop: 17,
  },

  emailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    marginTop: 8,
  },

  parentEmail: {
    color: "#DCEBFF",
    fontSize: 12,
    flex: 1,
    lineHeight: 18,
  },

  heroDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.22)",
    marginTop: 20,
    marginBottom: 13,
  },

  heroFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  heroFooterText: {
    color: "#E0EAFF",
    fontSize: 10.5,
    fontWeight: "600",
  },

  // Section headings
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },

  sectionIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: "#E4EDFF",
    alignItems: "center",
    justifyContent: "center",
  },

  sectionHeadingText: {
    flex: 1,
  },

  sectionTitle: {
    color: "#142D4E",
    fontSize: 16,
    fontWeight: "900",
  },

  sectionSubtitle: {
    color: "#73839B",
    fontSize: 11,
    marginTop: 4,
  },

  parentSectionEditButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#EAF1FF",
    borderWidth: 1,
    borderColor: "#D7E5FF",
    alignItems: "center",
    justifyContent: "center",
  },

  // Information card
  infoCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 21,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "#E5ECF6",
    marginBottom: 27,
  },

  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
  },

  detailIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },

  detailContent: {
    flex: 1,
    minWidth: 0,
  },

  detailLabel: {
    color: "#8A99AE",
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },

  detailValue: {
    color: "#142D4E",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 5,
    lineHeight: 19,
  },

  rowDivider: {
    height: 1,
    backgroundColor: "#EEF2F8",
    marginLeft: 54,
  },

  // Inline editing
  inlineEditInput: {
    backgroundColor: "#F4F7FC",
    borderWidth: 1,
    borderColor: "#2563EB",
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 7,
    color: "#142D4E",
    fontSize: 14,
    fontWeight: "700",
  },

  parentEditActions: {
    marginTop: 12,
    marginBottom: 10,
    gap: 9,
  },

  inlineSaveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: "#2563EB",
    borderRadius: 13,
    paddingVertical: 14,
  },

  inlineSaveButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },

  cancelEditButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
  },

  cancelEditButtonText: {
    color: "#475569",
    fontSize: 13,
    fontWeight: "700",
  },

  // Child banner
  childBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 12,
  },

  childAvatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  childBannerText: {
    flex: 1,
    minWidth: 0,
  },

  childBannerTitle: {
    color: "#142D4E",
    fontSize: 14,
    fontWeight: "900",
  },

  childBannerSubtitle: {
    color: "#73839B",
    fontSize: 10.5,
    marginTop: 4,
  },

  // Empty child state
  emptyCard: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 23,
    borderWidth: 1,
    borderColor: "#E5ECF6",
    marginBottom: 27,
  },

  emptyIcon: {
    width: 67,
    height: 67,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 15,
  },

  emptyTitle: {
    color: "#142D4E",
    fontSize: 16,
    fontWeight: "900",
    textAlign: "center",
  },

  emptyDescription: {
    color: "#73839B",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 7,
    maxWidth: 265,
  },

  addChildButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#2563EB",
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 13,
    marginTop: 19,
  },

  addChildText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },

  updateChildButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: "#0D9488",
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: -12,
    marginBottom: 24,
  },

  updateChildButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },

  // Error
  errorCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 15,
    backgroundColor: "#FFFBEB",
    borderColor: "#FDE68A",
    borderWidth: 1,
    borderRadius: 17,
    marginBottom: 20,
  },

  errorTitle: {
    color: "#92400E",
    fontSize: 12,
    fontWeight: "800",
  },

  errorSubtitle: {
    color: "#92400E",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
  },

  // Security
  securityCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DDEEEB",
    marginBottom: 22,
  },

  securityIcon: {
    width: 47,
    height: 47,
    borderRadius: 15,
    backgroundColor: "#DDF8F0",
    alignItems: "center",
    justifyContent: "center",
  },

  securityInfo: {
    flex: 1,
  },

  securityTitle: {
    color: "#142D4E",
    fontSize: 12.5,
    fontWeight: "900",
  },

  securityDescription: {
    color: "#73839B",
    fontSize: 10.5,
    lineHeight: 16,
    marginTop: 5,
  },

  // Dashboard and footer
  dashboardButton: {
    minHeight: 53,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#2563EB",
    borderRadius: 16,
    paddingHorizontal: 17,
  },

  dashboardButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },

  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 21,
  },

  footerText: {
    color: "#94A3B8",
    fontSize: 10,
  },

  // Child edit modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },

  modalKeyboard: {
    width: "100%",
    maxWidth: 450,
  },

  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 20,
    maxHeight: "90%",
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },

  modalTitleWrap: {
    flex: 1,
  },

  modalTitle: {
    fontSize: 19,
    fontWeight: "900",
    color: "#142D4E",
  },

  modalSubtitle: {
    fontSize: 11,
    color: "#73839B",
    marginTop: 5,
  },

  modalClose: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },

  modalLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#334155",
    marginBottom: 7,
    marginTop: 10,
  },

  modalInput: {
    borderWidth: 1,
    borderColor: "#DCE4EF",
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 13,
    color: "#142D4E",
    backgroundColor: "#F8FAFC",
  },

  multilineInput: {
    minHeight: 75,
    textAlignVertical: "top",
  },

  modalFormScroll: {
    flexGrow: 0,
  },

  modalSaveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: "#2563EB",
    paddingVertical: 14,
    borderRadius: 13,
    marginTop: 18,
  },

  modalSaveText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
});
