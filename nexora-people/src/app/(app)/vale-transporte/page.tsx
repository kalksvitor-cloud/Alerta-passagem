import { can, requirePageUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getVtSettings } from "@/lib/services/settings";
import { vtTable, vtTotals } from "@/lib/services/vt";
import { VtClient } from "@/components/vt";

export default async function VtPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const user = await requirePageUser();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : new Date().toISOString().slice(0, 7);
  const db = await getDb();
  const [rows, settings] = await Promise.all([vtTable(db, month), getVtSettings(db)]);
  return <VtClient month={month} rows={rows} totals={vtTotals(rows)} canOperate={can.operate(user.role)} settings={{ sundayFreeBhbus: settings.sundayFreeBhbus }} />;
}
