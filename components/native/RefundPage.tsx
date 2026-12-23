import type { NativeRouteProps } from "./registry";
import DocPage from "./DocPage";

// The refund policy: rendered from content/refund.json, nothing composed.
export default function RefundPage(props: NativeRouteProps) {
  return <DocPage {...props} />;
}
