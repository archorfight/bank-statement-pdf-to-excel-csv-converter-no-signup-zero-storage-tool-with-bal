import type { NativeRouteProps } from "./registry";
import DocPage from "./DocPage";

// The cookie policy: rendered from content/cookies.json, nothing composed.
export default function CookiesPage(props: NativeRouteProps) {
  return <DocPage {...props} />;
}
