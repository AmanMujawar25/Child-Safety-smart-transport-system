import { Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";

export default function MapTestScreen() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: "Map Test" }} />

      <Text style={styles.heading}>Google Maps Test - Pune</Text>

      <MapView
        style={styles.map}
        mapType="standard"
        initialRegion={{
          latitude: 18.5204,
          longitude: 73.8567,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
        onMapReady={() => console.log("Map is ready")}
        onMapLoaded={() => console.log("Map tiles loaded")}
      >
        <Marker
          coordinate={{
            latitude: 18.5204,
            longitude: 73.8567,
          }}
          title="Pune"
          description="Map testing location"
        />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  heading: {
    fontSize: 18,
    fontWeight: "bold",
    padding: 12,
    color: "#123047",
  },
  map: {
    flex: 1,
  },
});
