import "../../LocationTask";

import { Stack } from "expo-router";

export default function RootLayout() {
  return (
    <Stack
      initialRouteName="index"
      screenOptions={{
        headerShown: false,
        animation: "fade",
        gestureEnabled: false,
      }}
    >
      {/* Authentication */}
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="register" />

      {/* Driver */}
      <Stack.Screen name="driver-dashboard" />
      <Stack.Screen name="bus-tracking" />

      {/* Parent */}
      <Stack.Screen name="parent-dashboard" />
      <Stack.Screen name="parent-tracking" />
      <Stack.Screen name="Child-Add" />

      {/* Admin Dashboard */}
      <Stack.Screen name="admin-dashboard" />
      <Stack.Screen name="admin-users" />
      <Stack.Screen name="admin-children" />
      <Stack.Screen name="admin-buses" />
      <Stack.Screen name="admin-trips" />
      <Stack.Screen name="admin-trip-assignment" />
      <Stack.Screen name="admin-live-tracking" />
      <Stack.Screen name="admin-reports" />
      <Stack.Screen name="admin-settings" />

      {/* Other Screens */}
      <Stack.Screen name="explore" />
      <Stack.Screen name="map-test" />
      <Stack.Screen name="profile" />
    </Stack>
  );
}
