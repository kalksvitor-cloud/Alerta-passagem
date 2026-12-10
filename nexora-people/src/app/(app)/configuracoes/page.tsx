import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getIntegrationRules, getPolicy, getVtSettings } from "@/lib/services/settings";
import { listFeeds, loadNetwork } from "@/lib/transit/network";
import { SettingsClient } from "@/components/settings";

export default async function ConfigPage() {
  const user = await requirePageUser();
  if (user.role !== "admin") redirect("/vagas");
  const db = await getDb();
  const [policy, rules, vt, users, log] = await Promise.all([
    getPolicy(db), getIntegrationRules(db), getVtSettings(db),
    db.query<{ id: number; email: string; name: string; role: string; active: boolean }>("SELECT id, email, name, role, active FROM users ORDER BY name"),
    db.query<{ at: string; action: string; entity: string; entity_id: number | null; user_name: string | null }>(
      "SELECT a.at, a.action, a.entity, a.entity_id, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 40"),
  ]);
  const net = listFeeds().length ? loadNetwork("weekday") : null;
  const feeds = net?.sources.map((s) => ({ ...s, routes: net.routes.filter((r) => r.feedId === s.feedId).length, noFare: net.routes.filter((r) => r.feedId === s.feedId && r.fareCents == null).length })) ?? [];
  return <SettingsClient me={user.id} policy={policy} rules={rules} vt={vt} users={users.rows} feeds={feeds} log={log.rows} />;
}
