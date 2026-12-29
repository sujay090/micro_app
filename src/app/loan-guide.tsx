import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useEvent, useEventListener } from "expo";
import { router, useFocusEffect } from "expo-router";
import { useVideoPlayer, VideoView, type VideoPlayer } from "expo-video";
import { ArrowLeft, Captions, Monitor, Smartphone, Volume2 } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import chapters from "../loanGuide.json";
import { colors, pageContent, panel } from "../theme";

const source = require("../../assets/loan-guide.mp4");

function playChapter(player: VideoPlayer, start: number) {
  player.currentTime = start;
  player.play();
}

export default function LoanGuide() {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [index, setIndex] = useState(0);
  const player = useVideoPlayer(source, video => {
    video.timeUpdateEventInterval = 0.25;
  });
  const { status } = useEvent(player, "statusChange", { status: player.status });
  useEventListener(player, "timeUpdate", ({ currentTime }) => {
    const next = chapters.findLastIndex(item => item.start <= currentTime);
    if (next >= 0) setIndex(next);
  });
  useFocusEffect(useCallback(() => () => player.pause(), [player]));

  const current = chapters[index];
  const failed = status === "error";

  function selectChapter(next: number) {
    setIndex(next);
    scroll.current?.scrollTo({ y: 0, animated: true });
    if (!failed) playChapter(player, chapters[next].start);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}
          onPress={() => router.canGoBack() ? router.back() : router.replace("/")}>
          <ArrowLeft size={24} color={colors.ink} />
        </Pressable>
        <Text style={styles.title}>Personal loan tutorial</Text>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={pageContent}>
        {failed ? (
          <Text accessibilityRole="alert" style={styles.caption}>
            Video unavailable. Select a chapter to read the Hindi instructions.
          </Text>
        ) : (
          <View style={styles.screen}>
            <VideoView player={player} style={styles.video} nativeControls
              contentFit="contain" fullscreenOptions={{ enable: true, orientation: "landscape" }} />
          </View>
        )}
        <View style={styles.details}>
          <View style={styles.line}>
            {current.narrated ? <Volume2 color={colors.primary} size={18} /> : <Captions color={colors.primary} size={18} />}
            <Text style={styles.eyebrow}>
              {index + 1} / {chapters.length} · {current.platform} · {current.narrated ? "Hindi audio" : "Captions only"}
            </Text>
          </View>
          <Text accessibilityRole="header" style={styles.title}>{current.title}</Text>
          <Text style={styles.hindi}>{current.hindi}</Text>
        </View>
        <View style={styles.line}>
          <Text accessibilityRole="header" style={styles.title}>Chapters</Text>
          <Text style={styles.caption}>2:20 · Demo data</Text>
        </View>
        <View style={styles.list}>
          {chapters.map((item, i) => {
            const selected = index === i;
            const Icon = item.platform === "Agent app" ? Smartphone : Monitor;
            return (
              <Pressable key={item.start} accessibilityRole="button" accessibilityState={{ selected }}
                onPress={() => selectChapter(i)}
                style={({ pressed }) => [styles.chapter, (pressed || selected) && styles.active]}>
                <Icon size={21} color={selected ? colors.primary : colors.muted} />
                <View style={styles.copy}>
                  <Text style={[styles.name, selected && styles.selected]}>{item.title}</Text>
                  <Text style={styles.caption}>{item.platform}{item.narrated ? "" : " · Captions only"}</Text>
                </View>
                <Text style={styles.time}>{Math.floor(item.start / 60)}:{String(item.start % 60).padStart(2, "0")}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  header: { flexDirection: "row", alignItems: "center", gap: 16, padding: 18, backgroundColor: colors.surface },
  title: { color: colors.ink, fontSize: 19, fontWeight: "800", flexShrink: 1 },
  screen: { backgroundColor: colors.midnight, borderRadius: 14, overflow: "hidden" },
  video: { width: "100%", aspectRatio: 16 / 9 },
  details: { ...panel, gap: 9, marginTop: 14, marginBottom: 22 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  eyebrow: { color: colors.primary, fontSize: 13, fontWeight: "700", flexShrink: 1 },
  hindi: { fontSize: 16, lineHeight: 25, color: colors.ink },
  caption: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  list: { ...panel, padding: 5, marginTop: 12 },
  chapter: { flexDirection: "row", alignItems: "center", gap: 12, padding: 13, borderRadius: 14 },
  active: { backgroundColor: colors.accent },
  copy: { flex: 1, gap: 3 },
  name: { color: colors.ink, fontSize: 15, fontWeight: "700" },
  selected: { color: colors.primary },
  time: { color: colors.muted, fontSize: 13, fontVariant: ["tabular-nums"] },
});
