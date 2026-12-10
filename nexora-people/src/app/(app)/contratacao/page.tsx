import { can, requirePageUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { CandidateRow, HiringClient } from "@/components/hiring";

export default async function ContratacaoPage() {
  const user = await requirePageUser();
  const db = await getDb();
  const r = await db.query<CandidateRow>(`SELECT c.id, c.name, c.role, c.shift_start, c.shift_end, c.status, c.approved_at, c.is_demo,
      COALESCE(s.name, s2.name) AS station_name
    FROM candidates c LEFT JOIN stations s ON s.id = c.reserve_station_id
    LEFT JOIN vacancies v ON v.id = c.referred_vacancy_id LEFT JOIN stations s2 ON s2.id = v.station_id
    ORDER BY c.created_at DESC LIMIT 300`);
  return <HiringClient candidates={r.rows} canOperate={can.operate(user.role)} />;
}
