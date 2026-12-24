import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";

const AnimatedView = Animated.View;

function LoadingSpinner({ size }: { size: number }) {
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    animation.start();

    return () => animation.stop();
  }, [rotation]);

  const spin = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <AnimatedView
      style={[
        styles.spinner,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          transform: [{ rotate: spin }],
        },
      ]}
    />
  );
}

export default function SplashScreen() {
  const { width, height } = useWindowDimensions();

  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace("/login");
    }, 3000);

    return () => clearTimeout(timer);
  }, []);

  const compact = height < 750;
  const logoSize = Math.min(width * (compact ? 0.29 : 0.34), 180);
  const footerHeight = Math.max(175, height * 0.245);
  const artworkHeight = Math.min(height * (compact ? 0.31 : 0.36), 390);

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor="#EAF6FF" />

      {/* Main Background */}
      <LinearGradient
        colors={["#E3F2FF", "#FFFFFF", "#EAF7FF"]}
        locations={[0, 0.52, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View
        pointerEvents="none"
        style={[
          styles.topDecoration,
          {
            width: width * 0.64,
            height: width * 0.64,
            borderRadius: width,
            left: -width * 0.3,
            top: -width * 0.45,
          },
        ]}
      />

      {/* Main Content */}
      <View
        style={[
          styles.content,
          {
            paddingTop: height * (compact ? 0.025 : 0.035),
            paddingBottom: footerHeight - 5,
          },
        ]}
      >
        {/* Logo Image */}
        <Image
          source={require("../../assets/images/child-safety-logo.png")}
          style={[
            styles.logo,
            {
              width: logoSize,
              height: logoSize * 0.82,
            },
          ]}
          resizeMode="contain"
          accessibilityLabel="Child Safety Transport Logo"
        />

        {/* Brand Name */}
        <Text
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[styles.brandTitle, { fontSize: Math.min(width * 0.081, 43) }]}
        >
          <Text style={styles.childText}>Child</Text>
          <Text style={styles.safetyText}>Safety</Text>
        </Text>

        <Text
          style={[
            styles.brandSubtitle,
            { fontSize: Math.min(width * 0.066, 35) },
          ]}
        >
          Transport
        </Text>

        {/* Tagline */}
        <View style={styles.tagline}>
          <Text style={styles.taglineText}>Safe Journeys</Text>

          <View style={styles.taglineDot} />

          <Text style={styles.taglineText}>Happy Futures</Text>
        </View>

        {/* Tracking Illustration */}
        <View style={[styles.artwork, { height: artworkHeight }]}>
          <Image
            source={require("../../assets/images/tracking-illustration.png")}
            style={styles.artworkImage}
            resizeMode="contain"
            accessibilityLabel="Map illustration showing child safety live tracking"
          />

          <View style={styles.badgeText}>
            <Text style={styles.badgeTitle} numberOfLines={1}>
              Live Tracking
            </Text>

            <Text style={styles.badgeSubtitle} numberOfLines={1}>
              Real Time Safety
            </Text>
          </View>
        </View>
      </View>

      {/* Bottom Loading Section */}
      <View style={[styles.footer, { height: footerHeight }]}>
        {/* Blue Background */}
        <LinearGradient
          colors={["#086BEA", "#0755D8", "#0646C8"]}
          locations={[0, 0.55, 1]}
          style={StyleSheet.absoluteFill}
        />

        {/* Layered Curved Waves */}
        <Svg
          width="100%"
          height={footerHeight * 0.43}
          viewBox="0 0 400 100"
          preserveAspectRatio="none"
          style={styles.wave}
        >
          {/* Green Wave */}
          <Path
            d="
              M0 0
              C65 4 105 47 190 48
              C275 49 345 12 400 0
              L400 17
              C335 32 275 65 190 64
              C105 63 62 22 0 17
              Z
            "
            fill="#75E9B5"
          />

          {/* Cyan Wave */}
          <Path
            d="
              M0 17
              C65 22 110 63 195 64
              C280 65 345 29 400 14
              L400 38
              C340 54 280 81 195 82
              C110 82 65 42 0 39
              Z
            "
            fill="#079BEF"
          />

          {/* Blue Wave */}
          <Path
            d="
              M0 39
              C65 42 110 81 195 82
              C280 83 345 52 400 34
              L400 100
              L0 100
              Z
            "
            fill="#0755D8"
          />
        </Svg>

        {/* Loading Content */}
        <View style={styles.loadingContent}>
          <View style={styles.loaderCircle}>
            <LoadingSpinner size={38} />
          </View>

          <Text style={styles.loadingText}>Loading your safe journey...</Text>

          <View style={styles.progressTrack}>
            <View style={styles.progressBar} />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#EDF7FF",
  },

  topDecoration: {
    position: "absolute",
    backgroundColor: "rgba(156, 219, 255, 0.28)",
  },

  content: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 14,
  },

  logo: {
    marginBottom: 0,
  },

  brandTitle: {
    marginTop: 3,
    lineHeight: 49,
    letterSpacing: -1.6,
    fontWeight: "800",
    textAlign: "center",
  },

  childText: {
    color: "#092B78",
  },

  safetyText: {
    color: "#0861E8",
  },

  brandSubtitle: {
    color: "#092A69",
    fontWeight: "400",
    lineHeight: 41,
    marginTop: -1,
    textAlign: "center",
  },

  tagline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginTop: 13,
  },

  taglineText: {
    color: "#405779",
    fontSize: 14,
    letterSpacing: 0.1,
  },

  taglineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#13BA8E",
  },

  artwork: {
    width: "100%",
    maxWidth: 470,
    marginTop: 14,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },

  artworkImage: {
    width: "100%",
    height: "100%",
  },

  badgeText: {
    position: "absolute",
    left: "64%",
    top: "12%",
    width: "29%",
    height: "14%",
    justifyContent: "center",
  },

  badgeTitle: {
    color: "#10285E",
    fontSize: 10,
    fontWeight: "700",
  },

  badgeSubtitle: {
    color: "#10285E",
    fontSize: 9,
    fontWeight: "600",
    marginTop: 3,
  },

  // Footer
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
    justifyContent: "flex-end",
    alignItems: "center",
    backgroundColor: "#0755D8",
  },

  wave: {
    position: "absolute",
    left: 0,
    top: 0,
    zIndex: 2,
  },

  // Loading
  loadingContent: {
    position: "absolute",
    top: "43%",
    left: 0,
    right: 0,
    alignItems: "center",
    gap: 15,
    zIndex: 3,
  },

  loaderCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
    elevation: 5,
  },

  spinner: {
    borderWidth: 4,
    borderColor: "rgba(255,255,255,0.20)",
    borderTopColor: "#FFFFFF",
    borderRightColor: "#FFFFFF",
    borderBottomColor: "rgba(255,255,255,0.65)",
    borderLeftColor: "rgba(255,255,255,0.65)",
  },

  loadingText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.3,
    textAlign: "center",
    paddingHorizontal: 12,
    textShadowColor: "rgba(0, 20, 80, 0.35)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 5,
  },

  progressTrack: {
    width: 115,
    height: 4,
    borderRadius: 5,
    backgroundColor: "rgba(255,255,255,0.30)",
    overflow: "hidden",
    marginTop: 2,
  },

  progressBar: {
    width: "65%",
    height: "100%",
    borderRadius: 5,
    backgroundColor: "#FFFFFF",
  },
});
