import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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

export default function ParentDashboard() {
  const [name, setName] = useState("");
  const [className, setClassName] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropAddress, setDropAddress] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function handleSave() {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      Alert.alert("Login Required", "Please log in again.");
      router.replace("/login");
      return;
    }

    if (
      !name.trim() ||
      !className.trim() ||
      !schoolName.trim() ||
      !pickupAddress.trim() ||
      !dropAddress.trim()
    ) {
      Alert.alert("Missing Details", "Please fill in all five fields.");
      return;
    }

    if (isSaving) return;

    setIsSaving(true);

    try {
      await addDoc(collection(db, "children"), {
        parentId: currentUser.uid,
        childName: name.trim(),
        childClass: className.trim(),
        schoolName: schoolName.trim(),
        pickupAddress: pickupAddress.trim(),
        dropAddress: dropAddress.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      Alert.alert("Success", "Child details saved successfully.", [
        {
          text: "Continue",
          onPress: () => router.replace("/parent-dashboard"),
        },
      ]);
    } catch (error: any) {
      console.error("Save child details error:", error);
      Alert.alert(
        "Unable to Save",
        error?.message || "Please check your Firebase settings and try again.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function renderInput(
    label: string,
    placeholder: string,
    value: string,
    setValue: (value: string) => void,
    icon: React.ComponentProps<typeof Ionicons>["name"],
    multiline = false,
  ) {
    return (
      <View style={styles.field} key={label}>
        <Text style={styles.label}>{label}</Text>

        <View
          style={[
            styles.inputContainer,
            multiline && styles.multilineContainer,
          ]}
        >
          <Ionicons
            name={icon}
            size={20}
            color="#64809B"
            style={styles.inputIcon}
          />

          <TextInput
            style={[styles.input, multiline && styles.multilineInput]}
            placeholder={placeholder}
            placeholderTextColor="#94A3B8"
            value={value}
            onChangeText={setValue}
            multiline={multiline}
            textAlignVertical={multiline ? "top" : "center"}
            autoCapitalize="words"
            editable={!isSaving}
          />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar backgroundColor="#F4F8FC" barStyle="dark-content" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.topBar}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.replace("/parent-dashboard")}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={22} color="#173B68" />
          </TouchableOpacity>

          <View style={styles.brandContainer}>
            <LinearGradient colors={["#2878F0", "#1654C0"]} style={styles.logo}>
              <Ionicons name="shield-checkmark" size={23} color="#FFFFFF" />
            </LinearGradient>

            <View>
              <Text style={styles.brand}>SafeRide</Text>
              <Text style={styles.brandSubtitle}>SMART SCHOOL TRANSPORT</Text>
            </View>
          </View>
        </View>

        {/* Hero */}
        <LinearGradient
          colors={["#174C9B", "#267BE8", "#25A8B8"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroCircleOne} />
          <View style={styles.heroCircleTwo} />

          <View style={styles.heroIcon}>
            <Ionicons name="person-add-outline" size={27} color="#FFFFFF" />
          </View>

          <Text style={styles.heroTitle}>Add Child Details</Text>

          <Text style={styles.heroSubtitle}>
            Set up your child's school transport information in a few simple
            steps.
          </Text>

          <View style={styles.progressRow}>
            <View style={styles.progressTrack}>
              <View style={styles.progressFill} />
            </View>
            <Text style={styles.progressText}>STUDENT PROFILE</Text>
          </View>
        </LinearGradient>

        {/* Safety information */}
        <View style={styles.safetyCard}>
          <View style={styles.safetyIcon}>
            <Ionicons name="shield-checkmark" size={24} color="#0D9488" />
          </View>

          <View style={styles.safetyContent}>
            <Text style={styles.safetyTitle}>Safety starts with details</Text>
            <Text style={styles.safetyText}>
              Provide accurate school and address information for transport
              management.
            </Text>
          </View>
        </View>

        {/* Form */}
        <View style={styles.formCard}>
          <View style={styles.sectionHeading}>
            <View style={styles.sectionIcon}>
              <Ionicons name="school-outline" size={22} color="#2563EB" />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.formTitle}>Student Information</Text>
              <Text style={styles.formSubtitle}>
                Complete all fields marked below
              </Text>
            </View>
          </View>

          {renderInput(
            "Child's Full Name",
            "Enter child's full name",
            name,
            setName,
            "person-outline",
          )}

          {renderInput(
            "Class / Grade",
            "e.g. Class 5 or Grade 8",
            className,
            setClassName,
            "book-outline",
          )}

          {renderInput(
            "School Name",
            "Enter school name",
            schoolName,
            setSchoolName,
            "business-outline",
          )}

          <View style={styles.divider} />

          <View style={styles.addressHeading}>
            <Ionicons name="navigate-outline" size={21} color="#0D9488" />
            <Text style={styles.addressTitle}>Transport Addresses</Text>
          </View>

          {renderInput(
            "Pickup Address",
            "Enter home or pickup location",
            pickupAddress,
            setPickupAddress,
            "location-outline",
            true,
          )}

          {renderInput(
            "Drop-off Address",
            "Enter school or drop location",
            dropAddress,
            setDropAddress,
            "flag-outline",
            true,
          )}

          <TouchableOpacity
            style={[styles.saveButton, isSaving && styles.disabledButton]}
            onPress={handleSave}
            disabled={isSaving}
            activeOpacity={0.85}
          >
            {isSaving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={22}
                  color="#FFFFFF"
                />
                <Text style={styles.saveButtonText}>Save Child Details</Text>
                <Ionicons name="arrow-forward" size={19} color="#FFFFFF" />
              </>
            )}
          </TouchableOpacity>

          <View style={styles.secureNote}>
            <Ionicons name="lock-closed" size={14} color="#0D9488" />
            <Text style={styles.secureText}>
              Your information is protected by your app's Firebase security
              rules.
            </Text>
          </View>
        </View>

        <Text style={styles.footer}>
          SAFERIDE • SAFE JOURNEYS, PEACE OF MIND
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F4F8FC",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "android" ? 18 : 54,
    paddingBottom: 32,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 22,
    gap: 14,
  },
  backButton: {
    width: 44,
    height: 44,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E3EAF3",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
  },
  brandContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logo: {
    width: 43,
    height: 43,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: {
    fontSize: 21,
    fontWeight: "800",
    color: "#173B68",
    letterSpacing: 0.2,
  },
  brandSubtitle: {
    fontSize: 8,
    color: "#72849A",
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 3,
  },
  hero: {
    padding: 23,
    borderRadius: 25,
    marginBottom: 18,
    overflow: "hidden",
  },
  heroCircleOne: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "#FFFFFF",
    opacity: 0.07,
    right: -55,
    top: -55,
  },
  heroCircleTwo: {
    position: "absolute",
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: "#FFFFFF",
    opacity: 0.06,
    right: 45,
    bottom: -70,
  },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 17,
  },
  heroTitle: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    color: "#EAF4FF",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 9,
    maxWidth: 290,
  },
  progressRow: {
    marginTop: 22,
  },
  progressTrack: {
    height: 5,
    backgroundColor: "rgba(255,255,255,0.28)",
    borderRadius: 5,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 5,
  },
  progressText: {
    fontSize: 9,
    color: "#EAF4FF",
    fontWeight: "800",
    letterSpacing: 1.5,
    marginTop: 9,
  },
  safetyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    padding: 16,
    backgroundColor: "#E8F8F5",
    borderWidth: 1,
    borderColor: "#D1F0E9",
    borderRadius: 18,
    marginBottom: 20,
  },
  safetyIcon: {
    width: 45,
    height: 45,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  safetyContent: {
    flex: 1,
  },
  safetyTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#155E59",
  },
  safetyText: {
    fontSize: 11.5,
    lineHeight: 17,
    color: "#497A76",
    marginTop: 4,
  },
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 23,
    borderWidth: 1,
    borderColor: "#E7EDF5",
    padding: 20,
    shadowColor: "#183B62",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 3,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 24,
  },
  sectionIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: "#EAF2FF",
    alignItems: "center",
    justifyContent: "center",
  },
  formTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#173B68",
  },
  formSubtitle: {
    fontSize: 11.5,
    color: "#8291A5",
    marginTop: 4,
  },
  field: {
    marginBottom: 19,
  },
  label: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#284663",
    marginBottom: 9,
  },
  inputContainer: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F7FAFE",
    borderWidth: 1,
    borderColor: "#E1E9F2",
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  multilineContainer: {
    alignItems: "flex-start",
    paddingTop: 14,
  },
  inputIcon: {
    marginRight: 11,
    marginTop: 1,
  },
  input: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 12,
    color: "#173B68",
    fontSize: 14,
  },
  multilineInput: {
    minHeight: 76,
    paddingTop: 0,
  },
  divider: {
    height: 1,
    backgroundColor: "#EDF1F6",
    marginTop: 1,
    marginBottom: 20,
  },
  addressHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 20,
  },
  addressTitle: {
    fontSize: 14,
    color: "#173B68",
    fontWeight: "800",
  },
  saveButton: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#2563EB",
    borderRadius: 15,
    marginTop: 3,
    shadowColor: "#2563EB",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 9,
    elevation: 4,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.65,
  },
  secureNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 7,
    marginTop: 17,
    paddingHorizontal: 3,
  },
  secureText: {
    flex: 1,
    color: "#7B8DA2",
    fontSize: 10.5,
    lineHeight: 16,
    textAlign: "center",
  },
  footer: {
    textAlign: "center",
    fontSize: 9,
    color: "#98A8BA",
    fontWeight: "700",
    letterSpacing: 1,
    marginTop: 24,
  },
});
