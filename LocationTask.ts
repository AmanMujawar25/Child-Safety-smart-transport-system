import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "./firebase";

export const LOCATION_TASK = "saferide-background-location";
const TRACKING_STORAGE_KEY = "@saferide/tracking-info";

type TrackingInfo = {
  tripId: string;
  driverId: string;
  busNumber: string;
};

let trackingInfo: TrackingInfo | null = null;

export async function setTrackingInfo(
  tripId: string,
  driverId: string,
  busNumber: string,
): Promise<void> {
  const value = { tripId, driverId, busNumber };
  trackingInfo = value;
  await AsyncStorage.setItem(TRACKING_STORAGE_KEY, JSON.stringify(value));
}

export async function clearTrackingInfo(): Promise<void> {
  trackingInfo = null;
  await AsyncStorage.removeItem(TRACKING_STORAGE_KEY);
}

async function getTrackingInfo(): Promise<TrackingInfo | null> {
  if (trackingInfo?.tripId) return trackingInfo;

  try {
    const saved = await AsyncStorage.getItem(TRACKING_STORAGE_KEY);
    if (!saved) return null;

    const parsed = JSON.parse(saved) as TrackingInfo;
    if (!parsed.tripId || !parsed.driverId) return null;

    trackingInfo = parsed;
    return parsed;
  } catch (error) {
    console.log("Unable to read tracking info:", error);
    return null;
  }
}

export async function writeLiveLocation(
  location: Location.LocationObject,
): Promise<void> {
  const current = await getTrackingInfo();
  if (!current) return;

  await setDoc(
    doc(db, "live_locations", current.tripId),
    {
      tripId: current.tripId,
      driverId: current.driverId,
      busNumber: current.busNumber,
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy ?? null,
      speed: location.coords.speed ?? 0,
      heading: location.coords.heading ?? 0,
      active: true,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(
  LOCATION_TASK,
  async ({ data, error }) => {
    if (error) {
      console.log("Background location task error:", error.message);
      return;
    }

    const locations = data?.locations ?? [];
    const latest = locations[locations.length - 1];

    if (!latest) return;

    try {
      await writeLiveLocation(latest);
    } catch (taskError) {
      console.log("Background Firestore update failed:", taskError);
    }
  },
);
