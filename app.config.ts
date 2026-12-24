import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => {
  const isDevelopmentBuild = process.env.APP_VARIANT === "development";

  return {
    ...config,
    name: isDevelopmentBuild ? "DTD Dev" : "DTD",
    slug: config.slug ?? "microfinance-agent",
    android: {
      ...config.android,
      package: isDevelopmentBuild ? "com.dtd.mobile.dev" : "com.dtd.mobile",
    },
  };
};
