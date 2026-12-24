import * as Location from "expo-location";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { useEffect } from "react";
import { Alert } from "react-native";
import { auth, db } from "../../firebase";

type Props = {
  tripId: string;
  busNumber?: string;
};

export default function DriverGpsSharing({ tripId, busNumber = "" }: Props) {
  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    async function shareGps() {
      const user = auth.currentUser;
      const validTripId = tripId.trim();

      if (!user || !validTripId) {
        console.error("GPS error: driver or trip ID missing.");
        return;
      }

      try {
        const permission = await Location.requestForegroundPermissionsAsync();

        if (permission.status !== "granted") {
          Alert.alert(
            "Location permission required",
            "Bus ki live location share karne ke liye location permission allow karein.",
          );
          return;
        }

        async function savePosition(position: Location.LocationObject) {
          if (cancelled) return;

          const { latitude, longitude, accuracy } = position.coords;

          await setDoc(
            doc(db, "live_locations", validTripId),
            {
              tripId: validTripId,
              driverId: user.uid,
              busNumber,
              latitude,
              longitude,
              accuracy: accuracy ?? null,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );

          console.log("GPS saved:", latitude, longitude);
        }

        // Save initial location immediately.
        const initialPosition = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });

        if (cancelled) return;
        await savePosition(initialPosition);

        // Keep updating while this component is mounted.
        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            timeInterval: 5000,
            distanceInterval: 5,
          },
          (position) => {
            void savePosition(position).catch((error) => {
              console.error("GPS write failed:", error);
            });
          },
        );

        if (cancelled && subscription) {
          subscription.remove();
          subscription = null;
        }
      } catch (error) {
        console.error("GPS sharing failed:", error);
      }
    }

    void shareGps();

    return () => {
      cancelled = true;
      subscription?.remove();
      subscription = null;
    };
  }, [tripId, busNumber]);

  return null;
}
