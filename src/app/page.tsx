import { redirect } from "next/navigation";
import { getMyPockets } from "@/lib/data";

export default async function Home() {
  const pockets = await getMyPockets();
  redirect(pockets.length ? `/p/${pockets[0].id}` : "/pockets?new=1");
}
