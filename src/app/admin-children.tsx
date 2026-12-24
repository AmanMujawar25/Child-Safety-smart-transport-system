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

type Child = {
  id: string;
  childName?: string;
  childClass?: string;
  class?: string;
  grade?: string;
  schoolName?: string;
  pickupAddress?: string;
  dropAddress?: string;
  parentId?: string;
  [key: string]: any;
};

const COLORS = {
  primary: "#246BFD",
  dark: "#172B4D",
  background: "#F4F7FC",
  white: "#FFFFFF",
  text: "#243247",
  muted: "#8290A5",
  border: "#E8EDF5",
  green: "#16A36A",
  lightBlue: "#EAF1FF",
};

export default function AdminChildren() {
  const [children, setChildren] = useState<Child[]>([]);
  const [parents, setParents] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedChild, setSelectedChild] = useState<Child | null>(null);
  const [adminName, setAdminName] = useState("Administrator");

  useEffect(() => {
    let unsubscribeChildren: (() => void) | undefined;
    let unsubscribeAuth: (() => void) | undefined;

    unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace("/login");
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, "users", user.uid));

        if (!adminSnap.exists()) {
          Alert.alert("Access denied", "Admin profile not found.");
          router.replace("/login");
          return;
        }

        const adminData = adminSnap.data();

        if (String(adminData.role || "").toLowerCase() !== "admin") {
          Alert.alert("Access denied", "Only admins can access this page.");
          router.replace("/login");
          return;
        }

        setAdminName(
          adminData.name || adminData.displayName || "Administrator",
        );

        unsubscribeChildren = onSnapshot(
          collection(db, "children"),
          (snapshot) => {
            const list = snapshot.docs.map((item) => ({
              id: item.id,
              ...item.data(),
            })) as Child[];

            list.sort((a, b) =>
              String(a.childName || "").localeCompare(
                String(b.childName || ""),
              ),
            );

            setChildren(list);
            setLoading(false);
            setRefreshing(false);

            const parentIds = [
              ...new Set(
                list
                  .map((child) => child.parentId)
                  .filter((id): id is string => Boolean(id)),
              ),
            ];

            parentIds.forEach(async (parentId) => {
              try {
                const parentSnap = await getDoc(doc(db, "users", parentId));

                if (parentSnap.exists()) {
                  setParents((prev) => ({
                    ...prev,
                    [parentId]: parentSnap.data(),
                  }));
                }
              } catch (error) {
                console.log("Parent fetch error:", error);
              }
            });
          },
          (error) => {
            console.log("Children listener error:", error);
            setLoading(false);
            setRefreshing(false);
            Alert.alert(
              "Error",
              "Unable to load children. Please check Firestore permissions.",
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
      unsubscribeAuth?.();
      unsubscribeChildren?.();
    };
  }, []);

  const filteredChildren = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return children;

    return children.filter((child) => {
      const parent = child.parentId ? parents[child.parentId] : {};

      const values = [
        child.childName,
        child.childClass,
        child.class,
        child.grade,
        child.schoolName,
        child.pickupAddress,
        child.dropAddress,
        parent?.name,
        parent?.displayName,
        parent?.email,
      ];

      return values.some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      );
    });
  }, [children, search, parents]);

  const onRefresh = () => {
    setRefreshing(true);
    // Firestore onSnapshot already keeps the list updated.
    setTimeout(() => setRefreshing(false), 700);
  };

  const getClass = (child: Child) =>
    child.childClass || child.class || child.grade || "Not specified";

  const getParent = (child: Child) => {
    if (!child.parentId) return null;
    return parents[child.parentId] || null;
  };

  const renderChild = ({ item }: { item: Child }) => {
    const parent = getParent(item);

    return (
      <TouchableOpacity
        style={styles.childCard}
        activeOpacity={0.85}
        onPress={() => setSelectedChild(item)}
      >
        <View style={styles.cardTop}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={23} color={COLORS.primary} />
          </View>

          <View style={styles.childMain}>
            <Text style={styles.childName} numberOfLines={1}>
              {item.childName || "Unnamed Child"}
            </Text>
            <Text style={styles.childClass}>Class {getClass(item)}</Text>
          </View>

          <View style={styles.viewButton}>
            <Ionicons name="chevron-forward" size={20} color={COLORS.primary} />
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.infoRow}>
          <Ionicons name="school-outline" size={17} color={COLORS.muted} />
          <Text style={styles.infoText} numberOfLines={1}>
            {item.schoolName || "School not specified"}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Ionicons name="location-outline" size={17} color={COLORS.muted} />
          <Text style={styles.infoText} numberOfLines={2}>
            {item.pickupAddress || "Pickup address not specified"}
          </Text>
        </View>

        <View style={styles.cardBottom}>
          <View style={styles.parentTag}>
            <Ionicons name="people-outline" size={14} color={COLORS.green} />
            <Text style={styles.parentTagText}>
              {parent
                ? parent.name || parent.displayName || "Parent linked"
                : item.parentId
                  ? "Loading parent..."
                  : "No parent linked"}
            </Text>
          </View>

          <Text style={styles.viewDetails}>View details</Text>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.white} />
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading children...</Text>
      </SafeAreaView>
    );
  }

  const selectedParent = selectedChild ? getParent(selectedChild) : null;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.white} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.dark} />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>Children Management</Text>
          <Text style={styles.headerSubtitle}>SafeRide School Transport</Text>
        </View>

        <View style={styles.adminIcon}>
          <Ionicons name="shield-checkmark" size={21} color={COLORS.primary} />
        </View>
      </View>

      <FlatList
        data={filteredChildren}
        keyExtractor={(item) => item.id}
        renderItem={renderChild}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
          />
        }
        ListHeaderComponent={
          <>
            <View style={styles.welcomeSection}>
              <Text style={styles.welcomeTitle}>Children Directory</Text>
              <Text style={styles.welcomeSubtitle}>
                Manage and view registered students.
              </Text>
            </View>

            {/* Statistics */}
            <View style={styles.statsCard}>
              <View style={styles.statsIcon}>
                <Ionicons name="people" size={25} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.statsLabel}>Total Registered Children</Text>
                <Text style={styles.statsNumber}>{children.length}</Text>
              </View>
              <View style={styles.statsBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={14}
                  color={COLORS.green}
                />
                <Text style={styles.statsBadgeText}>Live data</Text>
              </View>
            </View>

            {/* Search */}
            <View style={styles.searchContainer}>
              <Ionicons name="search-outline" size={20} color={COLORS.muted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search child, class, school or parent..."
                placeholderTextColor={COLORS.muted}
                value={search}
                onChangeText={setSearch}
              />
              {search.length > 0 && (
                <TouchableOpacity onPress={() => setSearch("")}>
                  <Ionicons
                    name="close-circle"
                    size={19}
                    color={COLORS.muted}
                  />
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Registered Students</Text>
              <Text style={styles.resultCount}>
                {filteredChildren.length} found
              </Text>
            </View>
          </>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="people-outline"
                size={38}
                color={COLORS.primary}
              />
            </View>
            <Text style={styles.emptyTitle}>
              {search ? "No matching children" : "No children registered"}
            </Text>
            <Text style={styles.emptySubtitle}>
              {search
                ? "Try searching with another name or school."
                : "Registered children will appear here."}
            </Text>
          </View>
        }
      />

      {/* Child Details Modal */}
      <Modal
        visible={!!selectedChild}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedChild(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Child Details</Text>
              <TouchableOpacity
                style={styles.modalClose}
                onPress={() => setSelectedChild(null)}
              >
                <Ionicons name="close" size={22} color={COLORS.dark} />
              </TouchableOpacity>
            </View>

            {selectedChild && (
              <>
                <View style={styles.modalProfile}>
                  <View style={styles.modalAvatar}>
                    <Ionicons name="person" size={30} color={COLORS.primary} />
                  </View>
                  <Text style={styles.modalChildName}>
                    {selectedChild.childName || "Unnamed Child"}
                  </Text>
                  <Text style={styles.modalClass}>
                    Class {getClass(selectedChild)}
                  </Text>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons
                    name="school-outline"
                    size={19}
                    color={COLORS.primary}
                  />
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>School Name</Text>
                    <Text style={styles.detailValue}>
                      {selectedChild.schoolName || "Not specified"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons
                    name="location-outline"
                    size={19}
                    color={COLORS.primary}
                  />
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>Pickup Address</Text>
                    <Text style={styles.detailValue}>
                      {selectedChild.pickupAddress || "Not specified"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons
                    name="navigate-outline"
                    size={19}
                    color={COLORS.primary}
                  />
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>Drop Address</Text>
                    <Text style={styles.detailValue}>
                      {selectedChild.dropAddress || "Not specified"}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons
                    name="people-outline"
                    size={19}
                    color={COLORS.primary}
                  />
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>Parent Name</Text>
                    <Text style={styles.detailValue}>
                      {selectedParent?.name ||
                        selectedParent?.displayName ||
                        (selectedChild.parentId
                          ? "Parent information unavailable"
                          : "Not linked")}
                    </Text>
                  </View>
                </View>

                <View style={styles.detailItem}>
                  <Ionicons
                    name="mail-outline"
                    size={19}
                    color={COLORS.primary}
                  />
                  <View style={styles.detailTextContainer}>
                    <Text style={styles.detailLabel}>Parent Email</Text>
                    <Text style={styles.detailValue}>
                      {selectedParent?.email || "Not available"}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.doneButton}
                  onPress={() => setSelectedChild(null)}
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
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.white,
  },
  loadingText: {
    marginTop: 12,
    color: COLORS.muted,
    fontSize: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.white,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.background,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitleContainer: {
    flex: 1,
    marginLeft: 12,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.dark,
  },
  headerSubtitle: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 3,
  },
  adminIcon: {
    width: 40,
    height: 40,
    backgroundColor: COLORS.lightBlue,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 35,
  },
  welcomeSection: {
    marginTop: 23,
    marginBottom: 17,
  },
  welcomeTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.dark,
  },
  welcomeSubtitle: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 5,
  },
  statsCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 17,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statsIcon: {
    width: 48,
    height: 48,
    borderRadius: 13,
    backgroundColor: COLORS.lightBlue,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 13,
  },
  statsLabel: {
    fontSize: 12,
    color: COLORS.muted,
  },
  statsNumber: {
    fontSize: 25,
    fontWeight: "800",
    color: COLORS.dark,
    marginTop: 3,
  },
  statsBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E8F8F0",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
  },
  statsBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: COLORS.green,
    marginLeft: 4,
  },
  searchContainer: {
    height: 51,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    color: COLORS.text,
    fontSize: 13,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 24,
    marginBottom: 13,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.dark,
  },
  resultCount: {
    fontSize: 12,
    color: COLORS.muted,
  },
  childCard: {
    backgroundColor: COLORS.white,
    borderRadius: 15,
    padding: 15,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 45,
    height: 45,
    borderRadius: 12,
    backgroundColor: COLORS.lightBlue,
    justifyContent: "center",
    alignItems: "center",
  },
  childMain: {
    flex: 1,
    marginLeft: 12,
  },
  childName: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.dark,
  },
  childClass: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 4,
  },
  viewButton: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: COLORS.lightBlue,
    alignItems: "center",
    justifyContent: "center",
  },
  cardDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 13,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.text,
    marginLeft: 9,
  },
  cardBottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 5,
  },
  parentTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E8F8F0",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    maxWidth: "70%",
  },
  parentTagText: {
    color: COLORS.green,
    fontSize: 10,
    fontWeight: "700",
    marginLeft: 5,
  },
  viewDetails: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: "700",
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 45,
  },
  emptyIcon: {
    width: 75,
    height: 75,
    borderRadius: 20,
    backgroundColor: COLORS.lightBlue,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.dark,
    marginTop: 15,
  },
  emptySubtitle: {
    fontSize: 12,
    color: COLORS.muted,
    textAlign: "center",
    marginTop: 7,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(12, 25, 48, 0.55)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: COLORS.white,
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
    color: COLORS.dark,
  },
  modalClose: {
    width: 35,
    height: 35,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    justifyContent: "center",
    alignItems: "center",
  },
  modalProfile: {
    alignItems: "center",
    marginBottom: 22,
  },
  modalAvatar: {
    width: 65,
    height: 65,
    borderRadius: 18,
    backgroundColor: COLORS.lightBlue,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  modalChildName: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.dark,
  },
  modalClass: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 5,
  },
  detailItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  detailTextContainer: {
    flex: 1,
    marginLeft: 12,
  },
  detailLabel: {
    fontSize: 11,
    color: COLORS.muted,
    marginBottom: 5,
  },
  detailValue: {
    fontSize: 13,
    color: COLORS.dark,
    fontWeight: "600",
  },
  doneButton: {
    height: 49,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  doneButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "800",
  },
});
