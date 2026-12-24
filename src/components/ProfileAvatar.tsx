import { useCallback, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { authApi } from "../api/client";
import type { EmployeeUser } from "../api/types";
import { useAuth } from "../providers/AuthProvider";
import { colors } from "../theme";

// Share the short-lived link across the dashboard and profile for this login only.
const photos = new WeakMap<EmployeeUser, { url: string | null; expiresAt: number }>();

async function photoFor(user: EmployeeUser) {
  const cached = photos.get(user);
  if (cached && cached.expiresAt > Date.now()) return cached.url;
  const { url, expires_in } = await authApi.profilePhoto();
  const lifetime = url ? Math.max(0, (expires_in ?? 0) - 10) : 60;
  photos.set(user, { url, expiresAt: Date.now() + lifetime * 1000 });
  return url;
}

export function ProfileAvatar({ name, large = false }: { name: string; large?: boolean }) {
  const { user } = useAuth();
  const [photo, setPhoto] = useState<{ owner: EmployeeUser; url: string } | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const url = photo?.owner === user ? photo.url : null;
  const initial = Array.from(name.trim())[0]?.toUpperCase() || "?";

  useFocusEffect(useCallback(() => {
    if (!user) return;
    let active = true;
    void photoFor(user).then((link) => {
      if (active) setPhoto(link ? { owner: user, url: link } : null);
    }).catch(() => {
      if (active) setPhoto(null);
    });
    return () => { active = false; };
  }, [user]));

  return (
    <View style={[styles.avatar, large && styles.large]}>
      {(!url || loaded !== url) && (
        <Text style={[styles.initial, large && styles.largeInitial]}>{initial}</Text>
      )}
      {url && (
        <Image key={url} source={{ uri: url }} accessible={false} resizeMode="cover"
          style={styles.image} onLoad={() => setLoaded(url)}
          onError={() => {
            if (user) photos.delete(user);
            setPhoto(null);
            setLoaded(null);
          }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 48, height: 48, borderRadius: 24, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: colors.accent, borderWidth: 2, borderColor: "white" },
  large: { width: 80, height: 80, borderRadius: 40, borderWidth: 3 },
  initial: { color: colors.primaryDark, fontSize: 20, fontWeight: "800" },
  largeInitial: { fontSize: 32 },
  image: { position: "absolute", width: "100%", height: "100%" },
});
