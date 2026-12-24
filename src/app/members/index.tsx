import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, agentMemberApi } from "../../api/client";
import type { MemberSummary } from "../../api/types";
import { useAuth } from "../../providers/AuthProvider";
import { ChevronRight, UserRoundPlus } from "lucide-react-native";
import { Avatar, PageHeader, SearchBox, StatusBadge } from "../../components/Workspace";
import { colors, pageContent, panel } from "../../theme";

export default function MemberDirectoryScreen() {
  const { user, expireSession } = useAuth();
  const [members, setMembers] = useState<MemberSummary[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await agentMemberApi.search(search);
      setMembers(result.data);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        expireSession();
        router.replace("/");
      } else {
        setError(reason instanceof Error ? reason.message : "Could not load members.");
      }
    } finally {
      setLoading(false);
    }
  }, [search, expireSession]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  if (!user?.permissions.includes("members.read")) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.title}>Permission required</Text>
          <Text style={styles.subtitle}>Your account needs members.read permission to view members.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={members}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            <PageHeader title="Members">
              {user.permissions.includes("members.create") && (
                <Pressable accessibilityRole="button" accessibilityLabel="Register member"
                  onPress={() => router.push("/member/register")} style={styles.add}>
                  <UserRoundPlus color="white" size={21} />
                </Pressable>
              )}
            </PageHeader>
            <SearchBox label="Search members" placeholder="Name, member ID or mobile" onSearch={setSearch} />
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {loading ? <ActivityIndicator color={colors.primary} style={styles.loading} /> : null}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/member/[id]", params: { id: item.id } })}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <Avatar name={`${item.first_name} ${item.last_name}`} />
            <View style={styles.main}>
              <Text style={styles.name}>{item.first_name} {item.last_name}</Text>
              <Text style={styles.meta}>{item.member_number} · {item.mobile_number}</Text>
              <View style={styles.row}>
                <StatusBadge status={item.status} />
                <Text style={styles.meta}>{item.branch_name || "Branch not assigned"}</Text>
              </View>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </Pressable>
        )}
        ListEmptyComponent={
          !loading ? <Text style={styles.empty}>No members found. Try another search.</Text> : undefined
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  content: pageContent,
  add: { width: 46, height: 46, alignItems: "center", justifyContent: "center", borderRadius: 23, backgroundColor: colors.primary },
  title: { color: colors.ink, fontSize: 23, fontWeight: "800" },
  subtitle: { color: colors.muted, fontSize: 14, marginTop: 8 },
  loading: { marginVertical: 14 },
  card: { ...panel, flexDirection: "row", gap: 12, alignItems: "center", marginBottom: 10 },
  pressed: { backgroundColor: colors.accent },
  main: { flex: 1 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 9 },
  name: { color: colors.ink, fontSize: 16, fontWeight: "800" },
  meta: { color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 18 },
  empty: { color: colors.muted, backgroundColor: colors.surface, padding: 15, borderRadius: 14, marginTop: 5 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, marginVertical: 10 },
});
