import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { onAuthStateChanged } from "firebase/auth";
import {
    collection,
    doc,
    getDoc,
    getDocs,
    serverTimestamp,
    updateDoc,
} from "firebase/firestore";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    Pressable,
    RefreshControl,
    SafeAreaView,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";

import { auth, db } from "../../firebase";

type UserItem = {
  id: string;
  name: string;
  email: string;
  role: string;
  phone: string;
  [key: string]: any;
};

const C = {
  primary: "#2563EB",
  primaryDark: "#1746A2",
  dark: "#142B4A",
  background: "#F3F6FC",
  white: "#FFFFFF",
  text: "#34445B",
  muted: "#8492A6",
  border: "#E7ECF4",
  green: "#16A36A",
  red: "#E54848",
  orange: "#E99A24",
  purple: "#805AD5",
};

const ROLE_FILTERS = ["all", "admin", "driver", "parent"];

const normalizeRole = (role: any) => String(role || "unknown").toLowerCase();

const getName = (data: any) =>
  data.name || data.displayName || data.fullName || "Unnamed User";

const getPhone = (data: any) =>
  data.phone || data.mobileNumber || data.parentMobileNumber || "";

const getRoleStyle = (role: string) => {
  switch (normalizeRole(role)) {
    case "admin":
      return {
        bg: "#F0EAFE",
        color: "#7950C9",
        icon: "shield-checkmark" as const,
      };
    case "driver":
      return { bg: "#E7F0FF", color: "#2870D8", icon: "car-sport" as const };
    case "parent":
    case "normal_user":
      return { bg: "#E4F8EF", color: "#16865A", icon: "people" as const };
    default:
      return { bg: "#F0F1F4", color: "#687386", icon: "person" as const };
  }
};

