export const colors = {
  ink: "#121F42",
  muted: "#5F6C86",
  primary: "#234DCE",
  primaryDark: "#17358F",
  midnight: "#102875",
  accent: "#E9EFFF",
  gold: "#FFBD39",
  page: "#F5F7FC",
  surface: "#FFFFFF",
  border: "#DFE5F1",
  warning: "#8C4B00",
  warningBg: "#FFF2D6",
  danger: "#B02631",
  dangerBg: "#FFE9EC",
  success: "#087054",
  successBg: "#DDF7EF",
};

export const panel = {
  backgroundColor: colors.surface,
  borderRadius: 20,
  borderWidth: 1,
  borderColor: colors.border,
  padding: 16,
  boxShadow: "0 3px 9px rgba(25,45,108,0.04)",
} as const;

export const pageContent = {
  width: "100%",
  alignSelf: "center",
  maxWidth: 640,
  paddingHorizontal: 18,
  paddingTop: 14,
  paddingBottom: 32,
} as const;
