import type { NativeRouteProps } from "./registry";
import DocPage from "./DocPage";

// The terms of service: rendered from content/terms.json, nothing composed.
export default function TermsPage(props: NativeRouteProps) {
  return <DocPage {...props} />;
}