export default function AdminUsersScreen() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedRole, setSelectedRole] = useState("all");
  const [currentAdminId, setCurrentAdminId] = useState("");

  const [selectedUser, setSelectedUser] = useState<UserItem | null>(null);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [editVisible, setEditVisible] = useState(false);

  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState("parent");
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const snapshot = await getDocs(collection(db, "users"));

      const list: UserItem[] = snapshot.docs.map((item) => {
        const data = item.data();

        return {
          ...data,
          id: item.id,
          name: getName(data),
          email: data.email || "",
          phone: getPhone(data),
          role: normalizeRole(data.role),
        };
      });

      list.sort((a, b) => a.name.localeCompare(b.name));
      setUsers(list);
    } catch (error: any) {
      console.log("Load users error:", error);
      Alert.alert(
        "Unable to Load Users",
        error?.message ||
          "Please check your internet connection and Firestore rules.",
      );
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace("/login");
        return;
      }

      try {
        const adminSnapshot = await getDoc(doc(db, "users", user.uid));

        if (!mounted) return;

        if (
          !adminSnapshot.exists() ||
          normalizeRole(adminSnapshot.data().role) !== "admin"
        ) {
          Alert.alert(
            "Access Denied",
            "Only administrators can access this page.",
          );
          router.replace("/login");
          return;
        }

        setCurrentAdminId(user.uid);
        await loadUsers();
      } catch (error: any) {
        console.log("Admin verification error:", error);
        Alert.alert("Error", "Unable to verify administrator access.");
        router.replace("/login");
      } finally {
        if (mounted) setLoading(false);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [loadUsers]);

  const refreshUsers = async () => {
    setRefreshing(true);
    await loadUsers();
    setRefreshing(false);
  };

  const counts = useMemo(() => {
    return {
      all: users.length,
      admin: users.filter((u) => u.role === "admin").length,
      driver: users.filter((u) => u.role === "driver").length,
      parent: users.filter((u) => ["parent", "normal_user"].includes(u.role))
        .length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((user) => {
      const isParent = ["parent", "normal_user"].includes(user.role);

      const roleMatches =
        selectedRole === "all" ||
        (selectedRole === "parent" ? isParent : user.role === selectedRole);

      const searchMatches =
        !query ||
        user.name.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        user.phone.toLowerCase().includes(query);

      return roleMatches && searchMatches;
    });
  }, [users, search, selectedRole]);

  const openDetails = (user: UserItem) => {
    setSelectedUser(user);
    setDetailsVisible(true);
  };

  const openEdit = (user: UserItem) => {
    setSelectedUser(user);
    setEditName(user.name === "Unnamed User" ? "" : user.name);
    setEditPhone(user.phone);
    setEditRole(user.role === "normal_user" ? "parent" : user.role);
    setEditVisible(true);
  };

  const saveUser = () => {
    if (!selectedUser) return;

    if (!editName.trim()) {
      Alert.alert("Required", "Please enter the user's name.");
      return;
    }

    if (!["admin", "driver", "parent"].includes(editRole)) {
      Alert.alert("Invalid Role", "Please select a valid user role.");
      return;
    }

    if (selectedUser.id === currentAdminId && editRole !== "admin") {
      Alert.alert(
        "Not Allowed",
        "You cannot remove your own administrator role.",
      );
      return;
    }

    Alert.alert(
      "Confirm Update",
      `Are you sure you want to update ${selectedUser.name}'s profile?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Update",
          onPress: async () => {
            try {
              setSaving(true);

              await updateDoc(doc(db, "users", selectedUser.id), {
                name: editName.trim(),
                phone: editPhone.trim(),
                role: editRole,
                updatedAt: serverTimestamp(),
              });

              setUsers((previous) =>
                previous.map((user) =>
                  user.id === selectedUser.id
                    ? {
                        ...user,
                        name: editName.trim(),
                        phone: editPhone.trim(),
                        role: editRole,
                      }
                    : user,
                ),
              );

              setEditVisible(false);
              setSelectedUser(null);
              Alert.alert("Success", "User profile updated successfully.");
            } catch (error: any) {
              console.log("Update user error:", error);
              Alert.alert(
                "Update Failed",
                error?.message ||
                  "Unable to update this user. Check Firestore rules.",
              );
            } finally {
              setSaving(false);
            }
          },
        },
      ],
    );
  };

  const StatCard = ({
    title,
    value,
    icon,
    color,
    bg,
  }: {
    title: string;
    value: number;
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    bg: string;
  }) => (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={21} color={color} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statTitle}>{title}</Text>
    </View>
  );

  const renderUser = ({ item }: { item: UserItem }) => {
    const roleStyle = getRoleStyle(item.role);
    const initial = item.name.trim().charAt(0).toUpperCase() || "?";

    return (
      <View style={styles.userCard}>
        <View style={styles.userCardTop}>
          <View style={[styles.avatar, { backgroundColor: roleStyle.bg }]}>
            <Text style={[styles.avatarText, { color: roleStyle.color }]}>
              {initial}
            </Text>
          </View>

          <View style={styles.userInfo}>
            <Text style={styles.userName} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.userEmail} numberOfLines={1}>
              {item.email || "Email not available"}
            </Text>
          </View>

          <View style={[styles.roleBadge, { backgroundColor: roleStyle.bg }]}>
            <Ionicons name={roleStyle.icon} size={12} color={roleStyle.color} />
            <Text style={[styles.roleBadgeText, { color: roleStyle.color }]}>
              {item.role.replace("_", " ")}
            </Text>
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.userCardBottom}>
          <View style={styles.phoneInfo}>
            <View style={styles.phoneIcon}>
              <Ionicons name="call-outline" size={14} color={C.muted} />
            </View>
            <Text style={styles.phoneText} numberOfLines={1}>
              {item.phone || "Phone not available"}
            </Text>
          </View>

          <View style={styles.cardActions}>
            <Pressable
              style={styles.viewButton}
              onPress={() => openDetails(item)}
            >
              <Ionicons name="eye-outline" size={16} color={C.primary} />
              <Text style={styles.viewButtonText}>View</Text>
            </Pressable>

            <Pressable style={styles.editButton} onPress={() => openEdit(item)}>
              <Ionicons name="create-outline" size={16} color="#FFFFFF" />
              <Text style={styles.editButtonText}>Edit</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <View style={styles.loadingIcon}>
          <Ionicons name="people" size={30} color={C.primary} />
        </View>
        <ActivityIndicator size="large" color={C.primary} />
        <Text style={styles.loadingText}>Loading user management...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.primaryDark} />

      <FlatList
        data={filteredUsers}
        keyExtractor={(item) => item.id}
        renderItem={renderUser}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshUsers}
            colors={[C.primary]}
          />
        }
        ListHeaderComponent={
          <>
            {/* TOP BLUE HEADER */}
            <View style={styles.hero}>
              <View style={styles.heroTop}>
                <Pressable
                  style={styles.backButton}
                  onPress={() => router.replace("/admin-dashboard")}
                >
                  <Ionicons name="arrow-back" size={21} color="#FFFFFF" />
                </Pressable>

                <View style={styles.heroBrand}>
                  <View style={styles.brandIcon}>
                    <Ionicons
                      name="shield-checkmark"
                      size={19}
                      color="#FFFFFF"
                    />
                  </View>
                  <View>
                    <Text style={styles.brandName}>SafeRide</Text>
                    <Text style={styles.brandSub}>ADMIN PANEL</Text>
                  </View>
                </View>

                <Pressable style={styles.refreshButton} onPress={refreshUsers}>
                  <Ionicons name="refresh-outline" size={21} color="#FFFFFF" />
                </Pressable>
              </View>

              <View style={styles.heroContent}>
                <View style={styles.heroTextArea}>
                  <Text style={styles.heroEyebrow}>ADMINISTRATION</Text>
                  <Text style={styles.heroTitle}>Users{"\n"}Management</Text>
                  <Text style={styles.heroDescription}>
                    Manage all registered users from one place.
                  </Text>
                </View>

                <View style={styles.heroGraphic}>
                  <Ionicons name="people" size={49} color="#FFFFFF" />
                  <View style={styles.heroGraphicSmall}>
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  </View>
                </View>
              </View>

              <View style={styles.heroDecorationOne} />
              <View style={styles.heroDecorationTwo} />

              <View style={styles.totalUsersCard}>
                <View style={styles.totalUsersIcon}>
                  <Ionicons name="people" size={22} color={C.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.totalUsersLabel}>
                    TOTAL REGISTERED USERS
                  </Text>
                  <Text style={styles.totalUsersNumber}>{counts.all}</Text>
                </View>
                <View style={styles.registeredBadge}>
                  <View style={styles.registeredDot} />
                  <Text style={styles.registeredText}>REGISTERED</Text>
                </View>
              </View>
            </View>

            {/* PAGE CONTENT */}
            <View style={styles.content}>
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={styles.sectionTitle}>User Overview</Text>
                  <Text style={styles.sectionSubtitle}>
                    Category-wise user statistics
                  </Text>
                </View>
                <View style={styles.overviewIcon}>
                  <Ionicons name="stats-chart" size={18} color={C.primary} />
                </View>
              </View>

              <View style={styles.statsGrid}>
                <StatCard
                  title="Administrators"
                  value={counts.admin}
                  icon="shield-checkmark"
                  color={C.purple}
                  bg="#F0EAFE"
                />
                <StatCard
                  title="Drivers"
                  value={counts.driver}
                  icon="car-sport"
                  color={C.primary}
                  bg="#E7F0FF"
                />
                <StatCard
                  title="Parents"
                  value={counts.parent}
                  icon="people"
                  color={C.green}
                  bg="#E4F8EF"
                />
              </View>

              {/* SEARCH */}
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={styles.sectionTitle}>Find Users</Text>
                  <Text style={styles.sectionSubtitle}>
                    Search by name, email or phone
                  </Text>
                </View>
              </View>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={21} color={C.muted} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search users..."
                  placeholderTextColor={C.muted}
                  value={search}
                  onChangeText={setSearch}
                  autoCapitalize="none"
                  returnKeyType="search"
                />
                {search.length > 0 && (
                  <Pressable onPress={() => setSearch("")}>
                    <Ionicons name="close-circle" size={19} color={C.muted} />
                  </Pressable>
                )}
              </View>

              {/* FILTERS */}
              <View style={styles.filterHeading}>
                <Text style={styles.sectionTitle}>Filter by Role</Text>
                <Text style={styles.filterCount}>
                  {filteredUsers.length} found
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterList}
              >
                {ROLE_FILTERS.map((role) => {
                  const active = selectedRole === role;
                  const count = counts[role as keyof typeof counts];

                  return (
                    <Pressable
                      key={role}
                      onPress={() => setSelectedRole(role)}
                      style={[
                        styles.filterChip,
                        active && styles.activeFilterChip,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterChipText,
                          active && styles.activeFilterText,
                        ]}
                      >
                        {role === "all"
                          ? "All Users"
                          : role.charAt(0).toUpperCase() + role.slice(1)}
                      </Text>
                      <View
                        style={[
                          styles.filterCountBubble,
                          active && styles.activeFilterCountBubble,
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterCountBubbleText,
                            active && styles.activeFilterText,
                          ]}
                        >
                          {count}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* USER LIST TITLE */}
              <View style={styles.userListHeading}>
                <View>
                  <Text style={styles.sectionTitle}>Registered Users</Text>
                  <Text style={styles.sectionSubtitle}>
                    View and manage user accounts
                  </Text>
                </View>
                <View style={styles.listIcon}>
                  <Ionicons name="people-outline" size={19} color={C.primary} />
                </View>
              </View>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Ionicons name="people-outline" size={35} color={C.muted} />
            </View>
            <Text style={styles.emptyTitle}>No Users Found</Text>
            <Text style={styles.emptyDescription}>
              Try another search term or change the selected role filter.
            </Text>
            <Pressable
              style={styles.resetButton}
              onPress={() => {
                setSearch("");
                setSelectedRole("all");
              }}
            >
              <Text style={styles.resetButtonText}>Reset Filters</Text>
            </Pressable>
          </View>
        }
        ListFooterComponent={
          <View style={styles.footer}>
            <View style={styles.footerDivider} />
            <Ionicons name="shield-checkmark" size={19} color={C.primary} />
            <Text style={styles.footerTitle}>SafeRide Administration</Text>
            <Text style={styles.footerSubtitle}>
              Secure school transport management
            </Text>
          </View>
        }
      />

      {/* USER DETAILS MODAL */}
      <Modal
        visible={detailsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setDetailsVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>User Details</Text>
                <Text style={styles.modalSubtitle}>Account information</Text>
              </View>
              <Pressable
                style={styles.modalClose}
                onPress={() => setDetailsVisible(false)}
              >
                <Ionicons name="close" size={21} color={C.dark} />
              </Pressable>
            </View>

            {selectedUser && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.detailProfile}>
                  <View style={styles.detailAvatar}>
                    <Text style={styles.detailAvatarText}>
                      {selectedUser.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <Text style={styles.detailName}>{selectedUser.name}</Text>
                  <Text style={styles.detailEmail}>
                    {selectedUser.email || "Email not available"}
                  </Text>
                  <View
                    style={[
                      styles.detailRoleBadge,
                      { backgroundColor: getRoleStyle(selectedUser.role).bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.detailRoleText,
                        { color: getRoleStyle(selectedUser.role).color },
                      ]}
                    >
                      {selectedUser.role.replace("_", " ").toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailInfoCard}>
                  <DetailRow
                    icon="person-outline"
                    label="Full Name"
                    value={selectedUser.name}
                  />
                  <DetailRow
                    icon="mail-outline"
                    label="Email Address"
                    value={selectedUser.email || "Not available"}
                  />
                  <DetailRow
                    icon="call-outline"
                    label="Phone Number"
                    value={selectedUser.phone || "Not available"}
                  />
                  <DetailRow
                    icon="shield-outline"
                    label="Account Role"
                    value={selectedUser.role}
                  />
                  <DetailRow
                    icon="finger-print-outline"
                    label="User ID"
                    value={selectedUser.id}
                  />
                </View>

                <Pressable
                  style={styles.modalPrimaryButton}
                  onPress={() => {
                    setDetailsVisible(false);
                    openEdit(selectedUser);
                  }}
                >
                  <Ionicons name="create-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.modalPrimaryText}>Edit User Profile</Text>
                </Pressable>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* EDIT USER MODAL */}
      <Modal
        visible={editVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Edit User</Text>
                <Text style={styles.modalSubtitle}>
                  Update user profile information
                </Text>
              </View>
              <Pressable
                style={styles.modalClose}
                onPress={() => setEditVisible(false)}
              >
                <Ionicons name="close" size={21} color={C.dark} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Full Name</Text>
              <View style={styles.inputBox}>
                <Ionicons name="person-outline" size={18} color={C.muted} />
                <TextInput
                  style={styles.input}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Enter full name"
                  placeholderTextColor={C.muted}
                />
              </View>

              <Text style={styles.inputLabel}>Phone Number</Text>
              <View style={styles.inputBox}>
                <Ionicons name="call-outline" size={18} color={C.muted} />
                <TextInput
                  style={styles.input}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  placeholder="Enter phone number"
                  placeholderTextColor={C.muted}
                  keyboardType="phone-pad"
                />
              </View>

              <Text style={styles.inputLabel}>Email Address</Text>
              <View style={[styles.inputBox, styles.disabledInputBox]}>
                <Ionicons name="mail-outline" size={18} color={C.muted} />
                <TextInput
                  style={styles.input}
                  value={selectedUser?.email || ""}
                  editable={false}
                />
              </View>
              <Text style={styles.helperText}>
                Email is read-only on this screen.
              </Text>

              <Text style={styles.inputLabel}>Select User Role</Text>
              <View style={styles.roleOptions}>
                {["parent", "driver", "admin"].map((role) => {
                  const active = editRole === role;
                  const roleStyle = getRoleStyle(role);

                  return (
                    <Pressable
                      key={role}
                      onPress={() => setEditRole(role)}
                      style={[
                        styles.roleOption,
                        active && styles.selectedRoleOption,
                      ]}
                    >
                      <View
                        style={[
                          styles.roleOptionIcon,
                          { backgroundColor: roleStyle.bg },
                        ]}
                      >
                        <Ionicons
                          name={roleStyle.icon}
                          size={17}
                          color={roleStyle.color}
                        />
                      </View>
                      <Text
                        style={[
                          styles.roleOptionText,
                          active && styles.selectedRoleOptionText,
                        ]}
                      >
                        {role.charAt(0).toUpperCase() + role.slice(1)}
                      </Text>
                      <View style={{ flex: 1 }} />
                      {active && (
                        <Ionicons
                          name="checkmark-circle"
                          size={20}
                          color={C.primary}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                style={[styles.saveButton, saving && { opacity: 0.6 }]}
                onPress={saveUser}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="save-outline" size={19} color="#FFFFFF" />
                    <Text style={styles.saveButtonText}>Save Changes</Text>
                  </>
                )}
              </Pressable>

              <Pressable
                style={styles.cancelButton}
                onPress={() => setEditVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailRowIcon}>
        <Ionicons name={icon} size={17} color={C.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue} selectable>
          {value}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  listContent: {
    paddingBottom: 25,
    flexGrow: 1,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: C.background,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingIcon: {
    width: 65,
    height: 65,
    borderRadius: 20,
    backgroundColor: "#E8F1FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  loadingText: {
    color: C.muted,
    fontSize: 13,
    marginTop: 12,
    fontWeight: "600",
  },

  // HERO
  hero: {
    backgroundColor: C.primaryDark,
    paddingHorizontal: 19,
    paddingTop: 12,
    paddingBottom: 65,
    overflow: "visible",
    position: "relative",
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 2,
  },
  backButton: {
    width: 41,
    height: 41,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroBrand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flex: 1,
    marginLeft: 13,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.19)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandName: {
    fontSize: 17,
    color: "#FFFFFF",
    fontWeight: "900",
  },
  brandSub: {
    color: "#C6D9FF",
    fontSize: 8,
    letterSpacing: 1.7,
    fontWeight: "800",
    marginTop: 2,
  },
  refreshButton: {
    width: 41,
    height: 41,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 27,
    zIndex: 2,
  },
  heroTextArea: {
    flex: 1,
  },
  heroEyebrow: {
    fontSize: 10,
    color: "#BBD3FF",
    fontWeight: "900",
    letterSpacing: 2,
  },
  heroTitle: {
    fontSize: 31,
    lineHeight: 36,
    color: "#FFFFFF",
    fontWeight: "900",
    marginTop: 8,
  },
  heroDescription: {
    color: "#D6E4FF",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 9,
    maxWidth: 220,
  },
  heroGraphic: {
    width: 90,
    height: 90,
    borderRadius: 25,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  heroGraphicSmall: {
    position: "absolute",
    right: -5,
    bottom: -5,
    width: 31,
    height: 31,
    borderRadius: 11,
    backgroundColor: C.green,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: C.primaryDark,
  },
  heroDecorationOne: {
    position: "absolute",
    width: 190,
    height: 190,
    borderRadius: 100,
    right: -60,
    top: -80,
    backgroundColor: "rgba(255,255,255,0.055)",
  },
  heroDecorationTwo: {
    position: "absolute",
    width: 130,
    height: 130,
    borderRadius: 70,
    right: 90,
    bottom: -80,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  totalUsersCard: {
    position: "absolute",
    left: 18,
    right: 18,
    bottom: -42,
    backgroundColor: C.white,
    borderRadius: 15,
    minHeight: 83,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    gap: 12,
    elevation: 5,
    shadowColor: "#172B4D",
    shadowOpacity: 0.1,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    zIndex: 5,
  },
  totalUsersIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: "#E8F1FF",
    alignItems: "center",
    justifyContent: "center",
  },
  totalUsersLabel: {
    color: C.muted,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.7,
  },
  totalUsersNumber: {
    fontSize: 25,
    color: C.dark,
    fontWeight: "900",
    marginTop: 2,
  },
  registeredBadge: {
    backgroundColor: "#E4F8EF",
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  registeredDot: {
    width: 6,
    height: 6,
    borderRadius: 5,
    backgroundColor: C.green,
  },
  registeredText: {
    color: C.green,
    fontSize: 8,
    fontWeight: "900",
  },

  // CONTENT
  content: {
    paddingHorizontal: 17,
    paddingTop: 61,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 13,
  },
  sectionTitle: {
    color: C.dark,
    fontSize: 16,
    fontWeight: "900",
  },
  sectionSubtitle: {
    color: C.muted,
    fontSize: 10,
    marginTop: 4,
  },
  overviewIcon: {
    width: 37,
    height: 37,
    borderRadius: 11,
    backgroundColor: "#E8F1FF",
    alignItems: "center",
    justifyContent: "center",
  },

  // STATISTICS
  statsGrid: {
    flexDirection: "row",
    gap: 9,
    marginBottom: 25,
  },
  statCard: {
    flex: 1,
    backgroundColor: C.white,
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: C.border,
    minHeight: 112,
  },
  statIcon: {
    width: 35,
    height: 35,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 9,
  },
  statValue: {
    color: C.dark,
    fontSize: 22,
    fontWeight: "900",
  },
  statTitle: {
    color: C.muted,
    fontSize: 9,
    fontWeight: "700",
    marginTop: 3,
  },

  // SEARCH
  searchBox: {
    height: 51,
    backgroundColor: C.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 23,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: C.dark,
  },

  // FILTERS
  filterHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  filterCount: {
    color: C.primary,
    fontSize: 11,
    fontWeight: "800",
  },
  filterList: {
    gap: 8,
    paddingBottom: 22,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: C.white,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.border,
  },
  activeFilterChip: {
    backgroundColor: C.primary,
    borderColor: C.primary,
  },
  filterChipText: {
    color: C.text,
    fontSize: 11,
    fontWeight: "700",
  },
  activeFilterText: {
    color: "#FFFFFF",
  },
  filterCountBubble: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 6,
    backgroundColor: "#EEF1F6",
    alignItems: "center",
    justifyContent: "center",
  },
  activeFilterCountBubble: {
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  filterCountBubbleText: {
    color: C.text,
    fontSize: 9,
    fontWeight: "900",
  },
  userListHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 13,
  },
  listIcon: {
    width: 37,
    height: 37,
    borderRadius: 11,
    backgroundColor: "#E8F1FF",
    alignItems: "center",
    justifyContent: "center",
  },

  // USER CARD
  userCard: {
    backgroundColor: C.white,
    marginHorizontal: 17,
    marginBottom: 11,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    elevation: 1,
  },
  userCardTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontSize: 20,
    fontWeight: "900",
  },
  userInfo: {
    flex: 1,
    marginLeft: 11,
    marginRight: 5,
  },
  userName: {
    color: C.dark,
    fontSize: 13,
    fontWeight: "900",
  },
  userEmail: {
    color: C.muted,
    fontSize: 10,
    marginTop: 5,
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 7,
  },
  roleBadgeText: {
    fontSize: 9,
    fontWeight: "900",
    textTransform: "capitalize",
  },
  cardDivider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 12,
  },
  userCardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  phoneInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 5,
  },
  phoneIcon: {
    width: 25,
    height: 25,
    borderRadius: 7,
    backgroundColor: "#F2F5FA",
    alignItems: "center",
    justifyContent: "center",
  },
  phoneText: {
    color: C.muted,
    fontSize: 10,
    marginLeft: 6,
    flex: 1,
  },
  cardActions: {
    flexDirection: "row",
    gap: 7,
  },
  viewButton: {
    backgroundColor: "#EDF4FF",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  viewButtonText: {
    color: C.primary,
    fontSize: 10,
    fontWeight: "800",
  },
  editButton: {
    backgroundColor: C.primary,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  editButtonText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },

  // EMPTY STATE
  emptyContainer: {
    alignItems: "center",
    paddingHorizontal: 30,
    paddingTop: 38,
    paddingBottom: 45,
  },
  emptyIcon: {
    width: 75,
    height: 75,
    borderRadius: 23,
    backgroundColor: "#E9EEF6",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    color: C.dark,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 15,
  },
  emptyDescription: {
    color: C.muted,
    fontSize: 11,
    textAlign: "center",
    lineHeight: 18,
    marginTop: 6,
  },
  resetButton: {
    backgroundColor: C.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 9,
    marginTop: 17,
  },
  resetButtonText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },

  // FOOTER
  footer: {
    alignItems: "center",
    paddingHorizontal: 17,
    paddingTop: 13,
    paddingBottom: 15,
  },
  footerDivider: {
    width: "100%",
    height: 1,
    backgroundColor: C.border,
    marginBottom: 19,
  },
  footerTitle: {
    color: C.dark,
    fontSize: 12,
    fontWeight: "900",
    marginTop: 7,
  },
  footerSubtitle: {
    color: C.muted,
    fontSize: 10,
    marginTop: 4,
  },

  // MODALS
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(12,28,50,0.55)",
    justifyContent: "center",
    padding: 17,
  },
  modalCard: {
    backgroundColor: C.white,
    borderRadius: 19,
    padding: 19,
    maxHeight: "90%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 19,
  },
  modalTitle: {
    fontSize: 19,
    color: C.dark,
    fontWeight: "900",
  },
  modalSubtitle: {
    fontSize: 10,
    color: C.muted,
    marginTop: 4,
  },
  modalClose: {
    width: 35,
    height: 35,
    borderRadius: 10,
    backgroundColor: "#F0F3F8",
    alignItems: "center",
    justifyContent: "center",
  },

  // DETAILS
  detailProfile: {
    alignItems: "center",
    paddingVertical: 9,
  },
  detailAvatar: {
    width: 70,
    height: 70,
    borderRadius: 22,
    backgroundColor: "#E8F1FF",
    alignItems: "center",
    justifyContent: "center",
  },
  detailAvatarText: {
    fontSize: 29,
    fontWeight: "900",
    color: C.primary,
  },
  detailName: {
    color: C.dark,
    fontSize: 18,
    fontWeight: "900",
    marginTop: 11,
  },
  detailEmail: {
    color: C.muted,
    fontSize: 11,
    marginTop: 5,
  },
  detailRoleBadge: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 7,
  },
  detailRoleText: {
    fontSize: 9,
    fontWeight: "900",
  },
  detailInfoCard: {
    backgroundColor: "#F7F9FD",
    paddingHorizontal: 13,
    borderRadius: 12,
    marginTop: 17,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    gap: 11,
  },
  detailRowIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: "#E8F1FF",
    alignItems: "center",
    justifyContent: "center",
  },
  detailLabel: {
    color: C.muted,
    fontSize: 9,
    marginBottom: 4,
  },
  detailValue: {
    color: C.dark,
    fontSize: 11,
    fontWeight: "700",
  },
  modalPrimaryButton: {
    height: 47,
    borderRadius: 10,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 17,
  },
  modalPrimaryText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },

  // EDIT FORM
  inputLabel: {
    fontSize: 11,
    color: C.dark,
    fontWeight: "800",
    marginTop: 13,
    marginBottom: 7,
  },
  inputBox: {
    height: 47,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: C.white,
  },
  input: {
    flex: 1,
    color: C.dark,
    fontSize: 12,
  },
  disabledInputBox: {
    backgroundColor: "#F1F3F7",
  },
  helperText: {
    fontSize: 9,
    color: C.muted,
    marginTop: 5,
  },
  roleOptions: {
    gap: 8,
  },
  roleOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    gap: 10,
  },
  selectedRoleOption: {
    borderColor: C.primary,
    backgroundColor: "#F0F5FF",
  },
  roleOptionIcon: {
    width: 33,
    height: 33,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  roleOptionText: {
    fontSize: 12,
    color: C.text,
    fontWeight: "700",
  },
  selectedRoleOptionText: {
    color: C.primary,
    fontWeight: "900",
  },
  saveButton: {
    height: 49,
    backgroundColor: C.primary,
    borderRadius: 10,
    marginTop: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },
  cancelButton: {
    height: 43,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 5,
  },
  cancelButtonText: {
    color: C.muted,
    fontSize: 12,
    fontWeight: "800",
  },
});
