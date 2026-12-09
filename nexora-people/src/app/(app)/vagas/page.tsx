import { requirePageUser, can } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { boardKpis, listStations } from "@/lib/services/board";
import { BoardClient } from "@/components/board";

export default async function VagasPage() {
  const user = await requirePageUser();
  const db = await getDb();
  const [kpis, stations] = await Promise.all([boardKpis(db), listStations(db)]);
  return <BoardClient kpis={kpis} stations={stations} canOperate={can.operate(user.role)} />;
}
