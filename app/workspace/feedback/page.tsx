import { RequestPage } from "../request-page";
export default async function Feedback({ searchParams }: { searchParams: Promise<{ result?: string }> }) { const { result } = await searchParams; return <RequestPage kind="feedback" title="Help shape YOKUBO." intro="Share an idea or tell us what would make your work easier." result={result} />; }
