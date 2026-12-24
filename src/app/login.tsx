import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import {
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen() {
  const { width, height } = useWindowDimensions();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);

  const emailError = useMemo(() => {
    if (!email.trim()) return "Email address is required.";

    if (!EMAIL_REGEX.test(email.trim())) {
      return "Enter a valid email address.";
    }

    return "";
  }, [email]);

  const passwordError = useMemo(() => {
    if (!password) return "Password is required.";

    if (password.length < 6) {
      return "Password must be at least 6 characters.";
    }

    return "";
  }, [password]);

  const showEmailError = (submitted || emailTouched) && !!emailError;
  const showPasswordError = (submitted || passwordTouched) && !!passwordError;

  // =====================================================
  // SECURE LOGIN AUTHENTICATION
  // =====================================================

  async function handleLogin() {
    setSubmitted(true);
    setEmailTouched(true);
    setPasswordTouched(true);

    if (emailError || passwordError || loading) return;

    setLoading(true);

    try {
      // Step 1: Firebase Authentication
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim().toLowerCase(),
        password,
      );

      const uid = credential.user.uid;

      // Step 2: Get authenticated user's Firestore profile
      const profileSnapshot = await getDoc(doc(db, "users", uid));

      // Step 3: Profile must exist
      if (!profileSnapshot.exists()) {
        await signOut(auth);

        Alert.alert(
          "Profile Not Found",
          "Your Firebase account exists, but your user profile is missing. Please contact the administrator.",
        );

        return;
      }

      const profileData = profileSnapshot.data();

      // Step 4: Verify account role
      const role = String(profileData.role || "")
        .trim()
        .toLowerCase();

      const allowedRoles = ["admin", "driver", "parent", "normal_user"];

      if (!allowedRoles.includes(role)) {
        await signOut(auth);

        Alert.alert(
          "Access Denied",
          `Invalid account role: "${profileData.role || "Not Set"}". Please contact the administrator.`,
        );

        return;
      }

      // Step 5: Check whether account is disabled
      if (
        profileData.isActive === false ||
        String(profileData.status || "")
          .trim()
          .toLowerCase() === "disabled" ||
        String(profileData.status || "")
          .trim()
          .toLowerCase() === "inactive"
      ) {
        await signOut(auth);

        Alert.alert(
          "Account Disabled",
          "Your account is currently disabled. Please contact the administrator.",
        );

        return;
      }

      // Step 6: Role-based navigation
      if (role === "admin") {
        router.replace("/admin-dashboard");
        return;
      }

      if (role === "driver") {
        router.replace("/driver-dashboard");
        return;
      }

      if (role === "parent" || role === "normal_user") {
        router.replace("/parent-dashboard");
        return;
      }
    } catch (error: any) {
      // Clear authenticated session if verification fails
      await signOut(auth).catch(() => {});

      const code = error?.code as string | undefined;

      const messages: Record<string, string> = {
        "auth/invalid-credential": "Incorrect email or password.",

        "auth/user-not-found": "No account found with this email address.",

        "auth/wrong-password": "Incorrect email or password.",

        "auth/invalid-email": "Please enter a valid email address.",

        "auth/too-many-requests":
          "Too many login attempts. Please try again later.",

        "auth/network-request-failed": "Please check your internet connection.",

        "auth/user-disabled": "This account has been disabled.",

        "permission-denied":
          "You do not have permission to access your account profile.",

        unavailable: "Server is temporarily unavailable. Please try again.",

        "auth/operation-not-allowed":
          "Email and password login is not enabled.",
      };

      Alert.alert(
        "Login Failed",
        messages[code || ""] || "Unable to authenticate. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  // =====================================================
  // FORGOT PASSWORD
  // =====================================================

  async function handleForgotPassword() {
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setEmailTouched(true);

      Alert.alert(
        "Enter Your Email",
        "Enter your registered email address to receive a password reset link.",
      );

      return;
    }

    if (resetLoading) return;

    setResetLoading(true);

    try {
      await sendPasswordResetEmail(auth, cleanEmail);

      Alert.alert(
        "Check Your Email",
        "If this email is registered, Firebase will send you a password reset link.",
      );
    } catch (error: any) {
      const code = error?.code as string | undefined;

      const message =
        code === "auth/too-many-requests"
          ? "Too many requests. Please try again later."
          : code === "auth/network-request-failed"
            ? "Check your internet connection and try again."
            : "Could not send the reset email. Please try again.";

      Alert.alert("Password Reset", message);
    } finally {
      setResetLoading(false);
    }
  }

  const compact = height < 780;

  const headerHeight = Math.min(
    height * (compact ? 0.255 : 0.285),
    width * 0.94,
  );

  const horizontalPadding = Math.max(22, Math.min(width * 0.075, 34));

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
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: horizontalPadding,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={[styles.header, { height: headerHeight }]}>
            <Image
              source={require("../../assets/images/login-header.png")}
              style={styles.headerImage}
              resizeMode="contain"
              accessibilityLabel="SafeRide School Transport"
            />
          </View>

          {/* Login Card */}
          <View style={styles.card}>
            <Text style={[styles.welcomeTitle, compact && styles.compactTitle]}>
              Welcome Back
            </Text>

            <Text style={styles.subtitle}>Login to your account</Text>

            <View style={styles.form}>
              {/* Email */}
              <View
                style={[
                  styles.inputWrap,
                  showEmailError && styles.inputWrapError,
                ]}
              >
                <Ionicons name="person-outline" size={21} color="#173B78" />

                <TextInput
                  style={styles.input}
                  placeholder="Email Address"
                  placeholderTextColor="#78859A"
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    if (value.length > 0) {
                      setEmailTouched(true);
                    }
                  }}
                  onBlur={() => setEmailTouched(true)}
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

              {showEmailError && (
                <Text style={styles.errorText}>{emailError}</Text>
              )}

              {/* Password */}
              <View
                style={[
                  styles.inputWrap,
                  styles.passwordWrap,
                  showPasswordError && styles.inputWrapError,
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={21}
                  color="#173B78"
                />

                <TextInput
                  style={styles.input}
                  placeholder="Password"
                  placeholderTextColor="#78859A"
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    if (value.length > 0) {
                      setPasswordTouched(true);
                    }
                  }}
                  onBlur={() => setPasswordTouched(true)}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="current-password"
                  textContentType="password"
                  returnKeyType="go"
                  onSubmitEditing={handleLogin}
                  editable={!loading}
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
                    size={20}
                    color="#7B8798"
                  />
                </Pressable>
              </View>

              {showPasswordError && (
                <Text style={styles.errorText}>{passwordError}</Text>
              )}

              {/* Remember Me and Forgot Password */}
              <View style={styles.optionsRow}>
                <Pressable
                  style={styles.rememberRow}
                  onPress={() => setRememberMe((value) => !value)}
                  accessibilityRole="checkbox"
                  accessibilityState={{
                    checked: rememberMe,
                  }}
                >
                  <View
                    style={[
                      styles.checkbox,
                      rememberMe && styles.checkboxChecked,
                    ]}
                  >
                    {rememberMe && (
                      <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                    )}
                  </View>

                  <Text style={styles.rememberText}>Remember me</Text>
                </Pressable>

                <Pressable
                  onPress={handleForgotPassword}
                  disabled={resetLoading || loading}
                  hitSlop={8}
                >
                  {resetLoading ? (
                    <ActivityIndicator size="small" color="#0866F5" />
                  ) : (
                    <Text style={styles.forgotText}>Forgot Password?</Text>
                  )}
                </Pressable>
              </View>

              {/* Login Button */}
              <Pressable
                style={({ pressed }) => [
                  styles.loginButton,
                  pressed && !loading && styles.buttonPressed,
                  loading && styles.buttonLoading,
                ]}
                onPress={handleLogin}
                disabled={loading}
                accessibilityRole="button"
              >
                <LinearGradient
                  colors={["#0757DF", "#087EF4", "#12B9F4"]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.loginGradient}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Text style={styles.loginButtonText}>Login</Text>

                      <Ionicons
                        name="arrow-forward"
                        size={23}
                        color="#FFFFFF"
                      />
                    </>
                  )}
                </LinearGradient>
              </Pressable>

              {/* Register */}
              <View style={styles.registerRow}>
                <Ionicons name="person-add-outline" size={22} color="#0866F5" />

                <Text style={styles.registerPrompt}>
                  Don’t have an account?
                </Text>

                <Pressable
                  onPress={() => router.push("/register")}
                  hitSlop={8}
                  accessibilityRole="link"
                  disabled={loading}
                >
                  <Text style={styles.registerLink}>Register Now</Text>
                </Pressable>
              </View>
            </View>
          </View>

          <View
            style={{
              height: compact ? 12 : 18,
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Footer */}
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

// =====================================================
// STYLES
// =====================================================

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
    paddingBottom: 115,
  },

  header: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },

  headerImage: {
    width: "100%",
    height: "100%",
  },

  card: {
    width: "100%",
    alignSelf: "center",
    backgroundColor: "rgba(255,255,255,0.97)",
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 25,
    paddingBottom: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.95)",
    shadowColor: "#72BFFF",
    shadowOffset: {
      width: 0,
      height: 9,
    },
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
    fontSize: 15,
    marginTop: 6,
    marginBottom: 23,
  },

  form: {
    width: "100%",
  },

  inputWrap: {
    minHeight: 49,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F4F9FE",
    borderWidth: 1.5,
    borderColor: "#D3E5FA",
    borderRadius: 14,
    paddingHorizontal: 14,
  },

  passwordWrap: {
    marginTop: 16,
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
    marginLeft: 12,
  },

  errorText: {
    color: "#C6283D",
    fontSize: 12,
    marginTop: 5,
    marginLeft: 5,
    lineHeight: 16,
  },

  optionsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 15,
    marginBottom: 21,
  },

  rememberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginRight: "auto",
  },

  checkbox: {
    width: 17,
    height: 17,
    borderWidth: 1.5,
    borderColor: "#B8CCE6",
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },

  checkboxChecked: {
    backgroundColor: "#0866F5",
    borderColor: "#0866F5",
  },

  rememberText: {
    color: "#647796",
    fontSize: 12,
  },

  forgotText: {
    color: "#0866F5",
    fontSize: 14,
    fontWeight: "500",
  },

  loginButton: {
    minHeight: 52,
    borderRadius: 15,
    overflow: "hidden",
    shadowColor: "#0789F1",
    shadowOffset: {
      width: 0,
      height: 7,
    },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 4,
  },

  loginGradient: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    paddingHorizontal: 16,
  },

  loginButtonText: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "700",
  },

  buttonPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },

  buttonLoading: {
    opacity: 0.78,
  },

  registerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    columnGap: 9,
    rowGap: 8,
    marginTop: 25,
    paddingTop: 3,
  },

  registerPrompt: {
    color: "#5F7295",
    fontSize: 12,
  },

  registerLink: {
    color: "#0866F5",
    fontSize: 13,
    fontWeight: "700",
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
