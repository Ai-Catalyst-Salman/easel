import { useId as useReactId } from "react";

/** useId() variant safe inside url(#…) and href="#…". */
export function useId(): string {
  return "e" + useReactId().replace(/[^A-Za-z0-9_-]/g, "");
}
