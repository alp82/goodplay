import { data } from "react-router";

/** An address that leads nowhere. The root shows what stands there. */
export function loader() {
  throw data(null, { status: 404 });
}

export default function Nowhere() {
  return null;
}
