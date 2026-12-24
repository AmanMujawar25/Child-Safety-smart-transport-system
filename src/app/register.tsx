import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { auth, db } from "../../firebase";
type Role = "parent" | "driver";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export default function RegisterScreen() {
  const { height } = useWindowDimensions();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [parentMobileNumber, setParentMobileNumber] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("parent");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const nameError = useMemo(() => {
    if (!name.trim()) return "Full name is required.";
    if (name.trim().length < 2) return "Enter your full name.";
    return "";
  }, [name]);
  const emailError = useMemo(() => {
    if (!email.trim()) return "Email address is required.";
    if (!EMAIL_REGEX.test(email.trim())) {
      return "Enter a valid email address.";
    }
    return "";
  }, [email]);
  const parentMobileError = useMemo(() => {
    if (role !== "parent") return "";
    if (!parentMobileNumber.trim()) return "Parent mobile number is required.";
    if (!/^[6-9]\d{9}$/.test(parentMobileNumber.trim())) {
      return "Enter a valid 10-digit mobile number.";
    }
    return "";
  }, [parentMobileNumber, role]);
  const passwordError = useMemo(() => {
    if (!password) return "Password is required.";
    if (password.length < 6) {
      return "Password must be at least 6 characters.";
    }
    return "";
  }, [password]);
  async function handleRegister() {
    setSubmitted(true);
    if (nameError || emailError || parentMobileError || passwordError) return;
    setLoading(true);
    try {
      const credential = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password,
      );
      await updateProfile(credential.user, {
        displayName: name.trim(),
      });
      await setDoc(doc(db, "users", credential.user.uid), {
        uid: credential.user.uid,
        name: name.trim(),
        email: credential.user.email,
        ...(role === "parent"
          ? { parentMobileNumber: parentMobileNumber.trim() }
          : {}),
        role,
        createdAt: serverTimestamp(),
      });
      Alert.alert(
        "Registration Successful",
        "Your account has been created successfully.",
        [
          {
            text: "Continue",
            onPress: () => {
              if (role === "parent") {
                router.replace("/parent-dashboard");
              } else {
                router.replace("/driver-dashboard");
              }
            },
          },
        ],
      );
    } catch (error: any) {
      const messages: Record<string, string> = {
        "auth/email-already-in-use": "This email is already registered.",
        "auth/invalid-email": "Please enter a valid email address.",
        "auth/weak-password": "Please choose a stronger password.",
        "auth/network-request-failed": "Check your internet connection.",
        "permission-denied":
          "Database permission denied. Please check Firestore rules.",
      };
      Alert.alert(
        "Registration Failed",
        messages[error?.code] || "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }
  const compact = height < 780;
  const roles: {
    key: Role;
    title: string;
    description: string;
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    background: string;
  }[] = [
    {
      key: "parent",
      title: "Parent",
      description: "Track your child",
      icon: "people-outline",
      color: "#2563EB",
      background: "#EFF6FF",
    },
    {
      key: "driver",
      title: "Driver",
      description: "Manage your trips",
      icon: "car-sport-outline",
      color: "#0F766E",
      background: "#E0F5F1",
    },
  ];
  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor="#EAF6FF" />
      <LinearGradient
        colors={["#EAF7FF", "#FFFFFF", "#E5F4FF"]}
        locations={[0, 0.54, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.topGlow} />
      <View pointerEvents="none" style={styles.sideGlow} />
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.logoCircle}>
              <Ionicons name="shield-checkmark" size={32} color="#0866F5" />
            </View>
            <Text style={styles.brandTitle}>
              <Text style={styles.brandChild}>Child</Text>
              <Text style={styles.brandSafety}>Safety</Text>
            </Text>
            <Text style={styles.brandSubtitle}>Transport</Text>
            <Text style={styles.tagline}>Create your safe journey account</Text>
          </View>
          {/* Registration card */}
          <View style={styles.card}>
            <Text style={[styles.welcomeTitle, compact && styles.compactTitle]}>
              Create Account
            </Text>
            <Text style={styles.subtitle}>Get started with your account</Text>
            {/* Full name */}
            <Text style={styles.label}>Full Name</Text>
            <View
              style={[
                styles.inputWrap,
                submitted && nameError ? styles.inputWrapError : null,
              ]}
            >
              <Ionicons name="person-outline" size={20} color="#173B78" />
              <TextInput
                style={styles.input}
                placeholder="Enter your full name"
                placeholderTextColor="#78859A"
                value={name}
                onChangeText={setName}
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType="next"
                editable={!loading}
                accessibilityLabel="Full name"
              />
            </View>
            {submitted && !!nameError && (
              <Text style={styles.errorText}>{nameError}</Text>
            )}
            {/* Email */}
            <Text style={styles.label}>Email Address</Text>
            <View
              style={[
                styles.inputWrap,
                submitted && emailError ? styles.inputWrapError : null,
              ]}
            >
              <Ionicons name="mail-outline" size={20} color="#173B78" />
              <TextInput
                style={styles.input}
                placeholder="Enter your email"
                placeholderTextColor="#78859A"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                editable={!loading}
                accessibilityLabel="Email address"
              />
            </View>
            {submitted && !!emailError && (
              <Text style={styles.errorText}>{emailError}</Text>
            )}
            {/* Parent mobile number */}
            {role === "parent" && (
              <>
                <Text style={styles.label}>
                  Parent Mobile Number{" "}
                  <Text style={{ color: "#E35B68" }}>*</Text>
                </Text>
                <View
                  style={[
                    styles.inputWrap,
                    submitted && parentMobileError
                      ? styles.inputWrapError
                      : null,
                  ]}
                >
                  <Ionicons name="call-outline" size={20} color="#173B78" />
                  <TextInput
                    style={styles.input}
                    placeholder="Enter 10-digit mobile number"
                    placeholderTextColor="#78859A"
                    value={parentMobileNumber}
                    onChangeText={(value) =>
                      setParentMobileNumber(
                        value.replace(/[^0-9]/g, "").slice(0, 10),
                      )
                    }
                    keyboardType="phone-pad"
                    maxLength={10}
                    returnKeyType="next"
                    editable={!loading}
                    accessibilityLabel="Parent mobile number"
                  />
                </View>
                {submitted && !!parentMobileError && (
                  <Text style={styles.errorText}>{parentMobileError}</Text>
                )}
              </>
            )}
            {/* Password */}
            <Text style={styles.label}>Password</Text>
            <View
              style={[
                styles.inputWrap,
                submitted && passwordError ? styles.inputWrapError : null,
              ]}
            >
              <Ionicons name="lock-closed-outline" size={20} color="#173B78" />
              <TextInput
                style={styles.input}
                placeholder="Create a password"
                placeholderTextColor="#78859A"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="done"
                editable={!loading}
                onSubmitEditing={handleRegister}
                accessibilityLabel="Password"
              />
              <Pressable
                onPress={() => setShowPassword((value) => !value)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                <Ionicons
                  name={showPassword ? "eye-outline" : "eye-off-outline"}
                  size={19}
                  color="#7B8798"
                />
              </Pressable>
            </View>
            {submitted && !!passwordError && (
              <Text style={styles.errorText}>{passwordError}</Text>
            )}
            {/* Role selection */}
            <Text style={styles.label}>Select Role</Text>
            <View style={styles.rolesRow}>
              {roles.map((item) => {
                const selected = role === item.key;
                return (
                  <Pressable
                    key={item.key}
                    disabled={loading}
                    onPress={() => setRole(item.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={[
                      styles.roleCard,
                      selected && {
                        borderColor: item.color,
                        backgroundColor: item.background,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.roleIconCircle,
                        {
                          backgroundColor: selected ? "#FFFFFF" : "#F1F5F9",
                        },
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={22}
                        color={selected ? item.color : "#64748B"}
                      />
                    </View>
                    <Text
                      style={[
                        styles.roleTitle,
                        selected && { color: item.color },
                      ]}
                    >
                      {item.title}
                    </Text>
                    <Text style={styles.roleDescription}>
                      {item.description}
                    </Text>
                    {selected && (
                      <View
                        style={[
                          styles.selectedIndicator,
                          { backgroundColor: item.color },
                        ]}
                      >
                        <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
            {/* Existing account */}
            <View style={styles.loginRow}>
              <Text style={styles.loginText}>Already have an account?</Text>
              <Pressable
                onPress={() => router.replace("/login")}
                disabled={loading}
                hitSlop={8}
                accessibilityRole="link"
              >
                <Text style={styles.loginLink}>Login</Text>
              </Pressable>
            </View>
            {/* Register button */}
            <Pressable
              style={({ pressed }) => [
                styles.registerButton,
                pressed && !loading && styles.buttonPressed,
                loading && styles.buttonLoading,
              ]}
              onPress={handleRegister}
              disabled={loading}
              accessibilityRole="button"
            >
              <LinearGradient
                colors={["#0757DF", "#087EF4", "#12B9F4"]}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.registerGradient}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.registerButtonText}>
                      Create Account
                    </Text>
                    <Ionicons name="arrow-forward" size={21} color="#FFFFFF" />
                  </>
                )}
              </LinearGradient>
            </Pressable>
            <Text style={styles.footerTerms}>
              By registering, you agree to our{" "}
              <Text style={styles.termsBold}>Terms & Privacy Policy</Text>
            </Text>
          </View>
          <View style={{ height: compact ? 20 : 28 }} />
        </ScrollView>
      </KeyboardAvoidingView>
      {/* Matching curved footer */}
      <View pointerEvents="none" style={styles.footer}>
        <Svg
          width="100%"
          height={Math.max(64, height * 0.105)}
          viewBox="0 0 400 100"
          preserveAspectRatio="none"
          style={styles.footerWave}
        >
          <Path
            d="M0 0 C78 16 112 60 210 72 C285 83 340 55 400 20 L400 100 L0 100 Z"
            fill="#43D6AA"
          />
          <Path
            d="M0 0 C85 20 135 59 222 67 C292 75 350 48 400 30 L400 100 L0 100 Z"
            fill="#149BD6"
          />
          <Path
            d="M0 18 C85 5 150 47 230 57 C300 66 356 44 400 35 L400 100 L0 100 Z"
            fill="#1261D9"
          />
        </Svg>
        <LinearGradient
          colors={["#1458C9", "#087FE4"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.footerGradient}
        />
        <View style={styles.footerCaptionRow}>
          <View style={styles.captionLine} />
          <Text style={styles.footerCaption}>Safe Rides. Happy Faces.</Text>
          <View style={styles.captionLine} />
        </View>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#EDF7FF",
    overflow: "hidden",
  },
  keyboardView: {
    flex: 1,
  },
  topGlow: {
    position: "absolute",
    width: 270,
    height: 270,
    borderRadius: 135,
    top: -165,
    left: -65,
    backgroundColor: "#BCE8FF",
    opacity: 0.75,
  },
  sideGlow: {
    position: "absolute",
    width: 240,
    height: 300,
    borderRadius: 150,
    right: -165,
    top: 180,
    backgroundColor: "#D7F0FF",
    opacity: 0.65,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: Platform.OS === "ios" ? 30 : 18,
    paddingBottom: 125,
    paddingHorizontal: 24,
  },
  header: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
    paddingTop: 5,
  },
  logoCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D8EBFF",
    marginBottom: 7,
  },
  brandTitle: {
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.8,
  },
  brandChild: {
    color: "#092B78",
  },
  brandSafety: {
    color: "#0861E8",
  },
  brandSubtitle: {
    color: "#092A69",
    fontSize: 20,
    marginTop: -1,
  },
  tagline: {
    color: "#647796",
    fontSize: 12,
    marginTop: 7,
  },
  card: {
    width: "100%",
    alignSelf: "center",
    backgroundColor: "rgba(255,255,255,0.97)",
    borderRadius: 26,
    paddingHorizontal: 21,
    paddingTop: 23,
    paddingBottom: 23,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.95)",
    shadowColor: "#72BFFF",
    shadowOffset: { width: 0, height: 9 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 7,
  },
  welcomeTitle: {
    color: "#0D2D6C",
    fontSize: 26,
    lineHeight: 34,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  compactTitle: {
    fontSize: 24,
    lineHeight: 31,
  },
  subtitle: {
    color: "#687A98",
    fontSize: 14,
    marginTop: 5,
    marginBottom: 17,
  },
  label: {
    color: "#173B78",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 7,
    marginTop: 15,
  },
  inputWrap: {
    minHeight: 47,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#D3E5FA",
    backgroundColor: "#F4F9FE",
    borderRadius: 13,
    paddingHorizontal: 13,
  },
  inputWrapError: {
    borderColor: "#E35B68",
    backgroundColor: "#FFF9F9",
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: "#142E5F",
    fontSize: 14,
    paddingVertical: 10,
    marginLeft: 11,
  },
  errorText: {
    color: "#C6283D",
    fontSize: 11,
    marginTop: 5,
    marginLeft: 4,
    lineHeight: 15,
  },
  rolesRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 2,
  },
  roleCard: {
    flex: 1,
    minHeight: 112,
    position: "relative",
    borderWidth: 1.5,
    borderColor: "#D3E5FA",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  roleIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  roleTitle: {
    color: "#334155",
    fontSize: 14,
    fontWeight: "700",
  },
  roleDescription: {
    color: "#64748B",
    fontSize: 10,
    marginTop: 4,
    textAlign: "center",
  },
  selectedIndicator: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  loginRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 22,
    marginBottom: 5,
  },
  loginText: {
    color: "#647796",
    fontSize: 12,
  },
  loginLink: {
    color: "#0866F5",
    fontSize: 13,
    fontWeight: "700",
  },
  registerButton: {
    minHeight: 51,
    borderRadius: 14,
    overflow: "hidden",
    marginTop: 13,
    shadowColor: "#0789F1",
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 4,
  },
  registerGradient: {
    flex: 1,
    minHeight: 51,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 16,
  },
  registerButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  buttonPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  buttonLoading: {
    opacity: 0.78,
  },
  footerTerms: {
    color: "#8796AB",
    fontSize: 10.5,
    textAlign: "center",
    marginTop: 17,
    lineHeight: 17,
  },
  termsBold: {
    fontWeight: "700",
    color: "#173B68",
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 104,
    justifyContent: "flex-end",
    alignItems: "center",
    overflow: "hidden",
  },
  footerWave: {
    position: "absolute",
    top: 0,
    left: 0,
  },
  footerGradient: {
    ...StyleSheet.absoluteFillObject,
    top: 27,
  },
  footerCaptionRow: {
    position: "absolute",
    bottom: 26,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    width: "100%",
  },
  captionLine: {
    width: 20,
    height: 1.5,
    backgroundColor: "rgba(255,255,255,0.85)",
  },
  footerCaption: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "500",
  },
});
