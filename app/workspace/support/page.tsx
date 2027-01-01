import { RequestPage } from "../request-page";
export default async function Support({ searchParams }: { searchParams: Promise<{ result?: string }> }) { const { result } = await searchParams; return <RequestPage kind="support" title="How can we help?" intro="Describe an issue so the YOKUBO team can review it." result={result} />; }
