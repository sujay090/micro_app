import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
} from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { colors } from "../theme";

type Props = PressableProps & {
  label: string;
  busy?: boolean;
  variant?: "primary" | "secondary";
  icon?: LucideIcon;
};

export function ActionButton({
  label,
  busy = false,
  variant = "primary",
  icon: Icon,
  disabled,
  style,
  ...props
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        variant === "secondary" && styles.secondary,
        (disabled || busy) && styles.disabled,
        pressed && !(disabled || busy) && styles.pressed,
        typeof style === "function" ? style({ pressed }) : style,
      ]}
      {...props}
    >
      {busy ? (
        <ActivityIndicator color={variant === "primary" ? "#FFFFFF" : colors.primary} />
      ) : (
        <>
          {Icon ? <Icon size={17} color={variant === "primary" ? "#FFFFFF" : colors.primaryDark} strokeWidth={2.3} /> : null}
          <Text style={[styles.label, variant === "secondary" && styles.secondaryLabel]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    borderRadius: 14,
    paddingHorizontal: 18,
    backgroundColor: colors.primary,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 2,
    paddingVertical: 10,
  },
  secondary: {
    backgroundColor: colors.accent,
    elevation: 0,
    shadowOpacity: 0,
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.86,
  },
  label: {
    color: "#FFFFFF",
    fontSize: 15,
    flexShrink: 1,
    textAlign: "center",
    fontWeight: "700",
  },
  secondaryLabel: {
    color: colors.primaryDark,
  },
});
