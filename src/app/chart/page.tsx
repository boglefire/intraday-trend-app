import type { Metadata } from "next";
import Charts from "./Charts";

export const metadata: Metadata = { title: "차트" };
export default function Page() { return <Charts />; }
