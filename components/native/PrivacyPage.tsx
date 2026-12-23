import type { NativeRouteProps } from "./registry";
import DocPage from "./DocPage";

// The privacy policy: rendered from content/privacy.json, nothing composed.
export default function PrivacyPage(props: NativeRouteProps) {
  return <DocPage {...props} />;
}
